import { normalizeCompanyName } from "@/lib/applications/dedupe";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "@/lib/applications/types";

/**
 * "Ask HireFlow" assistant engine.
 *
 * Answers questions such as "Did I apply to WSO2?" or "Google ekata apply
 * karalada?" by fuzzy-matching the question against the companies the user
 * has already applied to (and saved). Pure functions only: no I/O, no API
 * keys, so it is cheap, fast and easy to unit test.
 */

export interface AssistantApplicationRow {
  id: string;
  company_name: string;
  job_title: string;
  status: string;
  applied_date: string;
  location: string | null;
  job_url: string | null;
  last_reply_at?: string | null;
  reply_category?: string | null;
  recipient_email?: string | null;
}

export interface AssistantSavedJobRow {
  id: string;
  company_name: string;
  job_title: string;
  location: string | null;
  source_url: string | null;
  created_at: string;
}

export interface AssistantMatchCard {
  kind: "application" | "saved_job";
  id: string;
  company_name: string;
  job_title: string;
  status?: string;
  date: string;
  location: string | null;
  url: string | null;
  last_reply_at?: string | null;
  reply_category?: string | null;
}

export interface AssistantAnswer {
  reply: string;
  matches: AssistantMatchCard[];
  /**
   * false when the question was not a company / status / count / recent
   * lookup, so a smarter (AI) answer should be tried instead.
   */
  handled: boolean;
}

// Words that carry no company information, in English and Singlish.
const STOP_WORDS = new Set([
  // English
  "a", "an", "the", "i", "me", "my", "mine", "we", "you", "is", "are", "am",
  "was", "were", "be", "been", "do", "did", "does", "done", "have", "has",
  "had", "to", "for", "at", "in", "on", "of", "with", "from", "into", "any",
  "already", "ever", "yet", "still", "apply", "applied", "applying",
  "application", "applications", "job", "jobs", "role", "roles", "position",
  "company", "companies", "compny", "compnay", "campany", "kompany", "check", "search", "find", "show", "tell", "list",
  "please", "pls", "plz", "can", "could", "would", "there", "this", "that",
  "it", "and", "or", "if", "whether", "about", "status", "what", "whats",
  "which", "where", "when", "how", "hey", "hi", "hello", "ok", "okay",
  // Singlish (Sinhala written in Latin script) — common spellings
  "mama", "mn", "man", "mage", "mge", "api", "ape", "oya", "eka", "ekata",
  "ekta", "ekak", "ekakata", "ekkata", "ekee", "eke", "ke", "kata", "ta",
  "da", "de", "ne", "neda", "nedda", "kala", "kla", "kalada", "klda",
  "kalad", "karala", "krla", "krl", "karalada", "krlada", "krld", "karla",
  "karanna", "krnna", "thiyenawa", "thiyenawada", "thiyanawada", "thiyeda",
  "thiyed", "thyd", "thyda", "thyeda", "thy", "thiye", "thiyana", "thiyena",
  "balanna", "blnn", "blnna", "bln", "kiyanna", "kynn", "kynna", "hoyanna",
  "hoynn", "hoyala", "hoyl", "dan", "dn", "kalin", "klin", "gana", "gena",
  "genna", "puluwan", "plwn", "mokakda", "mokdda", "monada", "mona",
  "kohomada", "komada", "komd", "nam", "nm", "ha", "saha", "wage", "wge",
  "denna", "dnna", "dila", "dl", "yawala", "ywl", "ywla", "awa", "awada",
]);

// "Applied" is too common in questions ("did I apply..."), so it only counts
// as a status filter next to "status" / "stage".
const ASK_STATUS_RE =
  /\b(screening|interview|offer|rejected)\b|\bapplied\s+(?:status|stage)\b|\b(?:status|stage)\s+(applied)\b/i;

const HELP_RE = /^\s*(help|\?|udaw|udaw karanna|what can you do)\s*\??\s*$/i;
const GREETING_RE = /^\s*(hi|hello|hey|ayubowan|kohomada)\b[\s!.?]*$/i;
const RECENT_RE = /\b(recent|latest|last|aluth|aluthma|anthima)\b/i;
// Words that mark an open question (analysis, advice) rather than a lookup.
const OPEN_QUESTION_RE =
  /\b(what|which|why|how|who|best|most|least|compare|suggest|advice|advise|should|improve|tips?|pattern|trend|mona|monada|mokadda|mokakda|aei|kohomada|komada|wadiyenma|wadima|godak|adu|hoda|hodama|kawda|kauda|wenas)\b/i;

const COUNT_RE = /\b(how many|count|kiyak|keeyak|kiyada|total)\b/i;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i];
    for (let j = 1; j <= b.length; j += 1) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = curr;
  }
  return prev[b.length];
}

function allowedTypos(token: string): number {
  if (token.length >= 8) return 2;
  if (token.length >= 4) return 1;
  return 0;
}

