import { canonicalizeJobUrl } from "@/lib/applications/dedupe";
import { createClient } from "@/lib/supabase/server";
import {
  type CompensationType,
  type JobCategory,
  type JobDiscoveryListing,
  type JobEmploymentFilter,
} from "./types";

const FEED_CACHE_TTL_MS = 30 * 60 * 1000;

interface CachedFeedState {
  expiresAt: number;
  listings: JobDiscoveryListing[];
  activeSources: string[];
}

let cachedExternalFeed: CachedFeedState | null = null;
let inFlightExternalFeed: Promise<{
  listings: JobDiscoveryListing[];
  activeSources: string[];
}> | null = null;

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function sanitizeSnippet(raw: unknown, maxLength = 320): string {
  if (typeof raw !== "string") return "";
  const stripped = raw
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (stripped.length <= maxLength) return stripped;
  return `${stripped.slice(0, maxLength - 3).trim()}...`;
}

function classifyCategories(text: string): JobCategory[] {
  const lower = text.toLowerCase();
  const matched: JobCategory[] = [];

  if (/\bflutter\b|\bdart\b/.test(lower)) matched.push("Flutter Development");
  if (
    /\bmobile\b|\bandroid\b|\bios\b|\breact native\b|\bswift\b|\bkotlin\b/.test(
      lower,
    )
  ) {
    matched.push("Mobile Development");
  }
  if (/\bfull[\s-]?stack\b/.test(lower)) matched.push("Full Stack Development");
  if (
    /\bfront[\s-]?end\b|\breact\b|\bnext\.?js\b|\bvue\b|\bangular\b|\bui developer\b/.test(
      lower,
    )
  ) {
    matched.push("Frontend Development");
  }
  if (
    /\bback[\s-]?end\b|\bnode\.?js\b|\bjava\b|\bspring\b|\bgo\b|\bgolang\b|\brust\b|\b\.net\b|\bdjango\b|\bapi\b/.test(
      lower,
    )
  ) {
    matched.push("Backend Development");
  }
  if (
    /\bai\b|\bmachine learning\b|\bml\b|\bllm\b|\bdeep learning\b|\bnlp\b|\bcomputer vision\b/.test(
      lower,
    )
  ) {
    matched.push("AI / Machine Learning");
  }
  if (
    /\bdata\s+analy|\bbusiness intelligence\b|\bpower\s*bi\b|\btableau\b|\bdata engineer\b|\bdata scientist\b|\bsql\b/.test(
      lower,
    )
  ) {
    matched.push("Data Analytics");
  }
  if (
    /\bqa\b|\bquality assurance\b|\bsoftware test|\bautomation test|\bsdet\b|\bplaywright\b|\bcypress\b/.test(
      lower,
    )
  ) {
    matched.push("QA / Software Testing");
  }
  if (
    /\bit support\b|\bhelp\s*desk\b|\bservice desk\b|\bsystem admin|\bsystem operator|\bnetwork\b/.test(
      lower,
    )
  ) {
    matched.push("IT Support");
  }
  if (
    /\bcyber|\bsecurity\b|\bsoc\b|\binfosec\b|\bpenetration\b|\bappsec\b/.test(
      lower,
    )
  ) {
    matched.push("Cybersecurity");
  }
  if (
    /\bpower platform\b|\bpower apps\b|\bpower automate\b|\bdynamics 365\b/.test(
      lower,
    )
  ) {
    matched.push("Power Platform");
  }
  if (/\bgovernment\b|\bpublic sector\b|\bministry\b|\bmunicipal\b/.test(lower)) {
    matched.push("Government IT");
  }
  if (
    matched.length === 0 ||
    /\bsoftware engineer|\bdeveloper\b|\bengineer\b/.test(lower)
  ) {
    if (!matched.includes("Software Engineering")) {
      matched.unshift("Software Engineering");
    }
  }

  return matched;
}

