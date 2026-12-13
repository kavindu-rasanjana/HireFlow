"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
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

  const { data, error } = await supabase
    .from("applications")
    .insert({
      ...validated.data,
      user_id: user.id,
    })
    .select(
      "id, user_id, company_name, job_title, location, job_url, salary, status, applied_date, notes, created_at, updated_at",
    )
    .single();

  if (error) {
    return {
      ok: false,
      error: error.message,
    };
  }

  revalidateWorkspacePaths();

  return {
    ok: true,
    message: `Added ${validated.data.job_title} at ${validated.data.company_name}.`,
    data: data as Application,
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

  const { data, error } = await supabase
    .from("applications")
    .update({
      ...validated.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, user_id, company_name, job_title, location, job_url, salary, status, applied_date, notes, created_at, updated_at",
    )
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
      error: "Application not found or you do not have permission to edit it.",
    };
  }

  revalidateWorkspacePaths();

  return {
    ok: true,
    message: `Updated ${validated.data.job_title} at ${validated.data.company_name}.`,
    data: data as Application,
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

  const { data, error } = await supabase
    .from("applications")
    .update({
      status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, user_id, company_name, job_title, location, job_url, salary, status, applied_date, notes, created_at, updated_at",
    )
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
      error: "Application not found or you do not have permission to update it.",
    };
  }

  revalidateWorkspacePaths();

  return {
    ok: true,
    message: `Status updated to ${status}.`,
    data: data as Application,
  };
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
