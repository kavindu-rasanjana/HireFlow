import { redirect } from "next/navigation";
import { getGmailReplyDashboardStats } from "@/lib/gmail/replies";
import type { GmailReplyDashboardStats } from "@/lib/gmail/types";
import { createClient } from "@/lib/supabase/server";
import {
  computeApplicationStats,
  type Application,
  type ApplicationStats,
  type ApplicationStatusHistoryItem,
  type RecentStatusActivity,
} from "./types";

export interface AuthenticatedWorkspaceUser {
  id: string;
  email: string;
  fullName: string | null;
  createdAt: string | null;
}

export interface ApplicationsQueryResult {
  user: AuthenticatedWorkspaceUser;
  applications: Application[];
  stats: ApplicationStats;
  error: string | null;
}

export interface DashboardReminderPreview {
  id: string;
  application_id: string | null;
  reminder_type: "deadline" | "follow_up" | "interview" | "assessment";
  title: string;
  due_at: string;
  company_name?: string;
}

export interface DashboardDataResult extends ApplicationsQueryResult {
  recentActivity: RecentStatusActivity[];
  activityError: string | null;
  upcomingReminders: DashboardReminderPreview[];
  gmailReplyStats: GmailReplyDashboardStats;
}

export const CORE_APPLICATION_COLUMNS =
  "id, user_id, company_name, job_title, location, job_url, salary, status, applied_date, notes, created_at, updated_at";

export const EXTENDED_APPLICATION_COLUMNS =
  `${CORE_APPLICATION_COLUMNS}, job_listing_id, source_name, canonical_job_url, normalized_company, normalized_title, application_method, recipient_email, email_subject, cv_version, follow_up_date`;

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (error.message ?? "").includes("column")
  );
}

function buildWorkspaceUser(user: {
  id: string;
  email?: string | null;
  created_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): AuthenticatedWorkspaceUser {
  const rawFullName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name.trim()
        : "";

  return {
    id: user.id,
    email: user.email ?? "Signed-in User",
    fullName: rawFullName || null,
    createdAt: user.created_at ?? null,
  };
}

async function fetchUserApplications(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<{ applications: Application[]; error: string | null }> {
  const extended = await supabase
    .from("applications")
    .select(EXTENDED_APPLICATION_COLUMNS)
    .eq("user_id", userId)
    .order("applied_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (!extended.error) {
    return {
      applications: (extended.data ?? []) as Application[],
      error: null,
    };
  }

  if (isMissingColumnError(extended.error)) {
    const core = await supabase
      .from("applications")
      .select(CORE_APPLICATION_COLUMNS)
      .eq("user_id", userId)
      .order("applied_date", { ascending: false })
      .order("created_at", { ascending: false });

    return {
      applications: core.error ? [] : ((core.data ?? []) as Application[]),
      error: core.error ? core.error.message : null,
    };
  }

  return {
    applications: [],
    error: extended.error.message,
  };
}

export async function getAuthenticatedWorkspaceUser(): Promise<{
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: AuthenticatedWorkspaceUser;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/auth/login");
  }

  return {
    supabase,
    user: buildWorkspaceUser(user),
  };
}

export async function getWorkspaceApplications(): Promise<ApplicationsQueryResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/auth/login");
  }

  const workspaceUser = buildWorkspaceUser(user);
  const { applications, error } = await fetchUserApplications(supabase, user.id);

  return {
    user: workspaceUser,
    applications,
    stats: computeApplicationStats(applications),
    error,
  };
}

export async function getDashboardData(): Promise<DashboardDataResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/auth/login");
  }

  const workspaceUser = buildWorkspaceUser(user);

  const [applicationsResult, historyResult, remindersResult, gmailReplyStats] =
    await Promise.all([
      fetchUserApplications(supabase, user.id),
      supabase
        .from("application_status_history")
        .select("id, application_id, user_id, old_status, new_status, changed_at")
        .eq("user_id", user.id)
        .order("changed_at", { ascending: false })
        .limit(8),
      supabase
        .from("reminders")
        .select("id, application_id, reminder_type, title, due_at")
        .eq("user_id", user.id)
        .eq("is_completed", false)
        .order("due_at", { ascending: true })
        .limit(6),
      getGmailReplyDashboardStats(supabase, user.id),
    ]);

  const applications = applicationsResult.applications;
  const applicationsById = new Map<string, Application>();
  for (const app of applications) {
    applicationsById.set(app.id, app);
  }

  const historyRows = historyResult.error
    ? []
    : ((historyResult.data ?? []) as ApplicationStatusHistoryItem[]);

  const recentActivity: RecentStatusActivity[] = historyRows.map((row) => {
    const parent = applicationsById.get(row.application_id);
    return {
      id: row.id,
      application_id: row.application_id,
      company_name: parent?.company_name ?? "Application",
      job_title: parent?.job_title ?? "",
      old_status: row.old_status,
      new_status: row.new_status,
      changed_at: row.changed_at,
    };
  });

  const upcomingReminders: DashboardReminderPreview[] = remindersResult.error
    ? []
    : (remindersResult.data ?? []).map((rem) => ({
        id: rem.id as string,
        application_id: (rem.application_id as string | null) ?? null,
        reminder_type: rem.reminder_type as DashboardReminderPreview["reminder_type"],
        title: rem.title as string,
        due_at: rem.due_at as string,
        company_name: rem.application_id
          ? applicationsById.get(rem.application_id as string)?.company_name
          : undefined,
      }));

  return {
    user: workspaceUser,
    applications,
    stats: computeApplicationStats(applications),
    error: applicationsResult.error,
    recentActivity,
    activityError: historyResult.error ? historyResult.error.message : null,
    upcomingReminders,
    gmailReplyStats,
  };
}