function classifyEmploymentTypes(
  text: string,
  isRemote: boolean,
): JobEmploymentFilter[] {
  const lower = text.toLowerCase();
  const types: JobEmploymentFilter[] = [];

  if (/\bintern(ship)?\b/.test(lower)) types.push("Internship");
  if (/\btrainee\b/.test(lower)) types.push("Trainee");
  if (/\bgraduate\b|\bfresh grad\b|\bentry[\s-]?level\b/.test(lower)) {
    types.push("Graduate");
  }
  if (/\bjunior\b|\bjr\.?\b|\bassociate\b/.test(lower)) types.push("Junior");
  if (/\bpart[\s-]?time\b/.test(lower)) types.push("Part-time");
  if (/\bfull[\s-]?time\b/.test(lower) || !types.includes("Part-time")) {
    types.push("Full-time");
  }
  if (isRemote || /\bremote\b|\banywhere\b|\bwork from home\b/.test(lower)) {
    types.push("Remote");
  }

  return types;
}

function detectLocationFields(
  rawLocation: string | null,
  isRemote: boolean,
): { country: string | null; district_city: string | null } {
  const loc = (rawLocation ?? "").trim();
  if (!loc) {
    return {
      country: isRemote ? "Remote / Global" : null,
      district_city: null,
    };
  }

  const parts = loc
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    return {
      district_city: parts[0],
      country: parts[parts.length - 1],
    };
  }

  if (/sri lanka|colombo|kandy|galle/i.test(loc)) {
    return {
      country: "Sri Lanka",
      district_city: /sri lanka/i.test(loc) ? null : loc,
    };
  }

  return {
    country: loc,
    district_city: null,
  };
}

function detectCompensationType(
  salaryText: string | null,
  combinedText: string,
): CompensationType {
  if (/\bunpaid\b|\bvolunteer\b/.test(combinedText.toLowerCase())) {
    return "unpaid";
  }
  if (salaryText && salaryText.trim().length > 0) {
    return "paid";
  }
  return "unknown";
}

// Use cache: "no-store" so large external JSON payloads (e.g. Arbeitnow > 2 MB)
// never trigger Next.js Data Cache 2 MB errors; normalized outputs are cached in-memory.
async function fetchJsonNoStore(
  url: string,
  extraHeaders?: Record<string, string>,
): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", ...extraHeaders },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchTextNoStore(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function fetchRemotiveJobs(): Promise<JobDiscoveryListing[]> {
  const json = (await fetchJsonNoStore(
    "https://remotive.com/api/remote-jobs?limit=25",
  )) as { jobs?: Array<Record<string, unknown>> } | null;

  if (!json?.jobs) return [];

  return json.jobs
    .filter((job) => isSafeHttpUrl(job.url) && typeof job.title === "string")
    .slice(0, 25)
    .map((job) => {
      const url = String(job.url);
      const title = String(job.title);
      const company = String(job.company_name ?? "Unknown Company");
      const location =
        typeof job.candidate_required_location === "string" &&
        job.candidate_required_location.trim()
          ? job.candidate_required_location.trim()
          : "Worldwide (Remote)";
      const salary =
        typeof job.salary === "string" && job.salary.trim()
          ? job.salary.trim()
          : null;
      const snippet = sanitizeSnippet(job.description);
      const combined = `${title} ${String(job.category ?? "")} ${Array.isArray(job.tags) ? job.tags.join(" ") : ""} ${String(job.job_type ?? "")} ${snippet}`;
      const locFields = detectLocationFields(location, true);

      return {
        id: `remotive-${String(job.id ?? url)}`,
        db_listing_id: null,
        source_slug: "remotive",
        source_name: "Remotive",
        attribution_url: "https://remotive.com",
        apply_url: url,
        canonical_url: canonicalizeJobUrl(url) ?? url,
        title,
        company_name: company,
        location,
        country: locFields.country,
        district_city: locFields.district_city,
        is_remote: true,
        categories: classifyCategories(combined),
        employment_types: classifyEmploymentTypes(combined, true),
        compensation_type: detectCompensationType(salary, combined),
        salary_text: salary,
        description_snippet: snippet,
        posted_at:
          typeof job.publication_date === "string"
            ? job.publication_date
            : null,
        closing_at: null,
      };
    });
}

