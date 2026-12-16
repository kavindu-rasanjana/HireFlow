import "server-only";

import { createAdminClient, SupabaseAdminConfigError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret } from "./crypto";
import {
  fetchGmailUserProfile,
  getGmailConfigStatus,
  GoogleOAuthError,
  refreshGoogleAccessToken,
  revokeGoogleToken,
} from "./oauth";
import {
  getSlotDefaultEmail,
  type GmailAccountsLoadResult,
  type GmailAccountSlot,
  type GmailAccountSummary,
  type GmailConnectionStatus,
  type GmailReplySyncStats,
  type GmailSyncStats,
} from "./types";

interface GmailAccountRow {
  id: string;
  user_id: string;
  account_slot: GmailAccountSlot;
  gmail_address: string;
  connection_status: GmailConnectionStatus;
  granted_scope: string;
  token_expires_at: string | null;
  has_refresh_token: boolean;
  gmail_history_id: string | null;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  last_sync_stats: GmailSyncStats | null;
  last_replies_checked_at?: string | null;
  last_reply_sync_status?: string | null;
  last_reply_sync_error?: string | null;
  last_reply_sync_stats?: GmailReplySyncStats | null;
  connected_at: string | null;
  disconnected_at: string | null;
  updated_at: string;
}

interface GmailAccountTokenRow {
  gmail_account_id: string;
  user_id: string;
  encrypted_access_token: string;
  encrypted_refresh_token: string;
  token_expires_at: string;
}

const GMAIL_SUMMARY_SELECT =
  "id, user_id, account_slot, gmail_address, connection_status, granted_scope, token_expires_at, has_refresh_token, gmail_history_id, last_synced_at, last_sync_status, last_sync_error, last_sync_stats, connected_at, disconnected_at, updated_at";

const GMAIL_SUMMARY_SELECT_005 =
  `${GMAIL_SUMMARY_SELECT}, last_replies_checked_at, last_reply_sync_status, last_reply_sync_error, last_reply_sync_stats`;

function isMissingColumnError(error: {
  code?: string;
  message?: string;
}): boolean {
  const msg = error.message?.toLowerCase() ?? "";
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes("column")
  );
}

function isMissingGmailTableError(error: {
  code?: string;
  message?: string;
}): boolean {
  const msg = error.message?.toLowerCase() ?? "";
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (msg.includes("gmail_account") && msg.includes("does not exist")) ||
    msg.includes("schema cache")
  );
}

function getVerifiedAdminClient() {
  try {
    return createAdminClient();
  } catch (err) {
    if (err instanceof SupabaseAdminConfigError) {
      throw new GoogleOAuthError(err.message, {
        code: "missing_service_role_key",
      });
    }
    throw new GoogleOAuthError("Unable to initialize server storage client.");
  }
}

async function assertVerifiedServerUser(): Promise<{
  id: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new GoogleOAuthError("Authentication required.", {
      code: "unauthenticated",
    });
  }

  return { id: user.id, supabase };
}

function toPublicSummary(row: GmailAccountRow): GmailAccountSummary {
  return {
    id: row.id,
    account_slot: row.account_slot,
    gmail_address: row.gmail_address,
    connection_status: row.connection_status,
    granted_scope: row.granted_scope,
    token_expires_at: row.token_expires_at,
    has_refresh_token: Boolean(row.has_refresh_token),
    last_synced_at: row.last_synced_at,
    last_sync_status: row.last_sync_status,
    last_sync_error: row.last_sync_error,
    last_sync_stats: row.last_sync_stats ?? null,
    last_replies_checked_at: row.last_replies_checked_at ?? null,
    last_reply_sync_status: row.last_reply_sync_status ?? null,
    last_reply_sync_error: row.last_reply_sync_error ?? null,
    last_reply_sync_stats: row.last_reply_sync_stats ?? null,
    connected_at: row.connected_at,
    disconnected_at: row.disconnected_at,
    updated_at: row.updated_at,
  };
}

