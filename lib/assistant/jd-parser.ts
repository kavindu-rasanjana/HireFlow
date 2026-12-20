import type { CvMatchResult, ParsedJobDetails } from "@/lib/ai/types";
import { companyFromEmail } from "./engine";
import { extractSkills, isSoftSkill } from "./skills";

/**
 * Free, rule-based job description parser and CV match (no AI, no API key).
 * Good with the usual LinkedIn / TopJobs / company-site layouts; the AI
 * version in lib/ai is used instead when an API key is configured.
 */

const ROLE_WORD_RE =
  /\b(intern(?:ship)?|trainee|engineer|developer|designer|analyst|manager|associate|architect|consultant|specialist|administrator|executive|officer|scientist|tester|qa|programmer|lead|head of|technician|coordinator)\b/i;

const LABEL_RE = {
  title: /^(?:job\s*title|position|role|vacancy|designation)\s*[:\-–]\s*(.+)$/i,
  company: /^(?:company(?:\s*name)?|organi[sz]ation|employer|hiring\s*company)\s*[:\-–]\s*(.+)$/i,
  location: /^(?:location|work\s*location|job\s*location|based\s*in|office)\s*[:\-–]\s*(.+)$/i,
  salary: /^(?:salary|compensation|stipend|allowance|pay|remuneration)\s*[:\-–]\s*(.+)$/i,
  type: /^(?:employment\s*type|job\s*type|type)\s*[:\-–]\s*(.+)$/i,
};

const SRI_LANKA_PLACES = [
  "Colombo", "Kandy", "Galle", "Jaffna", "Negombo", "Kurunegala", "Matara",
  "Anuradhapura", "Ratnapura", "Batticaloa", "Trincomalee", "Badulla",
  "Gampaha", "Kalutara", "Moratuwa", "Dehiwala", "Nugegoda", "Malabe",
  "Rajagiriya", "Battaramulla", "Kottawa", "Maharagama", "Panadura",
  "Kelaniya", "Wattala", "Ja-Ela", "Biyagama", "Katunayake", "Homagama",
  "Sri Lanka",
];

const EMPLOYMENT_TYPES: [RegExp, string][] = [
  [/\binternship\b|\bintern\b/i, "Internship"],
  [/\bfull[\s-]?time\b/i, "Full-time"],
  [/\bpart[\s-]?time\b/i, "Part-time"],
  [/\bcontract\b/i, "Contract"],
  [/\bfreelance\b/i, "Freelance"],
];

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_NAMES = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

const CLOSING_RE =
  /(closing\s*date|deadline|apply\s*(?:before|by|on\s*or\s*before)|applications?\s*(?:close|closes|closing|due)|last\s*date(?:\s*to\s*apply)?|valid\s*(?:until|till))/i;

const NICE_TO_HAVE_RE =
  /(nice[\s-]to[\s-]have|good[\s-]to[\s-]have|preferred|bonus(?:\s*points)?|would\s*be\s*(?:a\s*)?(?:plus|an\s*advantage)|added\s*advantage|desirable)/i;