async function fetchArbeitnowJobs(): Promise<JobDiscoveryListing[]> {
  const json = (await fetchJsonNoStore(
    "https://www.arbeitnow.com/api/job-board-api",
  )) as { data?: Array<Record<string, unknown>> } | null;

  if (!json?.data) return [];

  return json.data
    .filter((job) => isSafeHttpUrl(job.url) && typeof job.title === "string")
    .slice(0, 25)
    .map((job) => {
      const url = String(job.url);
      const title = String(job.title);
      const company = String(job.company_name ?? "Unknown Company");
      const isRemote = Boolean(job.remote);
      const location =
        typeof job.location === "string" && job.location.trim()
          ? job.location.trim()
          : isRemote
            ? "Remote"
            : null;
      const snippet = sanitizeSnippet(job.description);
      const tags = Array.isArray(job.tags) ? job.tags.join(" ") : "";
      const jobTypes = Array.isArray(job.job_types)
        ? job.job_types.join(" ")
        : "";
      const combined = `${title} ${tags} ${jobTypes} ${snippet}`;
      const locFields = detectLocationFields(location, isRemote);
      const createdAtSec =
        typeof job.created_at === "number" ? job.created_at : null;

      return {
        id: `arbeitnow-${String(job.slug ?? url)}`,
        db_listing_id: null,
        source_slug: "arbeitnow",
        source_name: "Arbeitnow",
        attribution_url: "https://www.arbeitnow.com",
        apply_url: url,
        canonical_url: canonicalizeJobUrl(url) ?? url,
        title,
        company_name: company,
        location,
        country: locFields.country,
        district_city: locFields.district_city,
        is_remote: isRemote,
        categories: classifyCategories(combined),
        employment_types: classifyEmploymentTypes(combined, isRemote),
        compensation_type: detectCompensationType(null, combined),
        salary_text: null,
        description_snippet: snippet,
        posted_at: createdAtSec
          ? new Date(createdAtSec * 1000).toISOString()
          : null,
        closing_at: null,
      };
    });
}

async function fetchHimalayasJobs(): Promise<JobDiscoveryListing[]> {
  const json = (await fetchJsonNoStore(
    "https://himalayas.app/jobs/api?limit=25",
  )) as { jobs?: Array<Record<string, unknown>> } | null;

  if (!json?.jobs) return [];

  return json.jobs
    .filter(
      (job) =>
        isSafeHttpUrl(job.applicationLink ?? job.guid) &&
        typeof job.title === "string",
    )
    .slice(0, 25)
    .map((job) => {
      const applyUrl = String(job.applicationLink ?? job.guid);
      const title = String(job.title);
      const company = String(job.companyName ?? "Unknown Company");
      const restrictions = Array.isArray(job.locationRestrictions)
        ? job.locationRestrictions.filter(
            (v): v is string => typeof v === "string",
          )
        : [];
      const location =
        restrictions.length > 0 ? restrictions.join(", ") : "Worldwide (Remote)";
      const minSal = typeof job.minSalary === "number" ? job.minSalary : null;
      const maxSal = typeof job.maxSalary === "number" ? job.maxSalary : null;
      const currency =
        typeof job.currency === "string" && job.currency ? job.currency : "USD";
      const salary =
        minSal && maxSal
          ? `${currency} ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}`
          : minSal
            ? `${currency} ${minSal.toLocaleString()}+`
            : null;
      const snippet = sanitizeSnippet(job.excerpt ?? job.description);
      const categoriesRaw = Array.isArray(job.categories)
        ? job.categories.join(" ")
        : "";
      const seniority = Array.isArray(job.seniority)
        ? job.seniority.join(" ")
        : "";
      const combined = `${title} ${categoriesRaw} ${seniority} ${String(job.employmentType ?? "")} ${snippet}`;
      const locFields = detectLocationFields(location, true);
      const pubDateSec = typeof job.pubDate === "number" ? job.pubDate : null;
      const expirySec =
        typeof job.expiryDate === "number" ? job.expiryDate : null;

      return {
        id: `himalayas-${String(job.guid ?? applyUrl)}`,
        db_listing_id: null,
        source_slug: "himalayas",
        source_name: "Himalayas",
        attribution_url: "https://himalayas.app",
        apply_url: applyUrl,
        canonical_url: canonicalizeJobUrl(applyUrl) ?? applyUrl,
        title,
        company_name: company,
        location,
        country: locFields.country,
        district_city: locFields.district_city,
        is_remote: true,
        categories: classifyCategories(combined),
        employment_types: classifyEmploymentTypes(combined, true),
        compensation_type: detectCompensationType(salary, combined),
        salary_text: salary,
        description_snippet: snippet,
        posted_at: pubDateSec
          ? new Date(pubDateSec * 1000).toISOString()
          : null,
        closing_at: expirySec
          ? new Date(expirySec * 1000).toISOString()
          : null,
      };
    });
}

