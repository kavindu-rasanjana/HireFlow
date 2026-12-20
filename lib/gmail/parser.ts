import "server-only";

import { canonicalizeJobUrl } from "@/lib/applications/dedupe";
import type { GmailHeader, GmailMessageMetadata, GmailMessagePart } from "./client";
import type { SentApplicationConfidence } from "./types";

const CV_EXTENSION_RE = /\.(pdf|docx?)$/i;

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "zoho.com",
]);

const GENERIC_SUBDOMAINS = new Set([
  "mail",
  "email",
  "careers",
  "jobs",
  "hr",
  "apply",
  "talent",
  "recruit",
  "com",
  "co",
  "lk",
  "org",
  "net",
  "io",
  "ai",
  "tech",
  "dev",
  "app",
]);

const NEGATIVE_EXCLUSION_RE =
  /\b(invoice|receipt|payment\s+confirmation|billing|bank\s+statement|tax\s+return|payslip|quotation|purchase\s+order|boarding\s+pass|flight\s+ticket|itinerary|medical\s+report|lab\s+report|prescription|warranty|utility\s+bill|lecture\s+notes?|syllabus|homework|semester\s+assignment|coursework)\b/i;

const STRONG_APP_PHRASES_RE =
  /\b(application\s+(?:for|to)|applying\s+(?:for|to)|(?:writing|write|wish|like)\s+to\s+apply|job\s+application|internship\s+application|trainee\s+application|position\s+of|role\s+of|vacancy|cover\s+letter|curriculum\s+vitae|(?:my\s+)?(?:cv|resume)\s+(?:is\s+)?attached|(?:attached|attaching|enclosed)\s+(?:is\s+|herewith\s+)?(?:my\s+)?(?:cv|resume)|please\s+find\s+(?:the\s+)?(?:my\s+)?attached\s+(?:my\s+)?(?:cv|resume)|kindly\s+find\s+attached\s+(?:my\s+)?(?:cv|resume)|express\s+my\s+interest|applying\s+to\s+join)\b/i;

const ROLE_KEYWORDS_RE =
  /\b(intern|internship|trainee|software\s+engineer|developer|engineer|frontend|backend|full[\s-]?stack|mobile|flutter|qa|quality\s+assurance|tester|data\s+analyst|machine\s+learning|ai\s+engineer|cybersecurity|it\s+support|power\s+platform|graduate|associate|ui\/ux|designer|devops)\b/i;

const CV_FILENAME_HINT_RE = /\b(cv|resume|curriculum|vitae|cover[\s_-]?letter|biodata)\b/i;

const RECRUITING_RECIPIENT_PREFIX_RE =
  /^(hr|careers?|jobs?|talent|recruit(ing|ment)?|hiring|internships?|apply|people|resumes?|cv)[._-]?/i;

export interface ParsedSentApplicationCandidate {
  gmailMessageId: string;
  gmailThreadId: string;
  recipientEmail: string | null;
  recipientDisplayName: string | null;
  emailSubject: string | null;
  sentAtIso: string | null;
  appliedDate: string;
  attachmentFilenames: string[];
  attachmentMimeTypes: string[];
  attachmentCount: number;
  sanitizedSnippet: string | null;
  extractedCompany: string | null;
  extractedTitle: string | null;
  extractedJobUrl: string | null;
  confidence: SentApplicationConfidence;
  score: number;
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  const match = headers.find((header) => header.name?.toLowerCase() === target);
  const val = match?.value?.trim();
  return val ? val : null;
}

function collectCvParts(
  part: GmailMessagePart | undefined,
  filenames: Set<string>,
  mimeTypes: Set<string>,
): void {
  if (!part) return;

  const rawName = part.filename?.trim();
  if (rawName && CV_EXTENSION_RE.test(rawName)) {
    const cleanName = rawName.replace(/[\r\n\t]+/g, " ").trim().slice(0, 180);
    if (cleanName) {
      filenames.add(cleanName);
      const mime = part.mimeType?.trim().toLowerCase();
      if (mime) {
        mimeTypes.add(mime);
      } else if (/\.pdf$/i.test(cleanName)) {
        mimeTypes.add("application/pdf");
      } else if (/\.docx$/i.test(cleanName)) {
        mimeTypes.add(
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        );
      } else {
        mimeTypes.add("application/msword");
      }
    }
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      collectCvParts(child, filenames, mimeTypes);
    }
  }
}

