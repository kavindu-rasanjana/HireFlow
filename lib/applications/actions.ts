"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  findDuplicateCandidates,
  type DedupeCandidateInput,
  type DuplicateMatch,
  type ExistingApplicationDedupeRow,
  type ExistingSavedJobDedupeRow,
} from "./dedupe";
import {
  CORE_APPLICATION_COLUMNS,
  EXTENDED_APPLICATION_COLUMNS,
} from "./queries";
import {
  isApplicationStatus,
  validateApplicationInput,
  type Application,
  type ApplicationFieldErrors,
  type ApplicationFormValues,
  type ApplicationStatus,
  type ApplicationStatusHistoryItem,
} from "./types";

export interface ActionResult<T = Application> {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: ApplicationFieldErrors;
  data?: T;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateWorkspacePaths() {
  revalidatePath("/dashboard");
  revalidatePath("/applications");
  revalidatePath("/kanban");
  revalidatePath("/analytics");
  revalidatePath("/reminders");
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (error.message ?? "").includes("column")
  );
}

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

async function syncFollowUpReminder(params: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  applicationId: string;
  companyName: string;
  jobTitle: string;
  emailSubject: string | null;
  previousFollowUpDate: string | null;
  nextFollowUpDate: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const {
    supabase,
    userId,
    applicationId,
    companyName,
    jobTitle,
    emailSubject,
    previousFollowUpDate,
    nextFollowUpDate,
  } = params;

  const prevDate = previousFollowUpDate?.slice(0, 10) ?? null;
  const nextDate = nextFollowUpDate?.slice(0, 10) ?? null;

  if (!prevDate && !nextDate) {
    return { ok: true };
  }

  const existingRes = await supabase
    .from("reminders")
    .select("id, title, due_at")
    .eq("user_id", userId)
    .eq("application_id", applicationId)
    .eq("reminder_type", "follow_up")
    .eq("is_completed", false)
    .order("created_at", { ascending: true });

  if (existingRes.error) {
    if (isMissingTableError(existingRes.error)) {
      return { ok: true };
    }
    return { ok: false, error: existingRes.error.message };
  }

  const rows = (existingRes.data ?? []) as Array<{
    id: string;
    title: string;
    due_at: string;
  }>;

  const autoMatch =
    rows.find((row) => row.title.startsWith("Follow up with ")) ??
    (prevDate
      ? rows.find((row) => row.due_at.slice(0, 10) === prevDate)
      : undefined);

  if (nextDate) {
    const dueAt = `${nextDate}T09:00:00Z`;
    const title = `Follow up with ${companyName} (${jobTitle})`;
    const notes = emailSubject ? `Subject: ${emailSubject}` : null;

    if (autoMatch) {
      const { error: updateErr } = await supabase
        .from("reminders")
        .update({
          title,
          due_at: dueAt,
          notes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", autoMatch.id)
        .eq("user_id", userId);

      if (updateErr) {
        return { ok: false, error: updateErr.message };
      }
      return { ok: true };
    }

    // Do not recreate a reminder if follow_up_date did not change (e.g. user already completed or deleted it)
    if (prevDate === nextDate) {
      return { ok: true };
    }

    const { error: insertErr } = await supabase.from("reminders").insert({
      user_id: userId,
      application_id: applicationId,
      reminder_type: "follow_up",
      title,
      due_at: dueAt,
      notes,
    });

    if (insertErr) {
      return { ok: false, error: insertErr.message };
    }
    return { ok: true };
  }

  // nextDate was cleared: delete only the previously auto-synced follow-up reminder
  if (prevDate && autoMatch) {
    const { error: deleteErr } = await supabase
      .from("reminders")
      .delete()
      .eq("id", autoMatch.id)
      .eq("user_id", userId);

    if (deleteErr) {
      return { ok: false, error: deleteErr.message };
    }
  }

  return { ok: true };
}

export async function getApplicationByIdAction(
  id: string,
): Promise<ActionResult<Application>> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid application ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in." };
  }

  const extended = await supabase
    .from("applications")
    .select(EXTENDED_APPLICATION_COLUMNS)
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!extended.error) {
    if (!extended.data) {
      return { ok: false, error: "Application not found." };
    }
    return { ok: true, data: extended.data as Application };
  }

  if (isMissingColumnError(extended.error)) {
    const core = await supabase
      .from("applications")
      .select(CORE_APPLICATION_COLUMNS)
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (core.error || !core.data) {
      return {
        ok: false,
        error: core.error?.message ?? "Application not found.",
      };
    }
    return { ok: true, data: core.data as Application };
  }

  return { ok: false, error: extended.error.message };
}

