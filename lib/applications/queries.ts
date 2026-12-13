import { redirect } from "next/navigation";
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

export interface DashboardDataResult extends ApplicationsQueryResult {
  recentActivity: RecentStatusActivity[];
  activityError: string | null;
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

  const { data, error } = await supabase
    .from("applications")
    .select(
      "id, user_id, company_name, job_title, location, job_url, salary, status, applied_date, notes, created_at, updated_at",
    )
    .eq("user_id", user.id)
    .order("applied_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return {
      user: workspaceUser,
      applications: [],
      stats: computeApplicationStats([]),
      error: error.message,
    };
  }

  const applications = (data ?? []) as Application[];

  return {
    user: workspaceUser,
    applications,
    stats: computeApplicationStats(applications),
    error: null,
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

  const [applicationsResult, historyResult] = await Promise.all([
    supabase
      .from("applications")
      .select(
        "id, user_id, company_name, job_title, location, job_url, salary, status, applied_date, notes, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .order("applied_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("application_status_history")
      .select("id, application_id, user_id, old_status, new_status, changed_at")
      .eq("user_id", user.id)
      .order("changed_at", { ascending: false })
      .limit(8),
  ]);

  const applications = applicationsResult.error
    ? []
    : ((applicationsResult.data ?? []) as Application[]);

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

  return {
    user: workspaceUser,
    applications,
    stats: computeApplicationStats(applications),
    error: applicationsResult.error ? applicationsResult.error.message : null,
    recentActivity,
    activityError: historyResult.error ? historyResult.error.message : null,
  };
}
