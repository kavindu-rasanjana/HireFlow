import "server-only";

import type { createClient } from "@/lib/supabase/server";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;

export interface StoredCv {
  cv_text: string;
  file_name: string | null;
  updated_at: string;
}

/** The user's saved CV, or null (also when migration 007 has not run yet). */
export async function getStoredCv(
  supabase: ServerSupabase,
  userId: string,
): Promise<StoredCv | null> {
  const { data, error } = await supabase
    .from("user_cvs")
    .select("cv_text, file_name, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as StoredCv;
}

export async function saveCv(
  supabase: ServerSupabase,
  userId: string,
  cvText: string,
  fileName: string | null,
): Promise<string | null> {
  const { error } = await supabase.from("user_cvs").upsert(
    {
      user_id: userId,
      cv_text: cvText,
      file_name: fileName,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (!error) return null;
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "CV table eka thama na. Supabase eke migration 007_user_cvs.sql run karanna.";
  }
  return "CV eka save karanna bari una.";
}

export async function deleteCv(
  supabase: ServerSupabase,
  userId: string,
): Promise<void> {
  await supabase.from("user_cvs").delete().eq("user_id", userId);
}
