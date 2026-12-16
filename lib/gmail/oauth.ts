import "server-only";

import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { hasValidEncryptionKey } from "./crypto";
import type { GmailOAuthConfigStatus } from "./types";

export const GMAIL_READONLY_SCOPE =
  "https://www.googleapis.com/auth/gmail.readonly";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
const GMAIL_PROFILE_ENDPOINT =
  "https://gmail.googleapis.com/gmail/v1/users/me/profile";

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Gmail OAuth helpers can only run on the server.");
  }
}

export class GoogleOAuthError extends Error {
  readonly code: string;
  readonly requiresReconnect: boolean;

  constructor(
    message: string,
    options?: { code?: string; requiresReconnect?: boolean },
  ) {
    super(message);
    this.name = "GoogleOAuthError";
    this.code = options?.code ?? "oauth_error";
    this.requiresReconnect = options?.requiresReconnect ?? false;
  }
}

export function resolveGmailRedirectUri(requestOrigin?: string): string {
  const configured = process.env.GMAIL_REDIRECT_URI?.trim();
  if (configured) {
    return configured;
  }

  const base =
    requestOrigin?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "http://localhost:3000";

  return `${base.replace(/\/+$/, "")}/api/gmail/callback`;
}

export function getGmailConfigStatus(
  requestOrigin?: string,
): GmailOAuthConfigStatus {
  assertServerContext();

  const missingEnvVars: string[] = [];

  if (!process.env.GOOGLE_CLIENT_ID?.trim()) {
    missingEnvVars.push("GOOGLE_CLIENT_ID");
  }
  if (!process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    missingEnvVars.push("GOOGLE_CLIENT_SECRET");
  }
  if (!hasValidEncryptionKey()) {
    missingEnvVars.push("GMAIL_TOKEN_ENCRYPTION_KEY");
  }
  if (!hasServiceRoleKey()) {
    missingEnvVars.push("SUPABASE_SERVICE_ROLE_KEY");
  }

  return {
    isConfigured: missingEnvVars.length === 0,
    missingEnvVars,
    redirectUri: resolveGmailRedirectUri(requestOrigin),
  };
}

function getOAuthClientCredentials(): {
  clientId: string;
  clientSecret: string;
} {
  assertServerContext();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    throw new GoogleOAuthError(
      "Google OAuth credentials are not configured on the server.",
      { code: "missing_oauth_credentials" },
    );
  }

  return { clientId, clientSecret };
}

export function buildGoogleOAuthConsentUrl(input: {
  state: string;
  codeChallenge: string;
  redirectUri: string;
  loginHint?: string;
}): string {
  assertServerContext();
  const { clientId } = getOAuthClientCredentials();

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: GMAIL_READONLY_SCOPE,
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent select_account",
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
  });

  if (input.loginHint?.trim()) {
    params.set("login_hint", input.loginHint.trim());
  }

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export interface GoogleTokenResponse {
  accessToken: string;
  refreshToken: string | null;
  expiresInSeconds: number;
  scope: string;
}

interface RawGoogleTokenJson {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

export async function exchangeCodeForGoogleTokens(input: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<GoogleTokenResponse> {
  assertServerContext();
  const { clientId, clientSecret } = getOAuthClientCredentials();

  const body = new URLSearchParams({
    code: input.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
    grant_type: "authorization_code",
  });

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const payload = (await response.json().catch(() => ({}))) as RawGoogleTokenJson;

  if (!response.ok || !payload.access_token) {
    const code = payload.error ?? `http_${response.status}`;
    throw new GoogleOAuthError(
      payload.error_description ||
        "Google rejected the OAuth authorization code.",
      {
        code,
        requiresReconnect: code === "invalid_grant",
      },
    );
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? null,
    expiresInSeconds:
      typeof payload.expires_in === "number" ? payload.expires_in : 3600,
    scope: payload.scope || GMAIL_READONLY_SCOPE,
  };
}

export async function refreshGoogleAccessToken(
  refreshToken: string,
): Promise<GoogleTokenResponse> {
  assertServerContext();
  const { clientId, clientSecret } = getOAuthClientCredentials();

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const payload = (await response.json().catch(() => ({}))) as RawGoogleTokenJson;

  if (!response.ok || !payload.access_token) {
    const code = payload.error ?? `http_${response.status}`;
    const requiresReconnect =
      code === "invalid_grant" ||
      code === "unauthorized_client" ||
      response.status === 400 ||
      response.status === 401;

    throw new GoogleOAuthError(
      requiresReconnect
        ? "Google authorization has expired or was revoked. Please reconnect this Gmail account."
        : "Temporary error refreshing Google access token.",
      {
        code,
        requiresReconnect,
      },
    );
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token ?? null,
    expiresInSeconds:
      typeof payload.expires_in === "number" ? payload.expires_in : 3600,
    scope: payload.scope || GMAIL_READONLY_SCOPE,
  };
}

export interface GmailProfileResult {
  emailAddress: string;
  historyId: string | null;
}

export async function fetchGmailUserProfile(
  accessToken: string,
): Promise<GmailProfileResult> {
  assertServerContext();

  const response = await fetch(GMAIL_PROFILE_ENDPOINT, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    emailAddress?: string;
    historyId?: string;
    error?: { message?: string; status?: string };
  };

  if (!response.ok || !payload.emailAddress) {
    const requiresReconnect = response.status === 401 || response.status === 403;
    throw new GoogleOAuthError(
      payload.error?.message ||
        "Unable to read Gmail profile with the granted OAuth token.",
      {
        code: payload.error?.status || `http_${response.status}`,
        requiresReconnect,
      },
    );
  }

  return {
    emailAddress: payload.emailAddress.trim().toLowerCase(),
    historyId: payload.historyId ?? null,
  };
}

export async function revokeGoogleToken(token: string): Promise<void> {
  assertServerContext();

  try {
    await fetch(GOOGLE_REVOKE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }).toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Best-effort revocation; local disconnect always proceeds cleanly.
  }
}