function tokensMatch(queryToken: string, companyToken: string): boolean {
  if (queryToken === companyToken) return true;
  // Filler words never fuzzy-match ("apply" must not match "Apple").
  if (STOP_WORDS.has(queryToken)) return false;
  const typos = Math.min(allowedTypos(queryToken), allowedTypos(companyToken));
  return typos > 0 && levenshtein(queryToken, companyToken) <= typos;
}

/**
 * Score how well the question mentions a company: 1 = every word of the
 * company name appears (allowing small typos), 0 = no mention.
 */
export function scoreCompanyMention(
  questionTokens: string[],
  companyName: string,
): number {
  const normalized = normalizeCompanyName(companyName);
  if (!normalized) return 0;

  // "wso2" / "99x" style names written with or without spaces.
  const joinedQuestion = questionTokens.join("");
  const joinedCompany = normalized.replace(/\s+/g, "");
  if (joinedCompany.length >= 3 && questionTokens.includes(joinedCompany)) {
    return 1;
  }

  const companyTokens = normalized.split(" ").filter(Boolean);
  let matched = 0;
  for (const companyToken of companyTokens) {
    if (questionTokens.some((q) => tokensMatch(q, companyToken))) {
      matched += 1;
    }
  }
  if (matched === companyTokens.length) return 1;

  if (joinedCompany.length >= 5 && joinedQuestion.includes(joinedCompany)) {
    return 0.9;
  }

  // Multi-word companies: mentioning the distinctive first word counts as a
  // partial match ("Virtusa" for "Virtusa Polaris").
  if (
    companyTokens.length > 1 &&
    companyTokens[0].length >= 4 &&
    questionTokens.some((q) => tokensMatch(q, companyTokens[0]))
  ) {
    return 0.7;
  }

  return 0;
}

/** The words left once filler words are removed: our best guess at the company. */
export function extractCompanyGuess(question: string): string {
  return tokenize(question)
    .filter((token) => !STOP_WORDS.has(token))
    .join(" ")
    .trim();
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function toApplicationCard(app: AssistantApplicationRow): AssistantMatchCard {
  return {
    kind: "application",
    id: app.id,
    company_name: app.company_name,
    job_title: app.job_title,
    status: app.status,
    date: app.applied_date,
    location: app.location,
    url: app.job_url,
    last_reply_at: app.last_reply_at ?? null,
    reply_category: app.reply_category ?? null,
  };
}

function toSavedCard(job: AssistantSavedJobRow): AssistantMatchCard {
  return {
    kind: "saved_job",
    id: job.id,
    company_name: job.company_name,
    job_title: job.job_title,
    date: job.created_at,
    location: job.location,
    url: job.source_url,
  };
}

const FREE_EMAIL_DOMAINS = new Set([
  "gmail", "googlemail", "yahoo", "hotmail", "outlook", "live", "icloud",
  "proton", "protonmail", "aol", "msn", "ymail", "zoho",
]);
const GENERIC_DOMAIN_LABELS = new Set([
  "mail", "email", "careers", "career", "jobs", "hr", "recruit",
  "recruitment", "talent", "apply", "www", "co", "com", "org", "net", "lk",
]);

/**
 * The company part of a recipient address: careers@elzian.com -> "elzian".
 * Gmail-imported applications are sometimes saved with a wrong company name,
 * but the address they were sent to still names the company.
 */
export function companyFromEmail(email: string | null | undefined): string | null {
  const domain = email?.split("@")[1]?.toLowerCase();
  if (!domain) return null;
  const labels = domain.split(".").filter(Boolean);
  const label = labels.find((part) => !GENERIC_DOMAIN_LABELS.has(part));
  if (!label || label.length < 3 || FREE_EMAIL_DOMAINS.has(label)) return null;
  return label.replace(/[-_]+/g, " ");
}

function rowScore(
  questionTokens: string[],
  row: { company_name: string; recipient_email?: string | null },
): number {
  const byName = scoreCompanyMention(questionTokens, row.company_name);
  const emailCompany = companyFromEmail(row.recipient_email);
  const byEmail = emailCompany
    ? scoreCompanyMention(questionTokens, emailCompany) * 0.95
    : 0;
  return Math.max(byName, byEmail);
}

function rankMatches<T extends { company_name: string; recipient_email?: string | null }>(
  questionTokens: string[],
  rows: T[],
): T[] {
  const scored = rows
    .map((row) => ({ row, score: rowScore(questionTokens, row) }))
    .filter((entry) => entry.score > 0);
  if (scored.length === 0) return [];
  const best = Math.max(...scored.map((entry) => entry.score));
  // Keep every row about the same company: a match by name (1) and a match by
  // the recipient address only (0.95) are the same company, so list both.
  return scored
    .filter((entry) => entry.score >= best - 0.1)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.row);
}