function parseRecipientHeader(toHeader: string | null): {
  email: string | null;
  displayName: string | null;
} {
  if (!toHeader) {
    return { email: null, displayName: null };
  }

  // Split multi-recipient headers and inspect the first recipient.
  const firstRecipient = toHeader.split(",")[0]?.trim() ?? "";
  if (!firstRecipient) {
    return { email: null, displayName: null };
  }

  const angledMatch = firstRecipient.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/);
  if (angledMatch) {
    const rawName = angledMatch[1].replace(/^["']|["']$/g, "").trim();
    return {
      email: angledMatch[2].trim().toLowerCase(),
      displayName: rawName || null,
    };
  }

  const plainEmailMatch = firstRecipient.match(/([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i);
  if (plainEmailMatch) {
    return {
      email: plainEmailMatch[1].trim().toLowerCase(),
      displayName: null,
    };
  }

  return { email: null, displayName: null };
}

function parseSentDates(
  dateHeader: string | null,
  internalDateMs: string | undefined,
): { sentAtIso: string | null; appliedDate: string } {
  let timestampMs = Number.NaN;

  if (dateHeader) {
    const parsed = Date.parse(dateHeader);
    if (Number.isFinite(parsed)) {
      timestampMs = parsed;
    }
  }

  if (!Number.isFinite(timestampMs) && internalDateMs) {
    const num = Number(internalDateMs);
    if (Number.isFinite(num) && num > 0) {
      timestampMs = num;
    }
  }

  if (!Number.isFinite(timestampMs)) {
    return {
      sentAtIso: null,
      appliedDate: new Date().toISOString().slice(0, 10),
    };
  }

  const date = new Date(timestampMs);
  return {
    sentAtIso: date.toISOString(),
    appliedDate: date.toISOString().slice(0, 10),
  };
}

function sanitizeSnippet(rawSnippet: string | undefined): string | null {
  if (!rawSnippet) return null;

  const decoded = rawSnippet
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!decoded) return null;
  return decoded.length > 220 ? `${decoded.slice(0, 217)}...` : decoded;
}

function toTitleCase(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function cleanCompanyCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(
      /\b(careers?|hr\s*team|hiring\s*team|recruitment|talent\s*acquisition|team)\b/gi,
      "",
    )
    .replace(/^[\s\-|–:]+|[\s\-|–:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 80) {
    return null;
  }

  return cleaned;
}

function inferCompanyFromRecipient(
  email: string | null,
  displayName: string | null,
): string | null {
  const fromDisplay = cleanCompanyCandidate(displayName);
  if (fromDisplay && !fromDisplay.includes("@")) {
    return fromDisplay;
  }

  if (!email) return null;
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  if (!domain || FREE_EMAIL_DOMAINS.has(domain)) {
    return null;
  }

  const labels = domain.split(".").filter(Boolean);
  const meaningful = labels.find((label) => !GENERIC_SUBDOMAINS.has(label));
  if (!meaningful || meaningful.length < 2) {
    return null;
  }

  return toTitleCase(meaningful.replace(/[-_]+/g, " "));
}

function cleanTitleCandidate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^[\s\-|–:]+|[\s\-|–:]+$/g, "")
    .replace(/\s+(?:position|role|vacancy)$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 120) {
    return null;
  }

  return cleaned;
}

function extractCompanyAndTitleFromSubject(subject: string | null): {
  company: string | null;
  title: string | null;
  hasExplicitPair: boolean;
} {
  if (!subject) {
    return { company: null, title: null, hasExplicitPair: false };
  }

  const normalizedSubject = subject
    .replace(/^(?:re|fwd?)\s*:\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  // Pattern 1: "Application for <Title> at/@/- <Company>"
  const p1 = normalizedSubject.match(
    /^(?:job\s+)?application\s+(?:for|to)\s+(?:the\s+(?:position|role)\s+of\s+)?(.+?)\s+(?:at|@|\||–|-(?!\s*(?:intern|trainee|dev|eng)))\s+(.+)$/i,
  );
  if (p1) {
    const title = cleanTitleCandidate(p1[1]);
    const company = cleanCompanyCandidate(p1[2]);
    if (title && company) {
      return { company, title, hasExplicitPair: true };
    }
  }

  // Pattern 2: "Applying for <Title> at/- <Company>"
  const p2 = normalizedSubject.match(
    /^applying\s+(?:for|to)\s+(?:the\s+(?:position|role)\s+of\s+)?(.+?)\s+(?:at|@|\||–|-)\s+(.+)$/i,
  );
  if (p2) {
    const title = cleanTitleCandidate(p2[1]);
    const company = cleanCompanyCandidate(p2[2]);
    if (title && company) {
      return { company, title, hasExplicitPair: true };
    }
  }

  // Pattern 3: "<Title> Application - <Company>"
  const p3 = normalizedSubject.match(
    /^(.+?)\s+application\s*(?:at|@|\||–|-)\s*(.+)$/i,
  );
  if (p3) {
    const title = cleanTitleCandidate(p3[1]);
    const company = cleanCompanyCandidate(p3[2]);
    if (title && company) {
      return { company, title, hasExplicitPair: true };
    }
  }

  // Pattern 4: "Application for <Title>" (no explicit company)
  const p4 = normalizedSubject.match(
    /^(?:job\s+)?application\s+(?:for|to)\s+(?:the\s+(?:position|role)\s+of\s+)?(.+)$/i,
  );
  if (p4) {
    return {
      company: null,
      title: cleanTitleCandidate(p4[1]),
      hasExplicitPair: false,
    };
  }

  // Pattern 5: "<Title> - <Company>" when a role keyword appears
  const dashSplit = normalizedSubject.split(/\s+(?:\||–|-)\s+/);
  if (dashSplit.length === 2 && ROLE_KEYWORDS_RE.test(dashSplit[0])) {
    return {
      title: cleanTitleCandidate(dashSplit[0]),
      company: cleanCompanyCandidate(dashSplit[1]),
      hasExplicitPair: true,
    };
  }

  // Fallback: extract role snippet if subject explicitly matches a role keyword
  if (ROLE_KEYWORDS_RE.test(normalizedSubject) && normalizedSubject.length <= 90) {
    return {
      company: null,
      title: cleanTitleCandidate(normalizedSubject),
      hasExplicitPair: false,
    };
  }

  return { company: null, title: null, hasExplicitPair: false };
}

function compactName(text: string): string {
  return text.toLowerCase().replace(/[^a-z]/g, "");
}

/**
 * Students often sign subjects with their own name
 * ("Application for Intern – Kavindu Rasanjana"). Such a "company" is really
 * the sender, so it must not be stored as the company name.
 */
export function isSenderOwnName(
  candidate: string,
  senderDisplayName: string | null,
  ownAddresses: Iterable<string>,
): boolean {
  const compactCandidate = compactName(candidate);
  if (compactCandidate.length < 4) return false;

  if (senderDisplayName && compactName(senderDisplayName) === compactCandidate) {
    return true;
  }

  for (const address of ownAddresses) {
    const localPart = compactName(address.split("@")[0] ?? "");
    if (localPart && localPart === compactCandidate) return true;
  }

  return false;
}

function extractFirstUrlFromText(text: string | null): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s<>"')\]]+/i);
  if (!match) return null;
  return canonicalizeJobUrl(match[0]);
}

export function parseSentEmailForApplication(
  message: GmailMessageMetadata,
  ownConnectedAddresses: Set<string>,
): ParsedSentApplicationCandidate | null {
  const filenames = new Set<string>();
  const mimeTypes = new Set<string>();
  collectCvParts(message.payload, filenames, mimeTypes);

  // Requirement #3 & #7: only detect emails carrying .pdf, .doc, or .docx attachments.
  if (filenames.size === 0) {
    return null;
  }

  const headers = message.payload?.headers;
  const toHeader = getHeader(headers, "To");
  const subject = getHeader(headers, "Subject");
  const dateHeader = getHeader(headers, "Date");
  const { email: recipientEmail, displayName: recipientDisplayName } =
    parseRecipientHeader(toHeader);

  // Ignore self-sent emails.
  if (recipientEmail && ownConnectedAddresses.has(recipientEmail)) {
    return null;
  }

  const sanitizedSnippet = sanitizeSnippet(message.snippet);
  const combinedText = `${subject ?? ""} ${sanitizedSnippet ?? ""}`;

  // Reject invoices, receipts, assignments, personal PDFs, etc.
  if (
    NEGATIVE_EXCLUSION_RE.test(combinedText) ||
    Array.from(filenames).some((name) => NEGATIVE_EXCLUSION_RE.test(name))
  ) {
    return null;
  }

  let score = 0;

  if (STRONG_APP_PHRASES_RE.test(combinedText)) {
    score += 3;
  }
  if (ROLE_KEYWORDS_RE.test(combinedText)) {
    score += 2;
  }
  if (Array.from(filenames).some((name) => CV_FILENAME_HINT_RE.test(name))) {
    score += 2;
  }
  if (
    recipientEmail &&
    RECRUITING_RECIPIENT_PREFIX_RE.test(recipientEmail.split("@")[0] ?? "")
  ) {
    score += 2;
  }

  // Require positive job application evidence beyond merely having a PDF/DOCX attachment.
  if (score < 3) {
    return null;
  }

  const { sentAtIso, appliedDate } = parseSentDates(
    dateHeader,
    message.internalDate,
  );

  const subjectExtraction = extractCompanyAndTitleFromSubject(subject);
  const { displayName: senderDisplayName } = parseRecipientHeader(
    getHeader(headers, "From"),
  );
  if (
    subjectExtraction.company &&
    isSenderOwnName(
      subjectExtraction.company,
      senderDisplayName,
      ownConnectedAddresses,
    )
  ) {
    subjectExtraction.company = null;
  }
  const inferredCompany =
    subjectExtraction.company ??
    inferCompanyFromRecipient(recipientEmail, recipientDisplayName);
  const extractedTitle = subjectExtraction.title;
  const extractedJobUrl = extractFirstUrlFromText(sanitizedSnippet);

  let confidence: SentApplicationConfidence = "low";
  if (inferredCompany && extractedTitle && subjectExtraction.hasExplicitPair && score >= 5) {
    confidence = "high";
  } else if (inferredCompany && extractedTitle && score >= 3) {
    confidence = "medium";
  }

  return {
    gmailMessageId: message.id,
    gmailThreadId: message.threadId,
    recipientEmail,
    recipientDisplayName,
    emailSubject: subject,
    sentAtIso,
    appliedDate,
    attachmentFilenames: Array.from(filenames),
    attachmentMimeTypes: Array.from(mimeTypes),
    attachmentCount: filenames.size,
    sanitizedSnippet,
    extractedCompany: inferredCompany,
    extractedTitle,
    extractedJobUrl,
    confidence,
    score,
  };
}
