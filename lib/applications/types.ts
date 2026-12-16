import {
  canonicalizeJobUrl,
  normalizeCompanyName,
  normalizeJobTitle,
} from "./dedupe";

export const APPLICATION_STATUSES = [
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Rejected",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_METHODS = [
  "website",
  "email",
  "referral",
  "recruiter",
  "other",
] as const;

export type ApplicationMethod = (typeof APPLICATION_METHODS)[number];

export const APPLICATION_METHOD_LABELS: Record<ApplicationMethod, string> = {
  website: "Website / Portal",
  email: "Email Application",
  referral: "Referral",
  recruiter: "Recruiter Outreach",
  other: "Other",
};

export interface Application {
  id: string;
  user_id: string;
  company_name: string;
  job_title: string;
  location: string | null;
  job_url: string | null;
  salary: string | null;
  status: ApplicationStatus;
  applied_date: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  job_listing_id?: string | null;
  source_name?: string | null;
  canonical_job_url?: string | null;
  normalized_company?: string | null;
  normalized_title?: string | null;
  application_method?: ApplicationMethod | null;
  recipient_email?: string | null;
  email_subject?: string | null;
  cv_version?: string | null;
  follow_up_date?: string | null;
  gmail_account_id?: string | null;
  gmail_account_email?: string | null;
  gmail_message_id?: string | null;
  gmail_thread_id?: string | null;
  email_response_status?: string | null;
  reply_category?: string | null;
  last_reply_at?: string | null;
  last_reply_sender?: string | null;
  needs_review?: boolean;
  status_confirmed_by_user?: boolean;
}

export interface ApplicationStatusHistoryItem {
  id: string;
  application_id: string;
  user_id: string;
  old_status: ApplicationStatus;
  new_status: ApplicationStatus;
  changed_at: string;
}

export interface RecentStatusActivity {
  id: string;
  application_id: string;
  company_name: string;
  job_title: string;
  old_status: ApplicationStatus;
  new_status: ApplicationStatus;
  changed_at: string;
}

export type DateRangeFilter = "all" | "30d" | "90d" | "year";

export interface MonthlyActivityPoint {
  monthKey: string;
  label: string;
  applications: number;
}

export interface ApplicationStats {
  total: number;
  applied: number;
  screening: number;
  interview: number;
  offer: number;
  rejected: number;
}

export interface ApplicationFormValues {
  company_name: string;
  job_title: string;
  location: string;
  job_url: string;
  salary: string;
  status: ApplicationStatus;
  applied_date: string;
  notes: string;
  source_name: string;
  job_listing_id: string;
  application_method: ApplicationMethod;
  recipient_email: string;
  email_subject: string;
  cv_version: string;
  follow_up_date: string;
}

export type ApplicationFieldErrors = Partial<
  Record<keyof ApplicationFormValues, string>
>;

export interface SanitizedApplicationPayload {
  company_name: string;
  job_title: string;
  location: string | null;
  job_url: string | null;
  salary: string | null;
  status: ApplicationStatus;
  applied_date: string;
  notes: string | null;
  job_listing_id: string | null;
  source_name: string | null;
  canonical_job_url: string | null;
  normalized_company: string;
  normalized_title: string;
  application_method: ApplicationMethod;
  recipient_email: string | null;
  email_subject: string | null;
  cv_version: string | null;
  follow_up_date: string | null;
}

export function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
}

export function isApplicationMethod(value: string): value is ApplicationMethod {
  return (APPLICATION_METHODS as readonly string[]).includes(value);
}

export function computeApplicationStats(
  applications: Pick<Application, "status">[],
): ApplicationStats {
  const stats: ApplicationStats = {
    total: applications.length,
    applied: 0,
    screening: 0,
    interview: 0,
    offer: 0,
    rejected: 0,
  };

  for (const app of applications) {
    switch (app.status) {
      case "Applied":
        stats.applied += 1;
        break;
      case "Screening":
        stats.screening += 1;
        break;
      case "Interview":
        stats.interview += 1;
        break;
      case "Offer":
        stats.offer += 1;
        break;
      case "Rejected":
        stats.rejected += 1;
        break;
    }
  }

  return stats;
}

export function filterApplicationsByDateRange(
  applications: Application[],
  range: DateRangeFilter,
): Application[] {
  if (range === "all") return applications;

  const now = new Date();
  let cutoff: Date;

  if (range === "30d") {
    cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 30);
  } else if (range === "90d") {
    cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 90);
  } else {
    cutoff = new Date(now.getFullYear(), 0, 1);
  }

  const cutoffStr = cutoff.toISOString().slice(0, 10);
  return applications.filter((app) => app.applied_date.slice(0, 10) >= cutoffStr);
}

