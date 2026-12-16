import "server-only";

import type { GmailHeader, GmailThreadMessage } from "./client";
import type { EmailResponseStatus, ReplyCategory } from "./types";

export interface ParsedIncomingReply {
  gmailReplyMessageId: string;
  gmailThreadId: string;
  senderEmail: string;
  senderName: string | null;
  replySubject: string | null;
  replySnippet: string | null;
  replyCategory: ReplyCategory;
  isAutomated: boolean;
  receivedAtIso: string;
}

const SHORTLIST_BOILERPLATE_RE =
  /\b(?:if\s+(?:you\s+are|your\s+application\s+is)\s+shortlisted|only\s+shortlisted\s+candidates|should\s+you\s+be\s+shortlisted)\b/i;

const AUTO_REPLY_CONTENT_RE =
  /\b(out\s+of\s+(?:the\s+)?office|automatic\s+reply|auto[\s-]?reply|away\s+from\s+(?:my\s+)?(?:desk|office)|delivery\s+status\s+notification|undeliverable|mail\s+delivery\s+subsystem|address\s+not\s+found|vacation\s+responder)\b/i;

const INTERVIEW_RE =
  /\b(interview\s+invitation|invite\s+you\s+(?:for|to)\s+an?\s+interview|invited\s+(?:for|to)\s+an?\s+interview|schedule\s+(?:an?\s+)?(?:interview|call|discussion|chat)|technical\s+interview|hr\s+interview|hr\s+discussion|google\s+meet|zoom\s+(?:meeting|link|call)|microsoft\s+teams\s+meeting|calendly\.com|shortlisted\s+for\s+(?:the\s+next|an?\s+interview|the\s+.+?\s+position)|interview\s+slot|panel\s+interview)\b/i;

const ASSESSMENT_RE =
  /\b(coding\s+assessment|technical\s+assessment|online\s+assessment|online\s+test|technical\s+test|coding\s+test|aptitude\s+test|psychometric\s+test|take[\s-]?home\s+(?:assignment|test|challenge)|hackerrank|codility|testgorilla|coderbyte|mettl|karat|assessment\s+(?:link|invitation)|complete\s+(?:the|this|your)\s+assessment)\b/i;

const REJECTION_RE =
  /\b(unfortunately|regret\s+to\s+inform|we\s+regret|not\s+(?:be\s+)?moving\s+forward|not\s+selected|decided\s+not\s+to\s+proceed|unable\s+to\s+proceed|pursuing\s+other\s+candidates|other\s+applicants\s+whose|position\s+has\s+been\s+filled|role\s+has\s+been\s+filled|not\s+a\s+fit\s+at\s+this\s+time|will\s+not\s+be\s+progressing)\b/i;

const ADDITIONAL_INFO_RE =
  /\b(please\s+(?:share|provide|send\s+us|reply\s+with|confirm)|could\s+you\s+(?:please\s+)?(?:share|provide|send|confirm)|kindly\s+(?:share|provide|send|reply\s+with)|expected\s+salary|salary\s+expectation|notice\s+period|earliest\s+(?:available\s+)?start\s+date|available\s+to\s+join|academic\s+transcript|github\s+(?:link|profile)|portfolio\s+link)\b/i;

const ACKNOWLEDGEMENT_RE =
  /\b(thank\s+you\s+for\s+(?:applying|your\s+application|your\s+interest|submitting)|thanks\s+for\s+(?:applying|your\s+application)|application\s+(?:has\s+been\s+)?received|we\s+(?:have\s+)?received\s+your\s+(?:application|cv|resume)|acknowledge\s+receipt|application\s+confirmation|currently\s+reviewing\s+your\s+application|under\s+review\s+by\s+our)\b/i;

function getHeader(headers: GmailHeader[] | undefined, name: string): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  const found = headers.find((header) => header.name?.toLowerCase() === target);
  const value = found?.value?.trim();
  return value ? value : null;
}

