export const JOB_CATEGORIES = [
  "Software Engineering",
  "Full Stack Development",
  "Frontend Development",
  "Backend Development",
  "Mobile Development",
  "Flutter Development",
  "AI / Machine Learning",
  "Data Analytics",
  "QA / Software Testing",
  "IT Support",
  "Cybersecurity",
  "Power Platform",
  "Government IT",
] as const;

export type JobCategory = (typeof JOB_CATEGORIES)[number];

export const JOB_EMPLOYMENT_FILTERS = [
  "Internship",
  "Trainee",
  "Graduate",
  "Junior",
  "Full-time",
  "Part-time",
  "Remote",
] as const;

export type JobEmploymentFilter = (typeof JOB_EMPLOYMENT_FILTERS)[number];

export type CompensationType = "paid" | "unpaid" | "unknown";

export interface JobDiscoveryListing {
  id: string;
  db_listing_id: string | null;
  source_slug: string;
  source_name: string;
  attribution_url: string;
  apply_url: string;
  canonical_url: string;
  title: string;
  company_name: string;
  location: string | null;
  country: string | null;
  district_city: string | null;
  is_remote: boolean;
  categories: JobCategory[];
  employment_types: JobEmploymentFilter[];
  compensation_type: CompensationType;
  salary_text: string | null;
  description_snippet: string;
  posted_at: string | null;
  closing_at: string | null;
}

export interface ManualSourcePortal {
  slug: string;
  name: string;
  region: string;
  description: string;
  baseUrl: string;
  supportsQuerySearch: boolean;
  buildSearchUrl: (keywords: string, location: string) => string;
}

export const MANUAL_SOURCE_PORTALS: ManualSourcePortal[] = [
  {
    slug: "linkedin-manual",
    name: "LinkedIn Jobs",
    region: "Global & Sri Lanka",
    description:
      "Jobs API is restricted to Talent Solutions Partners. Launch a pre-filled search on LinkedIn and import roles you want to save or track.",
    baseUrl: "https://www.linkedin.com/jobs/search/",
    supportsQuerySearch: true,
    buildSearchUrl: (keywords, location) => {
      const params = new URLSearchParams();
      if (keywords.trim()) params.set("keywords", keywords.trim());
      if (location.trim()) params.set("location", location.trim());
      const qs = params.toString();
      return `https://www.linkedin.com/jobs/search/${qs ? `?${qs}` : ""}`;
    },
  },
  {
    slug: "topjobs-manual",
    name: "TopJobs Sri Lanka",
    region: "Sri Lanka",
    description:
      "Closed local portal without a public API or RSS feed. Open TopJobs directly to browse IT/Software vacancies and import listings manually.",
    baseUrl: "https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=SDQ",
    supportsQuerySearch: false,
    buildSearchUrl: () =>
      "https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=SDQ",
  },
  {
    slug: "xpressjobs-manual",
    name: "XpressJobs",
    region: "Sri Lanka",
    description:
      "Closed recruitment platform without public developer APIs. Open XpressJobs search with your keywords and import matching roles.",
    baseUrl: "https://xpress.jobs/jobs",
    supportsQuerySearch: true,
    buildSearchUrl: (keywords) => {
      const params = new URLSearchParams();
      if (keywords.trim()) params.set("keyword", keywords.trim());
      const qs = params.toString();
      return `https://xpress.jobs/jobs${qs ? `?${qs}` : ""}`;
    },
  },
  {
    slug: "intern-lk-manual",
    name: "Intern.lk",
    region: "Sri Lanka",
    description:
      "Entry-level and internship marketplace in Sri Lanka without a public REST API. Browse internships directly and import selected listings.",
    baseUrl: "https://intern.lk",
    supportsQuerySearch: false,
    buildSearchUrl: () => "https://intern.lk",
  },
  {
    slug: "careers-lk-manual",
    name: "Careers.lk",
    region: "Sri Lanka",
    description:
      "Corporate recruitment portal without public feeds. Open Careers.lk to explore vacancies and save or track manually.",
    baseUrl: "https://careers.lk",
    supportsQuerySearch: false,
    buildSearchUrl: () => "https://careers.lk",
  },
  {
    slug: "srilanka-gov-manual",
    name: "Sri Lanka Government Portals",
    region: "Sri Lanka (Public Sector)",
    description:
      "Official Gazette (documents.gov.lk), Public Service Commission (psc.gov.lk), and Ministry of Public Admin (pubad.gov.lk) publish PDF/HTML notices without APIs.",
    baseUrl: "https://www.documents.gov.lk",
    supportsQuerySearch: false,
    buildSearchUrl: () => "https://www.documents.gov.lk",
  },
];