export function computeMonthlyApplicationActivity(
  applications: Pick<Application, "applied_date">[],
): MonthlyActivityPoint[] {
  const counts = new Map<string, number>();

  for (const app of applications) {
    const monthKey = app.applied_date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    counts.set(monthKey, (counts.get(monthKey) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, total]) => {
      const [yearStr, monthStr] = monthKey.split("-");
      const date = new Date(Number(yearStr), Number(monthStr) - 1, 1);
      const label = Number.isNaN(date.getTime())
        ? monthKey
        : date.toLocaleDateString("en-US", {
            month: "short",
            year: "2-digit",
          });
      return {
        monthKey,
        label,
        applications: total,
      };
    });
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateApplicationInput(input: ApplicationFormValues): {
  data?: SanitizedApplicationPayload;
  fieldErrors?: ApplicationFieldErrors;
} {
  const fieldErrors: ApplicationFieldErrors = {};

  const companyName = input.company_name.trim();
  const jobTitle = input.job_title.trim();
  const location = input.location.trim();
  const jobUrl = input.job_url.trim();
  const salary = input.salary.trim();
  const notes = input.notes.trim();
  const appliedDate = input.applied_date.trim() || getTodayDateString();
  const sourceName = (input.source_name ?? "").trim();
  const jobListingId = (input.job_listing_id ?? "").trim();
  const method = input.application_method ?? "website";
  const recipientEmail = (input.recipient_email ?? "").trim();
  const emailSubject = (input.email_subject ?? "").trim();
  const cvVersion = (input.cv_version ?? "").trim();
  const followUpDate = (input.follow_up_date ?? "").trim();

  if (!companyName) {
    fieldErrors.company_name = "Company name is required.";
  } else if (companyName.length > 120) {
    fieldErrors.company_name = "Company name must be 120 characters or fewer.";
  }

  if (!jobTitle) {
    fieldErrors.job_title = "Job title is required.";
  } else if (jobTitle.length > 120) {
    fieldErrors.job_title = "Job title must be 120 characters or fewer.";
  }

  if (location.length > 120) {
    fieldErrors.location = "Location must be 120 characters or fewer.";
  }

  if (salary.length > 80) {
    fieldErrors.salary = "Salary must be 80 characters or fewer.";
  }

  if (jobUrl) {
    try {
      const parsed = new URL(jobUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        fieldErrors.job_url = "Job URL must start with http:// or https://.";
      }
    } catch {
      fieldErrors.job_url =
        "Please enter a valid URL (e.g. https://company.com/jobs/123).";
    }
  }

  if (!isApplicationStatus(input.status)) {
    fieldErrors.status = "Please select a valid application status.";
  }

  if (!isApplicationMethod(method)) {
    fieldErrors.application_method = "Please select a valid application method.";
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(appliedDate)) {
    fieldErrors.applied_date = "Please choose a valid application date.";
  } else {
    const parsedDate = new Date(`${appliedDate}T00:00:00Z`);
    if (Number.isNaN(parsedDate.getTime())) {
      fieldErrors.applied_date = "Please choose a valid application date.";
    }
  }

  if (method === "email" && !recipientEmail) {
    fieldErrors.recipient_email =
      "Recipient email is required for email applications.";
  } else if (recipientEmail && !EMAIL_REGEX.test(recipientEmail)) {
    fieldErrors.recipient_email = "Please enter a valid recipient email.";
  }

  if (emailSubject.length > 200) {
    fieldErrors.email_subject = "Email subject must be 200 characters or fewer.";
  }

  if (cvVersion.length > 100) {
    fieldErrors.cv_version = "CV version must be 100 characters or fewer.";
  }

  if (followUpDate && !/^\d{4}-\d{2}-\d{2}$/.test(followUpDate)) {
    fieldErrors.follow_up_date = "Please choose a valid follow-up date.";
  }

  if (notes.length > 2000) {
    fieldErrors.notes = "Notes must be 2000 characters or fewer.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  return {
    data: {
      company_name: companyName,
      job_title: jobTitle,
      location: location || null,
      job_url: jobUrl || null,
      salary: salary || null,
      status: input.status,
      applied_date: appliedDate,
      notes: notes || null,
      job_listing_id: UUID_REGEX.test(jobListingId) ? jobListingId : null,
      source_name: sourceName || null,
      canonical_job_url: canonicalizeJobUrl(jobUrl),
      normalized_company: normalizeCompanyName(companyName),
      normalized_title: normalizeJobTitle(jobTitle),
      application_method: method,
      recipient_email: recipientEmail || null,
      email_subject: emailSubject || null,
      cv_version: cvVersion || null,
      follow_up_date: followUpDate || null,
    },
  };
}