async function fetchRemoteOkJobs(): Promise<JobDiscoveryListing[]> {
  const json = (await fetchJsonNoStore("https://remoteok.com/api", {
    "User-Agent": "HireFlow-JobTracker/1.0",
  })) as Array<Record<string, unknown>> | null;

  if (!Array.isArray(json)) return [];

  return json
    .filter(
      (job) =>
        job &&
        typeof job.position === "string" &&
        job.id != null &&
        isSafeHttpUrl(job.apply_url ?? job.url),
    )
    .slice(0, 25)
    .map((job) => {
      const applyUrl = String(job.apply_url ?? job.url);
      const title = String(job.position);
      const company =
        typeof job.company === "string" && job.company.trim()
          ? job.company.trim()
          : "Remote Company";
      const location =
        typeof job.location === "string" && job.location.trim()
          ? job.location.trim()
          : "Worldwide (Remote)";
      const minSal =
        typeof job.salary_min === "number" && job.salary_min > 0
          ? job.salary_min
          : null;
      const maxSal =
        typeof job.salary_max === "number" && job.salary_max > 0
          ? job.salary_max
          : null;
      const salary =
        minSal && maxSal
          ? `USD ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}`
          : minSal
            ? `USD ${minSal.toLocaleString()}+`
            : null;
      const snippet = sanitizeSnippet(job.description);
      const tags = Array.isArray(job.tags) ? job.tags.join(" ") : "";
      const combined = `${title} ${tags} ${snippet}`;
      const locFields = detectLocationFields(location, true);
      const postedAt =
        typeof job.date === "string"
          ? job.date
          : typeof job.epoch === "number"
            ? new Date(job.epoch * 1000).toISOString()
            : null;

      return {
        id: `remoteok-${String(job.id)}`,
        db_listing_id: null,
        source_slug: "remoteok",
        source_name: "Remote OK",
        attribution_url: "https://remoteok.com",
        apply_url: applyUrl,
        canonical_url: canonicalizeJobUrl(applyUrl) ?? applyUrl,
        title,
        company_name: company,
        location,
        country: locFields.country,
        district_city: locFields.district_city,
        is_remote: true,
        categories: classifyCategories(combined),
        employment_types: classifyEmploymentTypes(combined, true),
        compensation_type: detectCompensationType(salary, combined),
        salary_text: salary,
        description_snippet: snippet,
        posted_at: postedAt,
        closing_at: null,
      };
    });
}