export async function checkDuplicateApplicationAction(
  input: DedupeCandidateInput,
  excludeApplicationId?: string,
): Promise<ActionResult<DuplicateMatch[]>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "You must be signed in to check duplicate applications.",
    };
  }

  const [appsRes, savedRes] = await Promise.all([
    supabase
      .from("applications")
      .select("id, company_name, job_title, job_url, location, status, applied_date")
      .eq("user_id", user.id),
    supabase
      .from("saved_jobs")
      .select(
        "id, company_name, job_title, source_url, canonical_url, location, source_name",
      )
      .eq("user_id", user.id),
  ]);

  if (appsRes.error) {
    return { ok: false, error: appsRes.error.message };
  }

  const existingApps = (appsRes.data ?? []) as ExistingApplicationDedupeRow[];
  const existingSaved = savedRes.error
    ? []
    : ((savedRes.data ?? []) as ExistingSavedJobDedupeRow[]);

  const matches = findDuplicateCandidates(
    input,
    existingApps,
    existingSaved,
    excludeApplicationId,
  );

  return {
    ok: true,
    data: matches,
  };
}

export async function createApplicationAction(
  input: ApplicationFormValues,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "You must be signed in to add an application.",
    };
  }

  const validated = validateApplicationInput(input);
  if (validated.fieldErrors || !validated.data) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: validated.fieldErrors,
    };
  }

  const payload = validated.data;
  const extendedInsert = await supabase
    .from("applications")
    .insert({
      ...payload,
      user_id: user.id,
    })
    .select(EXTENDED_APPLICATION_COLUMNS)
    .single();

  let savedApp: Application | null = null;

  if (!extendedInsert.error && extendedInsert.data) {
    savedApp = extendedInsert.data as Application;
  } else if (isMissingColumnError(extendedInsert.error)) {
    const usesExtendedMetadata =
      payload.application_method === "email" ||
      Boolean(payload.recipient_email || payload.email_subject || payload.cv_version);

    if (usesExtendedMetadata) {
      return {
        ok: false,
        error:
          "Email application fields require running the HireFlow v2 SQL migration (supabase/migrations/002_hireflow_v2_platform.sql) in Supabase first.",
      };
    }

    const coreInsert = await supabase
      .from("applications")
      .insert({
        company_name: payload.company_name,
        job_title: payload.job_title,
        location: payload.location,
        job_url: payload.job_url,
        salary: payload.salary,
        status: payload.status,
        applied_date: payload.applied_date,
        notes: payload.notes,
        user_id: user.id,
      })
      .select(CORE_APPLICATION_COLUMNS)
      .single();

    if (coreInsert.error || !coreInsert.data) {
      return {
        ok: false,
        error: coreInsert.error?.message ?? "Failed to create application.",
      };
    }
    savedApp = coreInsert.data as Application;
  } else {
    return {
      ok: false,
      error: extendedInsert.error?.message ?? "Failed to create application.",
    };
  }

  if (payload.follow_up_date && savedApp) {
    const syncRes = await syncFollowUpReminder({
      supabase,
      userId: user.id,
      applicationId: savedApp.id,
      companyName: payload.company_name,
      jobTitle: payload.job_title,
      emailSubject: payload.email_subject,
      previousFollowUpDate: null,
      nextFollowUpDate: payload.follow_up_date,
    });
    if (!syncRes.ok) {
      return {
        ok: false,
        error: `Application saved, but follow-up reminder failed: ${syncRes.error}`,
      };
    }
  }

  revalidateWorkspacePaths();

  return {
    ok: true,
    message: `Added ${payload.job_title} at ${payload.company_name}.`,
    data: savedApp,
  };
}