function parseFromHeader(fromHeader: string | null): {
  email: string | null;
  name: string | null;
} {
  if (!fromHeader) return { email: null, name: null };

  const angled = fromHeader.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/);
  if (angled) {
    const cleanName = angled[1].replace(/^["']|["']$/g, "").trim();
    return {
      email: angled[2].trim().toLowerCase(),
      name: cleanName || null,
    };
  }

  const plain = fromHeader.match(/([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i);
  if (plain) {
    return {
      email: plain[1].trim().toLowerCase(),
      name: null,
    };
  }

  return { email: null, name: null };
}

function sanitizeReplySnippet(rawSnippet: string | undefined): string | null {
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

function parseReceivedTimestampMs(
  dateHeader: string | null,
  internalDateMs: string | undefined,
): number | null {
  if (internalDateMs) {
    const numeric = Number(internalDateMs);
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }
  }
  if (dateHeader) {
    const parsed = Date.parse(dateHeader);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

export function classifyReplyMessage(input: {
  senderEmail: string;
  subject: string | null;
  snippet: string | null;
  autoSubmitted: string | null;
  xAutoreply: string | null;
  precedence: string | null;
}): { category: ReplyCategory; isAutomated: boolean } {
  const combined = `${input.subject ?? ""} ${input.snippet ?? ""}`.trim();
  const cleanedWithoutShortlistBoilerplate = combined.replace(
    SHORTLIST_BOILERPLATE_RE,
    " ",
  );

  const isAutoHeader =
    Boolean(
      input.autoSubmitted &&
        input.autoSubmitted.toLowerCase() !== "no",
    ) ||
    Boolean(input.xAutoreply) ||
    Boolean(
      input.precedence &&
        /\b(auto_reply|bulk|junk)\b/i.test(input.precedence),
    );

  const isDaemonSender =
    input.senderEmail.startsWith("mailer-daemon@") ||
    input.senderEmail.startsWith("postmaster@");

  if (isDaemonSender || AUTO_REPLY_CONTENT_RE.test(combined)) {
    return { category: "automatic_reply", isAutomated: true };
  }

  // Evaluate substantive hiring classifications before generic Auto-Submitted headers,
  // because ATS tools (Greenhouse, Lever, Workday) frequently set Auto-Submitted.
  if (REJECTION_RE.test(combined)) {
    return { category: "rejection", isAutomated: false };
  }

  if (ASSESSMENT_RE.test(combined)) {
    return { category: "assessment_invitation", isAutomated: false };
  }

  if (INTERVIEW_RE.test(cleanedWithoutShortlistBoilerplate)) {
    return { category: "interview_invitation", isAutomated: false };
  }

  if (ADDITIONAL_INFO_RE.test(combined) && !ACKNOWLEDGEMENT_RE.test(combined)) {
    return { category: "additional_info_requested", isAutomated: false };
  }

  if (ACKNOWLEDGEMENT_RE.test(combined)) {
    return { category: "application_received", isAutomated: isAutoHeader };
  }

  if (isAutoHeader) {
    return { category: "automatic_reply", isAutomated: true };
  }

  if (combined.length >= 12) {
    return { category: "general_response", isAutomated: false };
  }

  return { category: "needs_review", isAutomated: false };
}

export function mapReplyCategoryToResponseStatus(
  category: ReplyCategory | null,
): EmailResponseStatus {
  switch (category) {
    case "interview_invitation":
      return "interview";
    case "rejection":
      return "rejected";
    case "assessment_invitation":
      return "assessment";
    case "additional_info_requested":
    case "application_received":
    case "general_response":
      return "reply_received";
    case "automatic_reply":
    case "needs_review":
      return "needs_review";
    default:
      return "awaiting_reply";
  }
}

export function parseIncomingThreadReplies(input: {
  threadMessages: GmailThreadMessage[];
  sentGmailMessageId: string;
  sentAtIso: string | null;
  ownConnectedAddresses: Set<string>;
}): ParsedIncomingReply[] {
  const sentMs = input.sentAtIso ? Date.parse(input.sentAtIso) : Number.NaN;
  const parsedReplies: ParsedIncomingReply[] = [];

  for (const msg of input.threadMessages) {
    if (!msg.id || msg.id === input.sentGmailMessageId) {
      continue;
    }

    const labels = msg.labelIds ?? [];
    if (labels.includes("DRAFT") || labels.includes("SENT")) {
      continue;
    }

    const headers = msg.payload?.headers;
    const fromHeader = getHeader(headers, "From");
    const { email: senderEmail, name: senderName } = parseFromHeader(fromHeader);

    if (!senderEmail || input.ownConnectedAddresses.has(senderEmail)) {
      continue;
    }

    const dateHeader = getHeader(headers, "Date");
    const msgMs = parseReceivedTimestampMs(dateHeader, msg.internalDate);
    if (!msgMs) {
      continue;
    }

    // Only treat incoming messages received after the sent application as replies.
    if (Number.isFinite(sentMs) && msgMs <= sentMs) {
      continue;
    }

    const replySubject = getHeader(headers, "Subject");
    const replySnippet = sanitizeReplySnippet(msg.snippet);
    const autoSubmitted = getHeader(headers, "Auto-Submitted");
    const xAutoreply = getHeader(headers, "X-Autoreply");
    const precedence = getHeader(headers, "Precedence");

    const { category, isAutomated } = classifyReplyMessage({
      senderEmail,
      subject: replySubject,
      snippet: replySnippet,
      autoSubmitted,
      xAutoreply,
      precedence,
    });

    parsedReplies.push({
      gmailReplyMessageId: msg.id,
      gmailThreadId: msg.threadId || "",
      senderEmail,
      senderName,
      replySubject,
      replySnippet,
      replyCategory: category,
      isAutomated,
      receivedAtIso: new Date(msgMs).toISOString(),
    });
  }

  return parsedReplies.sort(
    (a, b) => Date.parse(a.receivedAtIso) - Date.parse(b.receivedAtIso),
  );
}

export function summarizeThreadReplies<
  T extends {
    replyCategory: ReplyCategory;
    isAutomated: boolean;
    receivedAtIso: string;
    senderEmail: string;
    replySubject: string | null;
    replySnippet: string | null;
  },
>(replies: T[]): {
  responseStatus: EmailResponseStatus;
  latestReply: T | null;
} {
  if (replies.length === 0) {
    return { responseStatus: "awaiting_reply", latestReply: null };
  }

  const ordered = [...replies].sort(
    (a, b) => Date.parse(a.receivedAtIso) - Date.parse(b.receivedAtIso),
  );

  // Prefer the latest non-OOO / non-bounce reply so an automatic responder doesn't
  // mask an earlier interview, assessment, or rejection email.
  const meaningfulNonAutoReplies = ordered.filter(
    (r) => r.replyCategory !== "automatic_reply",
  );
  const chosen =
    meaningfulNonAutoReplies[meaningfulNonAutoReplies.length - 1] ??
    ordered[ordered.length - 1];

  return {
    responseStatus: mapReplyCategoryToResponseStatus(chosen.replyCategory),
    latestReply: chosen,
  };
}