export async function getGmailAccountsForUser(
  requestOrigin?: string,
): Promise<GmailAccountsLoadResult> {
  const configStatus = getGmailConfigStatus(requestOrigin);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      accounts: [],
      migrationReady: true,
      errorMessage: "Authentication required.",
      configStatus,
    };
  }

  const extended = await supabase
    .from("gmail_accounts")
    .select(GMAIL_SUMMARY_SELECT_005)
    .eq("user_id", user.id)
    .order("account_slot", { ascending: true });

  if (!extended.error) {
    const rows = (extended.data ?? []) as GmailAccountRow[];
    return {
      accounts: rows.map(toPublicSummary),
      migrationReady: true,
      errorMessage: null,
      configStatus,
    };
  }

  if (isMissingColumnError(extended.error)) {
    const fallback = await supabase
      .from("gmail_accounts")
      .select(GMAIL_SUMMARY_SELECT)
      .eq("user_id", user.id)
      .order("account_slot", { ascending: true });

    if (!fallback.error) {
      const rows = (fallback.data ?? []) as GmailAccountRow[];
      return {
        accounts: rows.map(toPublicSummary),
        migrationReady: true,
        errorMessage: null,
        configStatus,
      };
    }

    if (isMissingGmailTableError(fallback.error)) {
      return {
        accounts: [],
        migrationReady: false,
        errorMessage: null,
        configStatus,
      };
    }
  }

  if (isMissingGmailTableError(extended.error)) {
    return {
      accounts: [],
      migrationReady: false,
      errorMessage: null,
      configStatus,
    };
  }

  return {
    accounts: [],
    migrationReady: true,
    errorMessage: "Unable to load connected Gmail accounts.",
    configStatus,
  };
}

export async function checkGmailTablesReady(): Promise<{
  ready: boolean;
  message?: string;
}> {
  const { id: verifiedUserId, supabase } = await assertVerifiedServerUser();
  const admin = getVerifiedAdminClient();

  const [accountsCheck, tokensCheck] = await Promise.all([
    supabase
      .from("gmail_accounts")
      .select("id")
      .eq("user_id", verifiedUserId)
      .limit(1),
    admin
      .from("gmail_account_tokens")
      .select("gmail_account_id")
      .eq("user_id", verifiedUserId)
      .limit(1),
  ]);

  const checkError = accountsCheck.error ?? tokensCheck.error;
  if (checkError) {
    return {
      ready: false,
      message: isMissingGmailTableError(checkError)
        ? "Run supabase/migrations/003_gmail_integration.sql in Supabase SQL Editor before connecting Gmail accounts."
        : "Unable to verify Gmail storage tables.",
    };
  }

  return { ready: true };
}