export async function updateApplicationAction(
  id: string,
  input: ApplicationFormValues,
): Promise<ActionResult> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid application ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "You must be signed in to update an application.",
    };
  }

  const validated = validateApplicationInput(input);
  if (validated.fieldErrors || !validated.data) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: validated.fieldErrors,
    };
  }

  const payload = validated.data;
  const updatedAt = new Date().toISOString();

  // Read previous follow_up_date so we can synchronize follow-up reminders accurately
  const prevMetaRes = await supabase
    .from("applications")
    .select("follow_up_date")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  const previousFollowUpDate =
    !prevMetaRes.error && prevMetaRes.data
      ? ((prevMetaRes.data.follow_up_date as string | null) ?? null)
      : null;

  const extendedUpdate = await supabase
    .from("applications")
    .update({
      ...payload,
      updated_at: updatedAt,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(EXTENDED_APPLICATION_COLUMNS)
    .maybeSingle();

  let updatedApp: Application | null = null;

  if (!extendedUpdate.error) {
    if (!extendedUpdate.data) {
      return {
        ok: false,
        error: "Application not found or you do not have permission to edit it.",
      };
    }
    updatedApp = extendedUpdate.data as Application;
  } else if (isMissingColumnError(extendedUpdate.error)) {
    const coreUpdate = await supabase
      .from("applications")
      .update({
        company_name: payload.company_name,
        job_title: payload.job_title,
        location: payload.location,
        job_url: payload.job_url,
        salary: payload.salary,
        status: payload.status,
        applied_date: payload.applied_date,
        notes: payload.notes,
        updated_at: updatedAt,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select(CORE_APPLICATION_COLUMNS)
      .maybeSingle();

    if (coreUpdate.error) {
      return { ok: false, error: coreUpdate.error.message };
    }
    if (!coreUpdate.data) {
      return {
        ok: false,
        error: "Application not found or you do not have permission to edit it.",
      };
    }
    updatedApp = coreUpdate.data as Application;
  } else {
    return { ok: false, error: extendedUpdate.error.message };
  }

  if (updatedApp) {
    const syncRes = await syncFollowUpReminder({
      supabase,
      userId: user.id,
      applicationId: updatedApp.id,
      companyName: payload.company_name,
      jobTitle: payload.job_title,
      emailSubject: payload.email_subject,
      previousFollowUpDate,
      nextFollowUpDate: payload.follow_up_date,
    });
    if (!syncRes.ok) {
      return {
        ok: false,
        error: `Application updated, but follow-up reminder sync failed: ${syncRes.error}`,
      };
    }
  }

  revalidateWorkspacePaths();

  return {
    ok: true,
    message: `Updated ${payload.job_title} at ${payload.company_name}.`,
    data: updatedApp,
  };
}

export async function updateApplicationStatusAction(
  id: string,
  status: ApplicationStatus,
): Promise<ActionResult> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid application ID." };
  }

  if (!isApplicationStatus(status)) {
    return { ok: false, error: "Invalid status value." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "You must be signed in to update an application.",
    };
  }

  const extended = await supabase
    .from("applications")
    .update({
      status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(EXTENDED_APPLICATION_COLUMNS)
    .maybeSingle();

  if (!extended.error) {
    if (!extended.data) {
      return {
        ok: false,
        error: "Application not found or you do not have permission to update it.",
      };
    }
    revalidateWorkspacePaths();
    return {
      ok: true,
      message: `Status updated to ${status}.`,
      data: extended.data as Application,
    };
  }

  if (isMissingColumnError(extended.error)) {
    const core = await supabase
      .from("applications")
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select(CORE_APPLICATION_COLUMNS)
      .maybeSingle();

    if (core.error) {
      return { ok: false, error: core.error.message };
    }
    if (!core.data) {
      return {
        ok: false,
        error: "Application not found or you do not have permission to update it.",
      };
    }
    revalidateWorkspacePaths();
    return {
      ok: true,
      message: `Status updated to ${status}.`,
      data: core.data as Application,
    };
  }

  return { ok: false, error: extended.error.message };
}

export async function deleteApplicationAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid application ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "You must be signed in to delete an application.",
    };
  }

  const { data, error } = await supabase
    .from("applications")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: error.message,
    };
  }

  if (!data) {
    return {
      ok: false,
      error:
        "Application not found or you do not have permission to delete it.",
    };
  }

  revalidateWorkspacePaths();

  return {
    ok: true,
    message: "Application deleted.",
    data: { id: data.id as string },
  };
}

export async function getApplicationStatusHistoryAction(
  applicationId: string,
): Promise<ActionResult<ApplicationStatusHistoryItem[]>> {
  if (!UUID_REGEX.test(applicationId)) {
    return { ok: false, error: "Invalid application ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      error: "You must be signed in to view application status history.",
    };
  }

  const { data, error } = await supabase
    .from("application_status_history")
    .select("id, application_id, user_id, old_status, new_status, changed_at")
    .eq("application_id", applicationId)
    .eq("user_id", user.id)
    .order("changed_at", { ascending: true });

  if (error) {
    return {
      ok: false,
      error: error.message,
    };
  }

  return {
    ok: true,
    data: (data ?? []) as ApplicationStatusHistoryItem[],
  };
}
