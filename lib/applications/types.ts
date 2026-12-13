export const APPLICATION_STATUSES = [
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Rejected",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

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
}

export function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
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

  if (!/^\d{4}-\d{2}-\d{2}$/.test(appliedDate)) {
    fieldErrors.applied_date = "Please choose a valid application date.";
  } else {
    const parsedDate = new Date(`${appliedDate}T00:00:00Z`);
    if (Number.isNaN(parsedDate.getTime())) {
      fieldErrors.applied_date = "Please choose a valid application date.";
    }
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
    },
  };
}