function clean(value: string | undefined | null, max = 120): string | null {
  if (!value) return null;
  const text = value.replace(/\s+/g, " ").replace(/^[\s\-–:|•*]+|[\s\-–:|•*.,]+$/g, "").trim();
  return text && text.length <= max ? text : text ? text.slice(0, max) : null;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Parse the first date in a snippet (Sri Lankan day-first order). */
export function parseDateSnippet(snippet: string, today = new Date()): string | null {
  let match = snippet.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (match) return toIsoDate(+match[1], +match[2], +match[3]);

  match = snippet.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
  if (match) return toIsoDate(+match[3], +match[2], +match[1]);

  const yearFor = (month: number, day: number) => {
    const year = today.getUTCFullYear();
    const candidate = Date.UTC(year, month - 1, day);
    return candidate < Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
      ? year + 1
      : year;
  };

  match = snippet.match(
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s*)?(${MONTH_NAMES})\\.?,?\\s*(20\\d{2})?`, "i"),
  );
  if (match) {
    const month = MONTHS[match[2].toLowerCase()];
    const day = +match[1];
    return toIsoDate(match[3] ? +match[3] : yearFor(month, day), month, day);
  }

  match = snippet.match(
    new RegExp(`\\b(${MONTH_NAMES})\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?,?\\s*(20\\d{2})?`, "i"),
  );
  if (match) {
    const month = MONTHS[match[1].toLowerCase()];
    const day = +match[2];
    return toIsoDate(match[3] ? +match[3] : yearFor(month, day), month, day);
  }
  return null;
}

function titleFromLine(line: string): string | null {
  const withoutCompany = line
    .split(/\s+(?:at|@|\||–|-)\s+/)[0]
    .replace(/^(?:we(?:'re| are)?\s+)?(?:hiring|looking\s+for|seeking)\s+(?:an?\s+)?/i, "");
  return clean(withoutCompany, 90);
}

function findTitle(lines: string[], text: string): string | null {
  for (const line of lines) {
    const labeled = line.match(LABEL_RE.title);
    if (labeled) return clean(labeled[1], 90);
  }
  const phrase = text.match(
    /\b(?:hiring|looking\s+for|seeking|recruiting|vacancy\s+for|position\s+of|role\s+of)\s+(?:an?\s+|the\s+|our\s+next\s+)?(?:talented\s+|passionate\s+|motivated\s+|enthusiastic\s+|skilled\s+)*([A-Z][\w+#./ -]{2,60}?)(?=\s+(?:to|who|at|for|with|in|that|based)\b|[.,!\n(]|$)/,
  );
  if (phrase && ROLE_WORD_RE.test(phrase[1])) return clean(phrase[1], 90);

  for (const line of lines.slice(0, 8)) {
    if (line.length <= 90 && ROLE_WORD_RE.test(line) && !/[.!?]$/.test(line) && line.split(" ").length <= 10) {
      return titleFromLine(line);
    }
  }
  // One-line postings: "Junior Software Engineer - Colombo. Skills: ..."
  for (const line of lines.slice(0, 4)) {
    for (const segment of line.split(/[.|•:]\s|\s[-–]\s/)) {
      const words = segment.trim().split(/\s+/);
      if (ROLE_WORD_RE.test(segment) && words.length <= 8 && !LABEL_RE.title.test(segment)) {
        return clean(segment.replace(/^(?:we(?:'re| are)?\s+)?(?:hiring|looking\s+for|seeking)\s+(?:an?\s+)?/i, ""), 90);
      }
    }
  }
  return null;
}

function capitalizeWords(text: string): string {
  return text.replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function findCompany(lines: string[], text: string, email: string | null): string | null {
  for (const line of lines) {
    const labeled = line.match(LABEL_RE.company);
    if (labeled) return clean(labeled[1], 80);
  }
  for (const line of lines.slice(0, 8)) {
    const at = line.match(/^.{3,80}?\s+(?:at|@)\s+([A-Z][\w&.,'() -]{1,60})$/);
    if (at && ROLE_WORD_RE.test(line)) return clean(at[1], 80);
  }
  const patterns = [
    /\bAbout\s+(?:us\s*[-–:]\s*)?([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,4})\s*(?:\n|:)/,
    /\b([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,4})\s+(?:is|are)\s+(?:currently\s+)?(?:hiring|looking|seeking|recruiting)\b/,
    /\bJoin\s+(?:the\s+)?([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,4}?)(?:\s+team)?\b(?=[\s!.,])/,
    /\bat\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3}),?\s+(?:we|our)\b/,
    /\b(?:at|@)\s+([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,3})(?=[.,!\n]|\s+(?:is|are|in|as)\b|$)/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const name = clean(match?.[1], 80);
    if (name && !/^(We|Our|The|This|You|Us|About)$/i.test(name)) return name;
  }
  const fromEmail = companyFromEmail(email);
  return fromEmail ? capitalizeWords(fromEmail) : null;
}

function findLocation(lines: string[], text: string): string | null {
  for (const line of lines) {
    const labeled = line.match(LABEL_RE.location);
    if (labeled) return clean(labeled[1], 80);
  }
  const places = SRI_LANKA_PLACES.filter((place) =>
    new RegExp(`\\b${place.replace("-", "[- ]")}\\b`, "i").test(text),
  );
  const mode = text.match(/\b(remote|hybrid|on[\s-]?site|work from home)\b/i)?.[1];
  const parts = [places.find((place) => place !== "Sri Lanka") ?? places[0], mode && capitalizeWords(mode.toLowerCase())];
  return clean(parts.filter(Boolean).join(" · "), 80);
}

function findSalary(lines: string[], text: string): string | null {
  for (const line of lines) {
    const labeled = line.match(LABEL_RE.salary);
    if (labeled) return clean(labeled[1], 80);
  }
  const money = text.match(
    /(?:LKR|Rs\.?|USD|US\$|\$)\s?\d[\d,]*(?:\.\d+)?\s?(?:k|K)?(?:\s*(?:-|–|to)\s*(?:LKR|Rs\.?|USD|\$)?\s?\d[\d,]*(?:\.\d+)?\s?(?:k|K)?)?(?:\s*(?:per|\/|a)\s*(?:month|year|annum|hour|mo|yr))?/,
  );
  return clean(money?.[0], 80);
}

function findClosingDate(text: string): string | null {
  const lines = text.split(/\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const keyword = lines[i].match(CLOSING_RE);
    if (!keyword) continue;
    const after = lines[i].slice((keyword.index ?? 0) + keyword[0].length);
    const date = parseDateSnippet(`${after} ${lines[i + 1] ?? ""}`.slice(0, 80));
    if (date) return date;
  }
  return null;
}

function findSummary(lines: string[]): string {
  for (const line of lines) {
    if (Object.values(LABEL_RE).some((re) => re.test(line))) continue;
    const words = line.split(/\s+/).length;
    if (words >= 10) {
      const sentence = line.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? line;
      return sentence.length > 240 ? `${sentence.slice(0, 237)}...` : sentence;
    }
  }
  return "";
}

/** Rule-based job details, or null if the text does not look like a job posting. */
export function parseJobLocally(
  text: string,
  options: { force?: boolean } = {},
): ParsedJobDetails | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0].toLowerCase() ?? null;
  const url = text.match(/https?:\/\/[^\s<>"')\]]+/i)?.[0] ?? null;

  const niceIndex = text.search(NICE_TO_HAVE_RE);
  const mainPart = niceIndex >= 0 ? text.slice(0, niceIndex) : text;
  const nicePart = niceIndex >= 0 ? text.slice(niceIndex) : "";
  const required = extractSkills(mainPart);
  const niceToHave = extractSkills(nicePart).filter((skill) => !required.includes(skill));

  const title = findTitle(lines, text);
  if (!title && required.length < (options.force ? 1 : 3)) return null;

  return {
    company_name: findCompany(lines, text, email),
    job_title: title,
    location: findLocation(lines, text),
    salary: findSalary(lines, text),
    employment_type:
      lines.map((line) => line.match(LABEL_RE.type)?.[1]).find(Boolean) ??
      EMPLOYMENT_TYPES.find(([re]) => re.test(text))?.[1] ??
      null,
    closing_date: findClosingDate(text),
    apply_email: email,
    job_url: url,
    required_skills: required,
    nice_to_have_skills: niceToHave,
    summary: findSummary(lines),
  };
}

/** Skill-overlap CV match (no AI). */
export function matchCvLocally(cvText: string, job: ParsedJobDetails): CvMatchResult {
  const cvSkills = new Set(extractSkills(cvText));
  // Cross-platform mobile skills cover the platform requirement too.
  if (cvSkills.has("Flutter") || cvSkills.has("React Native")) {
    cvSkills.add("Android");
    cvSkills.add("iOS");
  }
  if (cvSkills.has("Next.js")) cvSkills.add("React");
  if (cvSkills.has("Supabase")) cvSkills.add("PostgreSQL");
  const technicalRequired = job.required_skills.filter((skill) => !isSoftSkill(skill));
  const required = technicalRequired.length > 0 ? technicalRequired : job.required_skills;
  const nice = job.nice_to_have_skills.filter((skill) => !isSoftSkill(skill));

  const matchedRequired = required.filter((skill) => cvSkills.has(skill));
  const matchedNice = nice.filter((skill) => cvSkills.has(skill));
  const missing = [...required, ...nice].filter((skill) => !cvSkills.has(skill));

  const total = required.length + nice.length * 0.5;
  const score =
    total > 0 ? Math.round(((matchedRequired.length + matchedNice.length * 0.5) / total) * 100) : 0;

  let verdict: string;
  if (total === 0) {
    verdict = "Me job eke skills list ekak hoyaganna bari una, e nisa score ekak hadanna bari.";
  } else if (score >= 75) {
    verdict = "Hondatama match wenawa. Apply karanna! 💪";
  } else if (score >= 50) {
    verdict = "Hodata match wenawa, eth skills kihipayak CV eke penne na.";
  } else if (score >= 25) {
    verdict = "Tikak match wenawa. Missing skills CV eke thiyenawa nam pennanna.";
  } else {
    verdict = "Godak skills match wenne na. Me role eka oyata hari da kiyala hithanna.";
  }

  const tips: string[] = [];
  for (const skill of missing.slice(0, 2)) {
    tips.push(`${skill} oyage CV eke na. Oya eka use karala thiyenawa nam, Skills saha Projects section walata danna.`);
  }
  if (matchedRequired.length > 0) {
    tips.push(
      `Match wena skills (${matchedRequired.slice(0, 3).join(", ")}) Skills list eke udatama danna, eka use karapu project ekakuth pennanna.`,
    );
  }
  if (job.job_title) {
    tips.push(`CV eke uda summary eka "${job.job_title}" role ekata galapena widiyata wenas karanna.`);
  }

  // ATS-style keyword coverage: every skill keyword in the posting, soft
  // skills included, checked against the CV text.
  const allKeywords = [...new Set([...job.required_skills, ...job.nice_to_have_skills])];
  const cvAll = new Set([...cvSkills, ...extractSkills(cvText)]);
  const atsScore =
    allKeywords.length > 0
      ? Math.round((allKeywords.filter((skill) => cvAll.has(skill)).length / allKeywords.length) * 100)
      : 0;

  return {
    score,
    ats_score: atsScore,
    verdict,
    matched_skills: [...matchedRequired, ...matchedNice],
    missing_skills: missing,
    tips: tips.slice(0, 4),
  };
}