export async function saveConnectedGmailAccount(input: {
  expectedUserId: string;
  slot: GmailAccountSlot;
  gmailAddress: string;
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
  scope: string;
  historyId: string | null;
}): Promise<GmailAccountSummary> {
  const { id: verifiedUserId } = await assertVerifiedServerUser();
  if (verifiedUserId !== input.expectedUserId) {
    throw new GoogleOAuthError("Authenticated user verification mismatch.", {
      code: "user_mismatch",
    });
  }

  const normalizedEmail = input.gmailAddress.trim().toLowerCase();
  const expectedSlotEmail = getSlotDefaultEmail(input.slot).toLowerCase();

  // Strictly enforce each Gmail slot maps only to its designated Gmail address.
  if (normalizedEmail !== expectedSlotEmail) {
    throw new GoogleOAuthError(
      `This slot requires ${expectedSlotEmail}, but Google authenticated ${normalizedEmail}. Please sign in with ${expectedSlotEmail}.`,
      { code: "wrong_account_slot" },
    );
  }

  const admin = getVerifiedAdminClient();

  const { data: existingRows, error: lookupError } = await admin
    .from("gmail_accounts")
    .select("id, account_slot, gmail_address, gmail_history_id")
    .eq("user_id", verifiedUserId);

  if (lookupError) {
    if (isMissingGmailTableError(lookupError)) {
      throw new GoogleOAuthError(
        "Database migration 003_gmail_integration.sql has not been applied yet.",
        { code: "migration_required" },
      );
    }
    throw new GoogleOAuthError("Failed to inspect existing Gmail connections.");
  }

  const conflictingOtherSlot = (existingRows ?? []).find(
    (row) =>
      row.account_slot !== input.slot &&
      row.gmail_address.toLowerCase() === normalizedEmail,
  );

  if (conflictingOtherSlot) {
    throw new GoogleOAuthError(
      `${normalizedEmail} is already linked in your other Gmail slot.`,
      { code: "duplicate_gmail_address" },
    );
  }

  const existingSameSlot = (existingRows ?? []).find(
    (row) => row.account_slot === input.slot,
  );

  let encryptedRefreshToken = input.refreshToken
    ? encryptSecret(input.refreshToken)
    : null;

  // Only reuse an existing refresh token when reconnecting the exact same Gmail address.
  if (
    !encryptedRefreshToken &&
    existingSameSlot &&
    existingSameSlot.gmail_address.toLowerCase() === normalizedEmail
  ) {
    const { data: existingTokenRow } = await admin
      .from("gmail_account_tokens")
      .select("encrypted_refresh_token")
      .eq("gmail_account_id", existingSameSlot.id)
      .eq("user_id", verifiedUserId)
      .maybeSingle();

    encryptedRefreshToken = existingTokenRow?.encrypted_refresh_token ?? null;
  }

  if (!encryptedRefreshToken) {
    throw new GoogleOAuthError(
      "Google did not issue an offline refresh token. Please remove HireFlow access in your Google Account permissions or retry with consent enabled.",
      { code: "missing_refresh_token", requiresReconnect: true },
    );
  }

  const encryptedAccessToken = encryptSecret(input.accessToken);
  const expiresAt = new Date(
    Date.now() + Math.max(60, input.expiresInSeconds - 60) * 1000,
  ).toISOString();
  const nowIso = new Date().toISOString();

  const { data: savedAccount, error: accountError } = await admin
    .from("gmail_accounts")
    .upsert(
      {
        user_id: verifiedUserId,
        account_slot: input.slot,
        gmail_address: normalizedEmail,
        connection_status: "connected" as const,
        granted_scope: input.scope,
        token_expires_at: expiresAt,
        has_refresh_token: true,
        gmail_history_id:
          input.historyId ?? existingSameSlot?.gmail_history_id ?? null,
        last_sync_status: "connected",
        last_sync_error: null,
        connected_at: nowIso,
        disconnected_at: null,
        updated_at: nowIso,
      },
      { onConflict: "user_id,account_slot" },
    )
    .select(GMAIL_SUMMARY_SELECT)
    .single();

  if (accountError || !savedAccount) {
    throw new GoogleOAuthError("Failed to save Gmail account metadata.");
  }

  const accountRow = savedAccount as GmailAccountRow;

  const { error: tokenError } = await admin
    .from("gmail_account_tokens")
    .upsert(
      {
        gmail_account_id: accountRow.id,
        user_id: verifiedUserId,
        encrypted_access_token: encryptedAccessToken,
        encrypted_refresh_token: encryptedRefreshToken,
        token_expires_at: expiresAt,
        updated_at: nowIso,
      },
      { onConflict: "gmail_account_id" },
    );

  if (tokenError) {
    throw new GoogleOAuthError(
      "Failed to store encrypted OAuth tokens in the server token vault.",
    );
  }

  return toPublicSummary(accountRow);
}