const HELP_TEXT =
  "Mata company name ekak kiyanna, oya eketa apply karalada kiyala mama balannam. Udaharana:\n" +
  "• \"WSO2 ekata apply karalada?\"\n" +
  "• \"Did I apply to Google?\"\n" +
  "• \"Interview stage eke thiyena ewa\"\n" +
  "• \"Recent applications\"";

export function answerQuestion(
  question: string,
  applications: AssistantApplicationRow[],
  savedJobs: AssistantSavedJobRow[],
): AssistantAnswer {
  const trimmed = question.trim();
  if (!trimmed || HELP_RE.test(trimmed)) {
    return { reply: HELP_TEXT, matches: [], handled: true };
  }
  if (GREETING_RE.test(trimmed)) {
    return { reply: `Ayubowan! 👋 ${HELP_TEXT}`, matches: [], handled: true };
  }

  const questionTokens = tokenize(trimmed);

  // 1. Company lookup: the main use case.
  const appMatches = rankMatches(questionTokens, applications);
  const savedMatches = rankMatches(questionTokens, savedJobs);

  if (appMatches.length > 0) {
    const first = appMatches[0];
    const nameMatched = scoreCompanyMention(questionTokens, first.company_name) > 0;
    const company = nameMatched
      ? first.company_name
      : `${extractCompanyGuess(trimmed) || first.company_name} (${first.recipient_email})`;
    const lines = appMatches.map((app) => {
      const reply = app.last_reply_at
        ? ` Last reply: ${formatDate(app.last_reply_at)}.`
        : "";
      const sentTo = app.recipient_email ? ` (${app.recipient_email} ekata)` : "";
      return `• ${app.job_title} — ${formatDate(app.applied_date)} apply kala${sentTo}. Status: ${app.status}.${reply}`;
    });
    const intro =
      appMatches.length === 1
        ? `✅ Ow, oya ${company} ekata kalin apply karala thiyenawa:`
        : `✅ Ow, oya ${company} ekata roles ${appMatches.length}kata apply karala thiyenawa:`;
    return {
      reply: [intro, ...lines].join("\n"),
      matches: [
        ...appMatches.map(toApplicationCard),
        ...savedMatches.map(toSavedCard),
      ],
      handled: true,
    };
  }

  if (savedMatches.length > 0) {
    const company = savedMatches[0].company_name;
    return {
      reply:
        `❌ Na, oya thama ${company} ekata apply karala na.\n` +
        `🔖 Eth ${company} job ${savedMatches.length}k oyage Saved Jobs eke thiyenawa.`,
      matches: savedMatches.map(toSavedCard),
      handled: true,
    };
  }

  // 2. Status questions ("Interview stage eke thiyena ewa").
  const statusMatch = trimmed.match(ASK_STATUS_RE);
  if (statusMatch) {
    const word = (statusMatch[1] ?? statusMatch[2] ?? "applied").toLowerCase();
    const status = (word[0].toUpperCase() + word.slice(1)) as ApplicationStatus;
    const rows = applications.filter((app) => app.status === status);
    if (rows.length === 0) {
      return { reply: `${status} status eke applications na.`, matches: [], handled: true };
    }
    return {
      reply: `${status} status eke applications ${rows.length}k thiyenawa:`,
      matches: rows.slice(0, 10).map(toApplicationCard),
      handled: true,
    };
  }

  // 3. Counts and recent activity.
  if (COUNT_RE.test(trimmed)) {
    const byStatus = APPLICATION_STATUSES.map(
      (status) =>
        `${status}: ${applications.filter((app) => app.status === status).length}`,
    ).join(" · ");
    return {
      reply: `Oya total applications ${applications.length}k dala thiyenawa.\n${byStatus}`,
      matches: [],
      handled: true,
    };
  }

  if (RECENT_RE.test(trimmed)) {
    if (applications.length === 0) {
      return { reply: "Thama applications kisiwak na.", matches: [], handled: true };
    }
    return {
      reply: "Oyage aluthma applications:",
      matches: applications.slice(0, 5).map(toApplicationCard),
      handled: true,
    };
  }

  // 4. Nothing found: tell the user plainly.
  const guess = extractCompanyGuess(trimmed);
  if (!guess) {
    return { reply: HELP_TEXT, matches: [], handled: false };
  }
  // A short leftover is probably a company name; a longer one is a real
  // question the lookup cannot answer.
  const looksLikeCompanyName =
    guess.split(" ").length <= 3 && !OPEN_QUESTION_RE.test(trimmed);
  return {
    handled: looksLikeCompanyName,
    reply:
      `❌ Na, "${guess}" kiyala company ekakata oya apply karala na ` +
      `(Saved Jobs eketh na).\nSpelling eka check karala aye try karanna.`,
    matches: [],
  };
}
