export interface DedupeCandidateInput {
  company_name: string;
  job_title: string;
  job_url?: string | null;
  location?: string | null;
}

export interface ExistingApplicationDedupeRow {
  id: string;
  company_name: string;
  job_title: string;
  job_url: string | null;
  location: string | null;
  status: string;
  applied_date: string;
}

export interface ExistingSavedJobDedupeRow {
  id: string;
  company_name: string;
  job_title: string;
  source_url: string | null;
  canonical_url: string | null;
  location: string | null;
  source_name: string;
}

export interface DuplicateMatch {
  kind: "application" | "saved_job";
  id: string;
  company_name: string;
  job_title: string;
  location: string | null;
  status?: string;
  applied_date?: string;
  source_name?: string;
  matchReason: string;
}

const COMPANY_SUFFIXES = new Set([
  "inc",
  "incorporated",
  "llc",
  "ltd",
  "limited",
  "pvt",
  "plc",
  "corp",
  "corporation",
  "co",
  "company",
  "gmbh",
  "pte",
]);

const TITLE_SYNONYMS: Record<string, string> = {
  sr: "senior",
  jr: "junior",
  swe: "software engineer",
  dev: "developer",
  eng: "engineer",
  fe: "frontend",
  be: "backend",
  fs: "full stack",
  fullstack: "full stack",
  qa: "quality assurance",
  ml: "machine learning",
  ai: "artificial intelligence",
};

const TRACKING_QUERY_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
  "refid",
  "trk",
  "trkinfo",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "source",
]);

export function normalizeCompanyName(company: string): string {
  const cleaned = company
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";

  const tokens = cleaned.split(" ");
  while (tokens.length > 1 && COMPANY_SUFFIXES.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  return tokens.join(" ");
}

export function normalizeJobTitle(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";

  return cleaned
    .split(" ")
    .map((token) => TITLE_SYNONYMS[token] ?? token)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalizeJobUrl(url: string | null | undefined): string | null {
  const raw = url?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const params = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      if (!TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
        params.append(key, value);
      }
    });
    const queryString = params.toString();
    const pathname = parsed.pathname.replace(/\/+$/, "") || "";
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${queryString ? `?${queryString}` : ""}`;
  } catch {
    return null;
  }
}

function tokenSimilarity(a: string, b: string): number {
  const setA = new Set(a.split(" ").filter(Boolean));
  const setB = new Set(b.split(" ").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function locationsCompatible(
  locA: string | null | undefined,
  locB: string | null | undefined,
): boolean {
  const a = (locA ?? "").toLowerCase().trim();
  const b = (locB ?? "").toLowerCase().trim();
  if (!a || !b) return true;
  return a === b || a.includes(b) || b.includes(a);
}

export function findDuplicateCandidates(
  input: DedupeCandidateInput,
  existingApplications: ExistingApplicationDedupeRow[],
  existingSavedJobs: ExistingSavedJobDedupeRow[],
  excludeApplicationId?: string,
): DuplicateMatch[] {
  const targetCompany = normalizeCompanyName(input.company_name);
  const targetTitle = normalizeJobTitle(input.job_title);
  const targetUrl = canonicalizeJobUrl(input.job_url);

  const matches: DuplicateMatch[] = [];

  for (const app of existingApplications) {
    if (excludeApplicationId && app.id === excludeApplicationId) continue;

    const appUrl = canonicalizeJobUrl(app.job_url);
    const appCompany = normalizeCompanyName(app.company_name);
    const appTitle = normalizeJobTitle(app.job_title);

    let matchReason: string | null = null;

    if (targetUrl && appUrl && targetUrl === appUrl) {
      matchReason = "Same job posting URL";
    } else if (
      targetCompany &&
      appCompany === targetCompany &&
      targetTitle &&
      appTitle === targetTitle
    ) {
      matchReason = locationsCompatible(input.location, app.location)
        ? "Same company, job title, and location"
        : "Same company and job title";
    } else if (
      targetCompany &&
      appCompany === targetCompany &&
      targetTitle &&
      appTitle &&
      tokenSimilarity(targetTitle, appTitle) >= 0.78 &&
      locationsCompatible(input.location, app.location)
    ) {
      matchReason = "Very similar role at the same company";
    }

    if (matchReason) {
      matches.push({
        kind: "application",
        id: app.id,
        company_name: app.company_name,
        job_title: app.job_title,
        location: app.location,
        status: app.status,
        applied_date: app.applied_date,
        matchReason,
      });
    }
  }

  for (const saved of existingSavedJobs) {
    const savedUrl =
      canonicalizeJobUrl(saved.canonical_url) ??
      canonicalizeJobUrl(saved.source_url);
    const savedCompany = normalizeCompanyName(saved.company_name);
    const savedTitle = normalizeJobTitle(saved.job_title);

    let matchReason: string | null = null;

    if (targetUrl && savedUrl && targetUrl === savedUrl) {
      matchReason = "Matches a saved job URL";
    } else if (
      targetCompany &&
      savedCompany === targetCompany &&
      targetTitle &&
      savedTitle === targetTitle
    ) {
      matchReason = "Already in your Saved Jobs";
    }

    if (matchReason) {
      matches.push({
        kind: "saved_job",
        id: saved.id,
        company_name: saved.company_name,
        job_title: saved.job_title,
        location: saved.location,
        source_name: saved.source_name,
        matchReason,
      });
    }
  }

  return matches;
}