export async function getValidGmailAccessToken(accountId: string): Promise<{
  accessToken: string;
  account: GmailAccountRow;
}> {
  const { id: verifiedUserId, supabase } = await assertVerifiedServerUser();
  const admin = getVerifiedAdminClient();

  const { data: accountData, error: accountError } = await supabase
    .from("gmail_accounts")
    .select(GMAIL_SUMMARY_SELECT)
    .eq("id", accountId)
    .eq("user_id", verifiedUserId)
    .single();

  if (accountError || !accountData) {
    throw new GoogleOAuthError("Connected Gmail account was not found.", {
      code: "not_found",
    });
  }

  const account = accountData as GmailAccountRow;

  if (account.connection_status === "disconnected") {
    throw new GoogleOAuthError(
      `${account.gmail_address} is disconnected. Reconnect it to authorize read-only access.`,
      { code: "account_disconnected", requiresReconnect: true },
    );
  }

  const { data: tokenData, error: tokenError } = await admin
    .from("gmail_account_tokens")
    .select(
      "gmail_account_id, user_id, encrypted_access_token, encrypted_refresh_token, token_expires_at",
    )
    .eq("gmail_account_id", account.id)
    .eq("user_id", verifiedUserId)
    .maybeSingle();

  if (tokenError || !tokenData) {
    await admin
      .from("gmail_accounts")
      .update({
        connection_status: "reconnect_required",
        has_refresh_token: false,
        last_sync_error:
          "Stored OAuth tokens are missing. Please reconnect this Gmail account.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .eq("user_id", verifiedUserId);

    throw new GoogleOAuthError(
      "Stored OAuth tokens are missing. Please reconnect this Gmail account.",
      { code: "missing_refresh_token", requiresReconnect: true },
    );
  }

  const tokenRow = tokenData as GmailAccountTokenRow;
  const expiresMs = new Date(tokenRow.token_expires_at).getTime();
  const isAccessTokenFresh =
    Boolean(tokenRow.encrypted_access_token) &&
    Number.isFinite(expiresMs) &&
    expiresMs > Date.now() + 120_000;

  if (isAccessTokenFresh) {
    try {
      const accessToken = decryptSecret(tokenRow.encrypted_access_token);
      return { accessToken, account };
    } catch {
      // Fall through to refresh flow if cached access token ciphertext fails verification.
    }
  }

  let decryptedRefreshToken: string;
  try {
    decryptedRefreshToken = decryptSecret(tokenRow.encrypted_refresh_token);
  } catch {
    await admin
      .from("gmail_accounts")
      .update({
        connection_status: "reconnect_required",
        last_sync_error:
          "Stored authorization could not be decrypted with the current server encryption key. Please reconnect.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .eq("user_id", verifiedUserId);

    throw new GoogleOAuthError(
      "Stored authorization could not be decrypted. Please reconnect this Gmail account.",
      { code: "token_decryption_failed", requiresReconnect: true },
    );
  }

  try {
    const refreshed = await refreshGoogleAccessToken(decryptedRefreshToken);
    const nextEncryptedAccess = encryptSecret(refreshed.accessToken);
    const nextEncryptedRefresh = refreshed.refreshToken
      ? encryptSecret(refreshed.refreshToken)
      : tokenRow.encrypted_refresh_token;
    const nextExpiresAt = new Date(
      Date.now() + Math.max(60, refreshed.expiresInSeconds - 60) * 1000,
    ).toISOString();
    const nowIso = new Date().toISOString();

    await Promise.all([
      admin
        .from("gmail_account_tokens")
        .update({
          encrypted_access_token: nextEncryptedAccess,
          encrypted_refresh_token: nextEncryptedRefresh,
          token_expires_at: nextExpiresAt,
          updated_at: nowIso,
        })
        .eq("gmail_account_id", account.id)
        .eq("user_id", verifiedUserId),
      admin
        .from("gmail_accounts")
        .update({
          connection_status: "connected",
          token_expires_at: nextExpiresAt,
          has_refresh_token: true,
          last_sync_error: null,
          updated_at: nowIso,
        })
        .eq("id", account.id)
        .eq("user_id", verifiedUserId),
    ]);

    return {
      accessToken: refreshed.accessToken,
      account: {
        ...account,
        connection_status: "connected",
        token_expires_at: nextExpiresAt,
        has_refresh_token: true,
      },
    };
  } catch (err) {
    const oauthErr =
      err instanceof GoogleOAuthError
        ? err
        : new GoogleOAuthError("Unable to refresh Gmail access token.");

    await admin
      .from("gmail_accounts")
      .update({
        connection_status: oauthErr.requiresReconnect
          ? "reconnect_required"
          : "sync_error",
        last_sync_error: oauthErr.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .eq("user_id", verifiedUserId);

    throw oauthErr;
  }
}

export async function verifyGmailConnection(
  accountId: string,
): Promise<GmailAccountSummary> {
  const { id: verifiedUserId } = await assertVerifiedServerUser();
  const admin = getVerifiedAdminClient();
  const { accessToken, account } = await getValidGmailAccessToken(accountId);

  try {
    const profile = await fetchGmailUserProfile(accessToken);
    const expectedSlotEmail = getSlotDefaultEmail(
      account.account_slot,
    ).toLowerCase();

    if (profile.emailAddress !== expectedSlotEmail) {
      throw new GoogleOAuthError(
        `Connected token does not match expected Gmail address (${expectedSlotEmail}). Please reconnect.`,
        { code: "email_mismatch", requiresReconnect: true },
      );
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await admin
      .from("gmail_accounts")
      .update({
        connection_status: "connected",
        gmail_history_id: profile.historyId ?? account.gmail_history_id,
        last_sync_status: "connection_verified",
        last_sync_error: null,
        updated_at: nowIso,
      })
      .eq("id", account.id)
      .eq("user_id", verifiedUserId)
      .select(GMAIL_SUMMARY_SELECT)
      .single();

    if (error || !data) {
      throw new GoogleOAuthError("Unable to update Gmail verification status.");
    }

    return toPublicSummary(data as GmailAccountRow);
  } catch (err) {
    const oauthErr =
      err instanceof GoogleOAuthError
        ? err
        : new GoogleOAuthError("Failed to verify Gmail connection.");

    await admin
      .from("gmail_accounts")
      .update({
        connection_status: oauthErr.requiresReconnect
          ? "reconnect_required"
          : "sync_error",
        last_sync_error: oauthErr.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .eq("user_id", verifiedUserId);

    throw oauthErr;
  }
}

export async function disconnectGmailAccountById(
  accountId: string,
): Promise<GmailAccountSummary> {
  const { id: verifiedUserId, supabase } = await assertVerifiedServerUser();
  const admin = getVerifiedAdminClient();

  const { data: existing, error: fetchError } = await supabase
    .from("gmail_accounts")
    .select(GMAIL_SUMMARY_SELECT)
    .eq("id", accountId)
    .eq("user_id", verifiedUserId)
    .single();

  if (fetchError || !existing) {
    throw new GoogleOAuthError("Gmail account record was not found.");
  }

  const { data: tokenRow } = await admin
    .from("gmail_account_tokens")
    .select("encrypted_access_token, encrypted_refresh_token")
    .eq("gmail_account_id", accountId)
    .eq("user_id", verifiedUserId)
    .maybeSingle();

  const encryptedToken =
    tokenRow?.encrypted_refresh_token ?? tokenRow?.encrypted_access_token;

  if (encryptedToken) {
    try {
      const plaintextToken = decryptSecret(encryptedToken);
      await revokeGoogleToken(plaintextToken);
    } catch {
      // Best-effort Google token revocation; always remove local tokens cleanly.
    }
  }

  const { error: deleteTokensError } = await admin
    .from("gmail_account_tokens")
    .delete()
    .eq("gmail_account_id", accountId)
    .eq("user_id", verifiedUserId);

  if (deleteTokensError) {
    throw new GoogleOAuthError("Failed to remove stored OAuth tokens.");
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from("gmail_accounts")
    .update({
      connection_status: "disconnected",
      has_refresh_token: false,
      token_expires_at: null,
      last_sync_status: "disconnected",
      last_sync_error: null,
      disconnected_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", accountId)
    .eq("user_id", verifiedUserId)
    .select(GMAIL_SUMMARY_SELECT)
    .single();

  if (updateError || !updated) {
    throw new GoogleOAuthError("Failed to disconnect Gmail account.");
  }

  return toPublicSummary(updated as GmailAccountRow);
}
