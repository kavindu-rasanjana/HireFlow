// Free, rule-based application email writer: builds a cover email from the
// parsed job details and the user's saved CV text (no AI or API key needed).

import type { ApplicationEmailDraft, CvMatchResult, ParsedJobDetails } from "@/lib/ai/types";
import { extractSkills, isSoftSkill } from "@/lib/assistant/skills";

export interface CvProject {
  name: string;
  subtitle: string | null;
  tech: string[];
  liveUrl: string | null;
  repoUrl: string | null;
}

export interface CvProfile {
  name: string | null;
  phone: string | null;
  email: string | null;
  portfolio: string | null;
  linkedin: string | null;
  github: string | null;
  degree: string | null;
  university: string | null;
  skills: string[];
  projects: CvProject[];
}

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE_RE = /(?:\+\d{1,3}[\s-]?)?\(?\d{2,4}\)?(?:[\s-]?\d{2,4}){2,3}/;
const DOMAIN_RE =
  /(?<![@\w.-])(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:me|com|dev|io|lk|net|org|app|site|tech|xyz|online|page|vercel\.app|netlify\.app|web\.app|github\.io)(?:\/[\w\-./#%]*)?/gi;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\w%-]+\/?/i;
const GITHUB_PROFILE_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/([\w-]+)(?![\w-]*\/[\w.-])/i;
const GITHUB_REPO_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/[\w.-]+/gi;
const DEGREE_RE =
  /\b(?:B\.?\s?Sc\.?|B\.?\s?Eng\.?|B\.?\s?Tech|B\.?\s?A\.?|BIT|BICT|M\.?\s?Sc\.?|HND|Bachelor|Master|Higher National Diploma|Diploma)\b(?:\s*\(Hons\.?\))?[^\n|,–—]*/i;
const UNIVERSITY_RE =
  /\b(?:University of [A-Z][\w']*(?:\s+(?:of\s+)?[A-Z][\w']*){0,4}|(?:[A-Z][\w']*\s+){1,3}University(?:\s+of\s+[A-Z][\w']*(?:\s+[A-Z][\w']*){0,3})?|SLIIT|NSBM(?: Green University)?|IIT|ICBT|APIIT|NIBM|Informatics Institute of Technology)\b/;
const HEADING_RE =
  /^\s*(?:education|experience|work experience|professional experience|skills|technical skills|projects|personal projects|academic projects|certifications?|achievements|awards|languages|references|referees|interests|volunteer(?:ing)?|activities|summary|profile|about me|contact)\s*:?\s*$/i;
const PROJECT_HEADING_RE = /^\s*(?:(?:personal|academic|key|selected|featured)\s+)?projects?\s*:?\s*$/i;
const CONCEPTS_RE =
  /^(?:OOP|REST APIs|Git|GitHub|Agile|Scrum|Data structures|Algorithms|Testing|CI\/CD|Docker)$/i;
const LINK_LINE_RE = /^\s*(?:live|demo|live demo|github|repo|source|link|url|website)\b/i;

function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function toUrl(raw: string): string {
  const trimmed = raw.replace(/[).,;]+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(" ")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

function looksLikeName(line: string): boolean {
  if (/[\d@|:/]/.test(line)) return false;
  const words = line.split(" ");
  return words.length >= 2 && words.length <= 4 && words.every((w) => /^[A-Za-z.'-]+$/.test(w));
}

function findProjects(all: string[]): CvProject[] {
  const start = all.findIndex((line) => PROJECT_HEADING_RE.test(line));
  if (start === -1) return [];
  const section: string[] = [];
  for (const line of all.slice(start + 1)) {
    if (HEADING_RE.test(line) || (line === line.toUpperCase() && /^[A-Z ]{4,30}$/.test(line))) break;
    section.push(line);
  }

  const projects: { header: string; body: string[] }[] = [];
  for (const raw of section) {
    const line = raw.replace(/^[•●▪◦*-]\s*/, "");
    const firstSegment = line.split(/\s+[–—|-]\s+|\s*\|\s*|:\s+/)[0] ?? "";
    const isHeader =
      !/^[•●▪◦*-]/.test(raw) &&
      !LINK_LINE_RE.test(line) &&
      !/[.!]$/.test(line) &&
      firstSegment.split(" ").length <= 5 &&
      /^[A-Z0-9]/.test(firstSegment);
    if (isHeader) projects.push({ header: line, body: [] });
    else if (projects.length > 0) projects[projects.length - 1].body.push(line);
  }

  return projects.slice(0, 4).map(({ header, body }) => {
    const parts = header.split(/\s+[–—-]\s+|\s*\|\s*|:\s+/).map((p) => p.trim()).filter(Boolean);
    const name = parts[0];
    const rest = parts.slice(1);
    const subtitle =
      rest.find((p) => extractSkills(p).length === 0 && /[a-z]/i.test(p) && p.split(" ").length <= 8) ?? null;
    const block = [header, ...body].join("\n");
    const tech = extractSkills(block)
      .filter((s) => !isSoftSkill(s) && !CONCEPTS_RE.test(s))
      .slice(0, 4);

    const compact = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const repos = block.match(GITHUB_REPO_RE) ?? [];
    const repo =
      repos.find((r) => r.toLowerCase().replace(/[^a-z0-9]/g, "").endsWith(compact)) ?? repos[0] ?? null;
    const domains = (block.match(DOMAIN_RE) ?? []).filter((d) => !/github\.com|linkedin\.com/i.test(d));
    return {
      name,
      subtitle,
      tech,
      liveUrl: domains[0] ? toUrl(domains[0]) : null,
      repoUrl: repo ? toUrl(repo) : null,
    };
  });
}

export function extractCvProfile(cvText: string): CvProfile {
  const all = lines(cvText);
  const header = all.slice(0, 6).join("\n");

  const nameLine = all.slice(0, 3).find(looksLikeName) ?? null;
  const name = nameLine ? (nameLine === nameLine.toUpperCase() ? titleCase(nameLine) : nameLine) : null;

  const email = cvText.match(EMAIL_RE)?.[0] ?? null;
  const phoneMatch = header.replace(EMAIL_RE, " ").match(PHONE_RE)?.[0] ?? cvText.match(PHONE_RE)?.[0] ?? null;
  const phone = phoneMatch && phoneMatch.replace(/\D/g, "").length >= 9 ? phoneMatch.trim() : null;

  const linkedinRaw = cvText.match(LINKEDIN_RE)?.[0] ?? null;
  const githubRaw = cvText.match(GITHUB_PROFILE_RE)?.[0] ?? null;
  const portfolioRaw =
    (header.replace(EMAIL_RE, " ").match(DOMAIN_RE) ?? []).find(
      (d) => !/linkedin\.com|github\.com/i.test(d),
    ) ?? null;

  const degreeLine = all.find((line) => DEGREE_RE.test(line) && !/^(?:certifi|course)/i.test(line)) ?? null;
  const degree = degreeLine?.match(DEGREE_RE)?.[0].replace(/\s+(?:at|from|in)\s*$/i, "").trim() ?? null;
  const university =
    (degreeLine?.match(UNIVERSITY_RE) ?? cvText.match(UNIVERSITY_RE))?.[0].trim() ?? null;

  return {
    name,
    phone,
    email,
    portfolio: portfolioRaw ? toUrl(portfolioRaw) : null,
    linkedin: linkedinRaw ? toUrl(linkedinRaw) : null,
    github: githubRaw ? toUrl(githubRaw) : null,
    degree: degree && degree.length > 3 ? degree : null,
    university,
    skills: extractSkills(cvText).filter((s) => !isSoftSkill(s)),
    projects: findProjects(all),
  };
}

function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

function workStyle(details: ParsedJobDetails): string[] {
  const words: string[] = [];
  const where = `${details.location ?? ""} ${details.summary}`.toLowerCase();
  if (/\bremote\b/.test(where)) words.push("remote");
  else if (/\bhybrid\b/.test(where)) words.push("hybrid");
  const type = (details.employment_type ?? "").toLowerCase();
  if (/part/.test(type)) words.push("part-time");
  else if (/intern/.test(type)) words.push("internship");
  else if (/contract/.test(type)) words.push("contract");
  return words;
}

export function writeApplicationEmail(
  details: ParsedJobDetails,
  cvText: string,
  match: CvMatchResult | null,
  fallback: { name?: string | null; email?: string | null } = {},
): ApplicationEmailDraft {
  const cv = extractCvProfile(cvText);
  const name = cv.name ?? fallback.name ?? "";
  const email = cv.email ?? fallback.email ?? null;
  const title = details.job_title?.trim() || "advertised";
  const company = details.company_name?.trim() || "your company";
  const type = details.employment_type?.trim();
  const positionLabel =
    type && !title.toLowerCase().includes(type.toLowerCase().split(/[\s-]/)[0]) && title !== "advertised"
      ? `${title} (${type})`
      : title;

  // Skills: ones the job asks for (and the CV has) first, then the rest of the CV.
  const jobSkills = new Set(
    [...details.required_skills, ...details.nice_to_have_skills].map((s) => s.toLowerCase()),
  );
  const matched = (match?.matched_skills ?? cv.skills.filter((s) => jobSkills.has(s.toLowerCase()))).filter(
    (s) => !isSoftSkill(s),
  );
  const ordered = [...new Set([...matched, ...cv.skills])];
  const tools = ordered.filter((s) => !CONCEPTS_RE.test(s)).slice(0, 8);
  const extras = ordered.filter((s) => CONCEPTS_RE.test(s)).slice(0, 5);
  const missing = (match?.missing_skills ?? []).filter((s) => !isSoftSkill(s)).slice(0, 3);

  const paragraphs: string[] = [];
  paragraphs.push(`I am writing to apply for the ${positionLabel} position at ${company}.`);

  if (cv.degree || cv.university) {
    const degree = cv.degree ?? "degree";
    paragraphs.push(
      `I have studied for ${article(degree)} ${degree}${cv.university ? ` at ${cv.university}` : ""}.`,
    );
  }

  const featured = cv.projects[0];
  let practice = tools.length
    ? `I have practical experience in software development through personal and academic projects using ${listJoin(tools)}.`
    : "I have practical experience in software development through personal and academic projects.";
  if (featured) {
    const what = featured.subtitle ? `, ${article(featured.subtitle)} ${featured.subtitle.toLowerCase()}` : "";
    const built = featured.tech.length ? ` built with ${listJoin(featured.tech)}` : "";
    practice += ` I have also developed ${featured.name}${what}${built}.`;
  }
  paragraphs.push(practice);

  const growth = missing.length
    ? `I am eager to strengthen my software engineering skills, including ${listJoin(missing)}, and contribute to your team.`
    : "I am eager to strengthen my software engineering skills, learn new technologies, and contribute to your team.";
  paragraphs.push(
    extras.length ? `In addition, I have experience with ${listJoin(extras)}. ${growth}` : growth,
  );

  const style = workStyle(details);
  paragraphs.push(
    style.length
      ? `I am particularly interested in this ${style.join(", ")} opportunity because it would let me grow professionally while contributing to real projects at ${company}.`
      : `I am particularly interested in this opportunity because it would let me grow professionally while contributing to real projects at ${company}.`,
  );

  const linkNames = [cv.portfolio ? "portfolio" : "", cv.github ? "GitHub profile" : ""].filter(Boolean);
  paragraphs.push(
    `Please find my CV attached.${linkNames.length ? ` I have also included my ${linkNames.join(" and ")} for your review.` : ""}`,
  );
  paragraphs.push("Thank you for your time and consideration. I look forward to hearing from you.");

  const signature = [
    "Best regards,",
    name,
    cv.phone ? `Phone: ${cv.phone}` : "",
    email ? `Email: ${email}` : "",
    cv.portfolio ? `Portfolio: ${cv.portfolio}` : "",
    cv.linkedin ? `LinkedIn: ${cv.linkedin}` : "",
    cv.github ? `GitHub: ${cv.github}` : "",
  ].filter(Boolean);

  const blocks = ["Dear Hiring Team,", ...paragraphs, signature.join("\n")];
  if (featured && (featured.liveUrl || featured.repoUrl)) {
    blocks.push(
      [
        `Featured Project – ${featured.name}`,
        featured.liveUrl ? `Live Demo: ${featured.liveUrl}` : "",
        featured.repoUrl ? `GitHub: ${featured.repoUrl}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  return {
    to: details.apply_email,
    subject: `Application for ${title === "advertised" ? "the Advertised Position" : positionLabel}${name ? ` – ${name}` : ""}`,
    body: blocks.join("\n\n"),
  };
}
