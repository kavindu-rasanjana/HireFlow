"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  REMINDER_TYPES,
  type NotificationPreferences,
  type Reminder,
  type ReminderType,
} from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingTableError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    (error.message ?? "").includes("Could not find the table")
  );
}

export async function getRemindersWorkspace() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/auth/login");
  }

  const rawFullName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : typeof user.user_metadata?.name === "string"
        ? user.user_metadata.name.trim()
        : "";

  const [remindersRes, prefsRes, appsRes, savedRes] = await Promise.all([
    supabase
      .from("reminders")
      .select(
        "id, user_id, application_id, saved_job_id, reminder_type, title, due_at, is_completed, completed_at, notes, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .order("is_completed", { ascending: true })
      .order("due_at", { ascending: true }),
    supabase
      .from("user_notification_preferences")
      .select(
        "in_app_enabled, email_digest_enabled, deadline_lead_hours, follow_up_default_days",
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("applications")
      .select("id, company_name, job_title")
      .eq("user_id", user.id)
      .order("applied_date", { ascending: false }),
    supabase
      .from("saved_jobs")
      .select("id, company_name, job_title")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  const migrationRequired =
    isMissingTableError(remindersRes.error) ||
    isMissingTableError(prefsRes.error);

  return {
    user: {
      id: user.id,
      email: user.email ?? "Signed-in User",
      fullName: rawFullName || null,
    },
    reminders: remindersRes.error ? ([] as Reminder[]) : ((remindersRes.data ?? []) as Reminder[]),
    preferences: prefsRes.error || !prefsRes.data
      ? DEFAULT_NOTIFICATION_PREFERENCES
      : (prefsRes.data as NotificationPreferences),
    applications: (appsRes.data ?? []) as {
      id: string;
      company_name: string;
      job_title: string;
    }[],
    savedJobs: savedRes.error
      ? []
      : ((savedRes.data ?? []) as {
          id: string;
          company_name: string;
          job_title: string;
        }[]),
    error: migrationRequired
      ? "Run supabase/migrations/002_hireflow_v2_platform.sql in Supabase SQL Editor to enable Reminders."
      : remindersRes.error?.message ?? null,
    migrationRequired,
  };
}

export async function createReminderAction(input: {
  reminder_type: ReminderType;
  title: string;
  due_at: string;
  application_id?: string | null;
  saved_job_id?: string | null;
  notes?: string | null;
}): Promise<{ ok: boolean; data?: Reminder; message?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to create reminders." };
  }

  const title = input.title.trim();
  if (!title || title.length > 160) {
    return {
      ok: false,
      error: "Reminder title is required (max 160 characters).",
    };
  }

  if (!(REMINDER_TYPES as readonly string[]).includes(input.reminder_type)) {
    return { ok: false, error: "Invalid reminder type." };
  }

  const dueDate = new Date(input.due_at);
  if (Number.isNaN(dueDate.getTime())) {
    return { ok: false, error: "Please select a valid reminder date and time." };
  }

  const applicationId =
    input.application_id && UUID_REGEX.test(input.application_id)
      ? input.application_id
      : null;
  const savedJobId =
    input.saved_job_id && UUID_REGEX.test(input.saved_job_id)
      ? input.saved_job_id
      : null;

  const { data, error } = await supabase
    .from("reminders")
    .insert({
      user_id: user.id,
      application_id: applicationId,
      saved_job_id: savedJobId,
      reminder_type: input.reminder_type,
      title,
      due_at: dueDate.toISOString(),
      notes: input.notes?.trim() || null,
    })
    .select(
      "id, user_id, application_id, saved_job_id, reminder_type, title, due_at, is_completed, completed_at, notes, created_at, updated_at",
    )
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        ok: false,
        error:
          "Reminders table not found. Run supabase/migrations/002_hireflow_v2_platform.sql in Supabase SQL Editor first.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/reminders");
  revalidatePath("/dashboard");
  revalidatePath("/saved-jobs");

  return {
    ok: true,
    message: `Reminder scheduled: ${title}`,
    data: data as Reminder,
  };
}

export async function updateReminderAction(
  id: string,
  input: {
    reminder_type: ReminderType;
    title: string;
    due_at: string;
    application_id?: string | null;
    saved_job_id?: string | null;
    notes?: string | null;
  },
): Promise<{ ok: boolean; data?: Reminder; message?: string; error?: string }> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid reminder ID." };
  }

  const title = input.title.trim();
  if (!title || title.length > 160) {
    return {
      ok: false,
      error: "Reminder title is required (max 160 characters).",
    };
  }

  if (!(REMINDER_TYPES as readonly string[]).includes(input.reminder_type)) {
    return { ok: false, error: "Invalid reminder type." };
  }

  const dueDate = new Date(input.due_at);
  if (Number.isNaN(dueDate.getTime())) {
    return { ok: false, error: "Please select a valid reminder date and time." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to update reminders." };
  }

  const applicationId =
    input.application_id && UUID_REGEX.test(input.application_id)
      ? input.application_id
      : null;
  const savedJobId =
    input.saved_job_id && UUID_REGEX.test(input.saved_job_id)
      ? input.saved_job_id
      : null;

  const { data, error } = await supabase
    .from("reminders")
    .update({
      reminder_type: input.reminder_type,
      title,
      due_at: dueDate.toISOString(),
      application_id: applicationId,
      saved_job_id: savedJobId,
      notes: input.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, user_id, application_id, saved_job_id, reminder_type, title, due_at, is_completed, completed_at, notes, created_at, updated_at",
    )
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data) {
    return {
      ok: false,
      error: "Reminder not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/reminders");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `Reminder updated: ${title}`,
    data: data as Reminder,
  };
}

export async function toggleReminderCompleteAction(
  id: string,
  isCompleted: boolean,
): Promise<{ ok: boolean; data?: Reminder; error?: string }> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid reminder ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("reminders")
    .update({
      is_completed: isCompleted,
      completed_at: isCompleted ? now : null,
      updated_at: now,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, user_id, application_id, saved_job_id, reminder_type, title, due_at, is_completed, completed_at, notes, created_at, updated_at",
    )
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? "Reminder not found.",
    };
  }

  revalidatePath("/reminders");
  revalidatePath("/dashboard");

  return { ok: true, data: data as Reminder };
}

export async function deleteReminderAction(id: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid reminder ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const { error } = await supabase
    .from("reminders")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/reminders");
  revalidatePath("/dashboard");

  return { ok: true };
}

export async function upsertNotificationPreferencesAction(
  input: NotificationPreferences,
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const leadHours = Math.min(336, Math.max(1, Math.round(input.deadline_lead_hours)));
  const followUpDays = Math.min(60, Math.max(1, Math.round(input.follow_up_default_days)));

  const { error } = await supabase
    .from("user_notification_preferences")
    .upsert(
      {
        user_id: user.id,
        in_app_enabled: Boolean(input.in_app_enabled),
        email_digest_enabled: Boolean(input.email_digest_enabled),
        deadline_lead_hours: leadHours,
        follow_up_default_days: followUpDays,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

  if (error) {
    if (isMissingTableError(error)) {
      return {
        ok: false,
        error:
          "Notification preferences table not found. Run supabase/migrations/002_hireflow_v2_platform.sql in Supabase SQL Editor first.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/reminders");
  revalidatePath("/settings");

  return {
    ok: true,
    message: "Notification preferences saved.",
  };
}
