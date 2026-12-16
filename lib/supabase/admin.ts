import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "Supabase admin client must only be created in server-side code.",
    );
  }
}

export class SupabaseAdminConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseAdminConfigError";
  }
}

export function hasServiceRoleKey(): boolean {
  assertServerContext();
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

/**
 * Strictly server-only Supabase client authenticated with SUPABASE_SERVICE_ROLE_KEY.
 * Callers MUST verify the user first via `@/lib/supabase/server`'s `supabase.auth.getUser()`
 * and scope every query and mutation explicitly with `.eq("user_id", user.id)`.
 */
export function createAdminClient() {
  assertServerContext();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl) {
    throw new SupabaseAdminConfigError(
      "Missing NEXT_PUBLIC_SUPABASE_URL environment variable.",
    );
  }

  if (!serviceRoleKey) {
    throw new SupabaseAdminConfigError(
      "Missing SUPABASE_SERVICE_ROLE_KEY server environment variable. Add your server-only Supabase service_role key to .env.local to manage encrypted Gmail tokens.",
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
