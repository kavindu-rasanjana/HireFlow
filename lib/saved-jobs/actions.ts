"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  canonicalizeJobUrl,
  normalizeCompanyName,
  normalizeJobTitle,
} from "@/lib/applications/dedupe";
import { createClient } from "@/lib/supabase/server";

export interface SavedJob {
  id: string;
  user_id: string;
  job_listing_id: string | null;
  source_name: string;
  source_url: string | null;
  canonical_url: string | null;
  company_name: string;
  normalized_company: string;
  job_title: string;
  normalized_title: string;
  location: string | null;
  salary_text: string | null;
  closing_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface SaveJobInput {
  job_listing_id?: string | null;
  source_name: string;
  source_url?: string | null;
  company_name: string;
  job_title: string;
  location?: string | null;
  salary_text?: string | null;
  closing_at?: string | null;
  notes?: string | null;
}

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

export async function getSavedJobsForUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<{
  savedJobs: SavedJob[];
  error: string | null;
  migrationRequired: boolean;
}> {
  const { data, error } = await supabase
    .from("saved_jobs")
    .select(
      "id, user_id, job_listing_id, source_name, source_url, canonical_url, company_name, normalized_company, job_title, normalized_title, location, salary_text, closing_at, notes, created_at",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    return {
      savedJobs: [],
      error: isMissingTableError(error)
        ? "Run supabase/migrations/002_hireflow_v2_platform.sql in Supabase SQL Editor to enable Saved Jobs."
        : error.message,
      migrationRequired: isMissingTableError(error),
    };
  }

  return {
    savedJobs: (data ?? []) as SavedJob[],
    error: null,
    migrationRequired: false,
  };
}

export async function getSavedJobsWorkspace() {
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

  const result = await getSavedJobsForUser(supabase, user.id);

  return {
    user: {
      id: user.id,
      email: user.email ?? "Signed-in User",
      fullName: rawFullName || null,
    },
    savedJobs: result.savedJobs,
    error: result.error,
    migrationRequired: result.migrationRequired,
  };
}

export async function saveJobAction(input: SaveJobInput): Promise<{
  ok: boolean;
  data?: SavedJob;
  message?: string;
  error?: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to save jobs." };
  }

  const companyName = input.company_name.trim();
  const jobTitle = input.job_title.trim();
  const sourceName = input.source_name.trim() || "External Source";
  const sourceUrl = (input.source_url ?? "").trim() || null;

  if (!companyName || !jobTitle) {
    return {
      ok: false,
      error: "Company name and job title are required to save a job.",
    };
  }

  if (sourceUrl) {
    try {
      const parsed = new URL(sourceUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { ok: false, error: "Job URL must start with http:// or https://." };
      }
    } catch {
      return { ok: false, error: "Invalid job URL." };
    }
  }

  const canonicalUrl = canonicalizeJobUrl(sourceUrl);
  const normalizedCompany = normalizeCompanyName(companyName);
  const normalizedTitle = normalizeJobTitle(jobTitle);
  const jobListingId =
    input.job_listing_id && UUID_REGEX.test(input.job_listing_id)
      ? input.job_listing_id
      : null;

  // Prevent saving exact duplicate for the same user
  const existing = await supabase
    .from("saved_jobs")
    .select("id, canonical_url, normalized_company, normalized_title")
    .eq("user_id", user.id);

  if (existing.error && isMissingTableError(existing.error)) {
    return {
      ok: false,
      error:
        "Saved Jobs table not found. Run supabase/migrations/002_hireflow_v2_platform.sql in Supabase SQL Editor first.",
    };
  }

  const duplicate = (existing.data ?? []).find((row) => {
    if (canonicalUrl && row.canonical_url === canonicalUrl) return true;
    return (
      row.normalized_company === normalizedCompany &&
      row.normalized_title === normalizedTitle
    );
  });

  if (duplicate) {
    return {
      ok: false,
      error: "This job is already in your Saved Jobs list.",
    };
  }

  const { data, error } = await supabase
    .from("saved_jobs")
    .insert({
      user_id: user.id,
      job_listing_id: jobListingId,
      source_name: sourceName,
      source_url: sourceUrl,
      canonical_url: canonicalUrl,
      company_name: companyName,
      normalized_company: normalizedCompany,
      job_title: jobTitle,
      normalized_title: normalizedTitle,
      location: input.location?.trim() || null,
      salary_text: input.salary_text?.trim() || null,
      closing_at: input.closing_at?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .select(
      "id, user_id, job_listing_id, source_name, source_url, canonical_url, company_name, normalized_company, job_title, normalized_title, location, salary_text, closing_at, notes, created_at",
    )
    .single();

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/saved-jobs");
  revalidatePath("/jobs");
  revalidatePath("/dashboard");

  return {
    ok: true,
    message: `Saved ${jobTitle} at ${companyName}.`,
    data: data as SavedJob,
  };
}

export async function updateSavedJobNotesAction(
  id: string,
  notes: string,
): Promise<{
  ok: boolean;
  data?: SavedJob;
  message?: string;
  error?: string;
}> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid saved job ID." };
  }

  const trimmedNotes = notes.trim();
  if (trimmedNotes.length > 2000) {
    return {
      ok: false,
      error: "Notes must be 2000 characters or fewer.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "You must be signed in to edit saved jobs." };
  }

  const { data, error } = await supabase
    .from("saved_jobs")
    .update({
      notes: trimmedNotes || null,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, user_id, job_listing_id, source_name, source_url, canonical_url, company_name, normalized_company, job_title, normalized_title, location, salary_text, closing_at, notes, created_at",
    )
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data) {
    return {
      ok: false,
      error: "Saved job not found or you do not have permission to edit it.",
    };
  }

  revalidatePath("/saved-jobs");

  return {
    ok: true,
    message: "Saved job notes updated.",
    data: data as SavedJob,
  };
}

export async function removeSavedJobAction(id: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!UUID_REGEX.test(id)) {
    return { ok: false, error: "Invalid saved job ID." };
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
    .from("saved_jobs")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/saved-jobs");
  revalidatePath("/jobs");

  return { ok: true };
}