async function fetchWeWorkRemotelyRss(): Promise<JobDiscoveryListing[]> {
  const xml = await fetchTextNoStore(
    "https://weworkremotely.com/remote-jobs.rss",
  );
  if (!xml) return [];

  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const listings: JobDiscoveryListing[] = [];

  for (const itemXml of itemMatches.slice(0, 20)) {
    const extract = (tag: string) => {
      const m = itemXml.match(
        new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"),
      );
      if (!m) return "";
      return m[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1").trim();
    };

    const rawTitle = sanitizeSnippet(extract("title"), 180);
    const link = extract("link");
    if (!rawTitle || !isSafeHttpUrl(link)) continue;

    const colonIdx = rawTitle.indexOf(":");
    const company =
      colonIdx > 0 ? rawTitle.slice(0, colonIdx).trim() : "Remote Company";
    const title =
      colonIdx > 0 ? rawTitle.slice(colonIdx + 1).trim() : rawTitle;
    const region =
      sanitizeSnippet(extract("region"), 80) || "Worldwide (Remote)";
    const categoryTag = sanitizeSnippet(extract("category"), 80);
    const snippet = sanitizeSnippet(extract("description"));
    const pubDate = extract("pubDate");
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const combined = `${title} ${categoryTag} ${snippet}`;
    const locFields = detectLocationFields(region, true);

    listings.push({
      id: `wwr-${canonicalizeJobUrl(link) ?? link}`,
      db_listing_id: null,
      source_slug: "weworkremotely",
      source_name: "We Work Remotely",
      attribution_url: "https://weworkremotely.com",
      apply_url: link,
      canonical_url: canonicalizeJobUrl(link) ?? link,
      title,
      company_name: company,
      location: region,
      country: locFields.country,
      district_city: locFields.district_city,
      is_remote: true,
      categories: classifyCategories(combined),
      employment_types: classifyEmploymentTypes(combined, true),
      compensation_type: detectCompensationType(null, combined),
      salary_text: null,
      description_snippet: snippet,
      posted_at:
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toISOString()
          : null,
      closing_at: null,
    });
  }

  return listings;
}

function parseItProDate(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const trimmed = raw.trim();
  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const parsed = new Date(isoCandidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

async function fetchItProLkJobs(): Promise<JobDiscoveryListing[]> {
  const json = (await fetchJsonNoStore("https://itpro.lk/api/v1/jobs")) as
    | Array<Record<string, unknown>>
    | {
        data?: Array<Record<string, unknown>>;
        jobs?: Array<Record<string, unknown>>;
      }
    | null;

  const rows = Array.isArray(json)
    ? json
    : Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.jobs)
        ? json.jobs
        : [];

  return rows
    .slice(0, 20)
    .filter((job) => typeof job.title === "string" && job.id != null)
    .map((job) => {
      const id = String(job.id);
      const rawUrl = job.url ?? job.apply_url ?? job.link ?? job.website;
      const applyUrl = isSafeHttpUrl(rawUrl) ? rawUrl : "https://itpro.lk";
      const title = String(job.title).trim();
      const company =
        typeof (job.company_name ?? job.company) === "string" &&
        String(job.company_name ?? job.company).trim()
          ? String(job.company_name ?? job.company).trim()
          : "Sri Lanka Tech Employer";

      // ITPro API returns numeric location IDs (e.g. "76") without a lookup name;
      // fall back safely to "Sri Lanka" instead of displaying raw numeric IDs.
      const rawLoc =
        typeof job.location === "string" ? job.location.trim() : "";
      const location =
        rawLoc && !/^\d+$/.test(rawLoc) ? rawLoc : "Sri Lanka";
      const isRemote = /remote/i.test(location);
      const salary =
        typeof job.salary === "string" && job.salary.trim()
          ? job.salary.trim()
          : null;
      const snippet = sanitizeSnippet(job.description ?? job.summary);
      const combined = `${title} ${String(job.category ?? "")} ${String(job.type ?? "")} ${snippet}`;
      const locFields = detectLocationFields(location, isRemote);

      const baseCanonical = canonicalizeJobUrl(applyUrl) ?? applyUrl;
      // Keep canonical_url unique per ITPro job ID when the API only supplies a company homepage or generic link
      const uniqueCanonical = `${baseCanonical}#itpro-${id}`;

      return {
        id: `itpro-${id}`,
        db_listing_id: null,
        source_slug: "itpro-lk",
        source_name: "ITPro.lk",
        attribution_url: "https://itpro.lk",
        apply_url: applyUrl,
        canonical_url: uniqueCanonical,
        title,
        company_name: company,
        location,
        country: locFields.country ?? "Sri Lanka",
        district_city: locFields.district_city,
        is_remote: isRemote,
        categories: classifyCategories(combined),
        employment_types: classifyEmploymentTypes(combined, isRemote),
        compensation_type: detectCompensationType(salary, combined),
        salary_text: salary,
        description_snippet: snippet,
        posted_at: parseItProDate(
          job.created_on ?? job.created_at ?? job.posted_at,
        ),
        closing_at:
          typeof job.closing_date === "string" ? job.closing_date : null,
      };
    });
}

async function fetchSampleCompanyAtsJobs(): Promise<JobDiscoveryListing[]> {
  const [stripeJson, linearJson] = await Promise.all([
    fetchJsonNoStore(
      "https://boards-api.greenhouse.io/v1/boards/stripe/jobs?content=false",
    ) as Promise<{ jobs?: Array<Record<string, unknown>> } | null>,
    fetchJsonNoStore(
      "https://api.ashbyhq.com/posting-api/job-board/linear",
    ) as Promise<{ jobs?: Array<Record<string, unknown>> } | null>,
  ]);

  const listings: JobDiscoveryListing[] = [];

  for (const job of (stripeJson?.jobs ?? []).slice(0, 12)) {
    const url = job.absolute_url;
    if (!isSafeHttpUrl(url) || typeof job.title !== "string") continue;
    const locObj = job.location as { name?: string } | undefined;
    const location = locObj?.name?.trim() || null;
    const isRemote = /remote/i.test(location ?? "");
    const combined = `${job.title} ${location ?? ""}`;
    const locFields = detectLocationFields(location, isRemote);

    listings.push({
      id: `greenhouse-stripe-${String(job.id ?? url)}`,
      db_listing_id: null,
      source_slug: "greenhouse",
      source_name: "Stripe Careers (Greenhouse)",
      attribution_url: "https://boards.greenhouse.io/stripe",
      apply_url: url,
      canonical_url: canonicalizeJobUrl(url) ?? url,
      title: job.title,
      company_name: "Stripe",
      location,
      country: locFields.country,
      district_city: locFields.district_city,
      is_remote: isRemote,
      categories: classifyCategories(combined),
      employment_types: classifyEmploymentTypes(combined, isRemote),
      compensation_type: "unknown",
      salary_text: null,
      description_snippet:
        "Official career board listing via Greenhouse public API.",
      posted_at: typeof job.updated_at === "string" ? job.updated_at : null,
      closing_at: null,
    });
  }

  for (const job of (linearJson?.jobs ?? []).slice(0, 12)) {
    const url = job.jobUrl ?? job.applyUrl;
    if (!isSafeHttpUrl(url) || typeof job.title !== "string") continue;
    const location =
      typeof job.location === "string" && job.location.trim()
        ? job.location.trim()
        : Boolean(job.isRemote)
          ? "Remote"
          : null;
    const isRemote = Boolean(job.isRemote) || /remote/i.test(location ?? "");
    const combined = `${job.title} ${String(job.department ?? "")} ${String(job.employmentType ?? "")}`;
    const locFields = detectLocationFields(location, isRemote);

    listings.push({
      id: `ashby-linear-${String(job.id ?? url)}`,
      db_listing_id: null,
      source_slug: "ashby",
      source_name: "Linear Careers (Ashby)",
      attribution_url: "https://jobs.ashbyhq.com/linear",
      apply_url: url,
      canonical_url: canonicalizeJobUrl(url) ?? url,
      title: job.title,
      company_name: "Linear",
      location,
      country: locFields.country,
      district_city: locFields.district_city,
      is_remote: isRemote,
      categories: classifyCategories(combined),
      employment_types: classifyEmploymentTypes(combined, isRemote),
      compensation_type: "unknown",
      salary_text: null,
      description_snippet: sanitizeSnippet(
        job.descriptionPlain ??
          "Official career board listing via Ashby public API.",
      ),
      posted_at: typeof job.publishedAt === "string" ? job.publishedAt : null,
      closing_at: null,
    });
  }

  return listings;
}

async function loadExternalFeedWithTtlCache(): Promise<{
  listings: JobDiscoveryListing[];
  activeSources: string[];
}> {
  const now = Date.now();
  if (cachedExternalFeed && cachedExternalFeed.expiresAt > now) {
    return {
      listings: cachedExternalFeed.listings,
      activeSources: cachedExternalFeed.activeSources,
    };
  }

  if (inFlightExternalFeed) {
    return inFlightExternalFeed;
  }

  inFlightExternalFeed = (async () => {
    const results = await Promise.allSettled([
      fetchRemotiveJobs(),
      fetchArbeitnowJobs(),
      fetchHimalayasJobs(),
      fetchRemoteOkJobs(),
      fetchWeWorkRemotelyRss(),
      fetchItProLkJobs(),
      fetchSampleCompanyAtsJobs(),
    ]);

    const combined: JobDiscoveryListing[] = [];
    const seenKeys = new Set<string>();

    for (const res of results) {
      if (res.status !== "fulfilled") continue;
      for (const item of res.value) {
        const key = item.canonical_url;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        combined.push(item);
      }
    }

    combined.sort((a, b) => {
      const ta = a.posted_at ? new Date(a.posted_at).getTime() : 0;
      const tb = b.posted_at ? new Date(b.posted_at).getTime() : 0;
      return tb - ta;
    });

    const activeSources = Array.from(
      new Set(combined.map((item) => item.source_name)),
    );

    if (combined.length > 0) {
      cachedExternalFeed = {
        listings: combined,
        activeSources,
        expiresAt: Date.now() + FEED_CACHE_TTL_MS,
      };
    }

    return { listings: combined, activeSources };
  })();

  try {
    return await inFlightExternalFeed;
  } finally {
    inFlightExternalFeed = null;
  }
}

export async function getJobDiscoveryFeed(): Promise<{
  listings: JobDiscoveryListing[];
  activeSources: string[];
  feedWarning: string | null;
}> {
  const supabase = await createClient();

  const dbRes = await supabase
    .from("job_listings")
    .select(
      "id, external_id, canonical_url, apply_url, title, company_name, location, country, district_city, is_remote, categories, employment_types, compensation_type, salary_text, description_snippet, posted_at, closing_at, job_sources(slug, name, attribution_url)",
    )
    .eq("is_active", true)
    .order("posted_at", { ascending: false })
    .limit(120);

  if (!dbRes.error && dbRes.data && dbRes.data.length > 0) {
    const dbListings: JobDiscoveryListing[] = dbRes.data.map((row) => {
      const src = row.job_sources as unknown as {
        slug?: string;
        name?: string;
        attribution_url?: string;
      } | null;

      return {
        id: row.id as string,
        db_listing_id: row.id as string,
        source_slug: src?.slug ?? "synced",
        source_name: src?.name ?? "Synced Feed",
        attribution_url: src?.attribution_url ?? (row.apply_url as string),
        apply_url: row.apply_url as string,
        canonical_url: row.canonical_url as string,
        title: row.title as string,
        company_name: row.company_name as string,
        location: (row.location as string | null) ?? null,
        country: (row.country as string | null) ?? null,
        district_city: (row.district_city as string | null) ?? null,
        is_remote: Boolean(row.is_remote),
        categories: (row.categories as JobCategory[]) ?? [
          "Software Engineering",
        ],
        employment_types:
          (row.employment_types as JobEmploymentFilter[]) ?? ["Full-time"],
        compensation_type:
          (row.compensation_type as CompensationType) ?? "unknown",
        salary_text: (row.salary_text as string | null) ?? null,
        description_snippet: (row.description_snippet as string | null) ?? "",
        posted_at: (row.posted_at as string | null) ?? null,
        closing_at: (row.closing_at as string | null) ?? null,
      };
    });

    const activeSources = Array.from(
      new Set(dbListings.map((item) => item.source_name)),
    );

    return { listings: dbListings, activeSources, feedWarning: null };
  }

  const { listings, activeSources } = await loadExternalFeedWithTtlCache();

  const feedWarning =
    listings.length === 0
      ? "Live external job feeds could not be reached right now. You can still use the External Source Portals & Manual Job Importer below."
      : null;

  return { listings, activeSources, feedWarning };
}
