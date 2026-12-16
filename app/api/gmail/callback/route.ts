import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { saveConnectedGmailAccount } from "@/lib/gmail/accounts";
import { verifySignedOAuthTransaction } from "@/lib/gmail/crypto";
import {
  exchangeCodeForGoogleTokens,
  fetchGmailUserProfile,
  GMAIL_READONLY_SCOPE,
  GoogleOAuthError,
  revokeGoogleToken,
} from "@/lib/gmail/oauth";
import { OAUTH_COOKIE_NAME } from "../connect/route";

function redirectWithCleanup(
  request: NextRequest,
  params: Record<string, string>,
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = "/settings";
  url.search = new URLSearchParams(params).toString();
  const response = NextResponse.redirect(url);
  response.cookies.delete({ name: OAUTH_COOKIE_NAME, path: "/api/gmail" });
  return response;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.search = "";
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete({ name: OAUTH_COOKIE_NAME, path: "/api/gmail" });
    return response;
  }

  const googleError = request.nextUrl.searchParams.get("error");
  if (googleError) {
    const message =
      googleError === "access_denied"
        ? "Google authorization was cancelled. No Gmail access was granted."
        : `Google OAuth returned an error (${googleError}).`;

    return redirectWithCleanup(request, { gmail_error: message });
  }

  const stateParam = request.nextUrl.searchParams.get("state");
  const code = request.nextUrl.searchParams.get("code");
  const encryptedCookie = request.cookies.get(OAUTH_COOKIE_NAME)?.value;

  let transaction;
  try {
    transaction = verifySignedOAuthTransaction({
      stateParam,
      encryptedCookieValue: encryptedCookie,
      authenticatedUserId: user.id,
    });
  } catch (err) {
    return redirectWithCleanup(request, {
      gmail_error:
        err instanceof Error
          ? err.message
          : "OAuth security validation failed.",
    });
  }

  if (!code) {
    return redirectWithCleanup(request, {
      gmail_slot: transaction.slot,
      gmail_error: "Google OAuth callback did not include an authorization code.",
    });
  }

  let tokens;
  try {
    tokens = await exchangeCodeForGoogleTokens({
      code,
      codeVerifier: transaction.codeVerifier,
      redirectUri: transaction.redirectUri,
    });
  } catch (err) {
    return redirectWithCleanup(request, {
      gmail_slot: transaction.slot,
      gmail_error:
        err instanceof GoogleOAuthError
          ? err.message
          : "Failed to complete Google token exchange.",
    });
  }

  const grantedScopes = tokens.scope.split(/\s+/);
  if (!grantedScopes.includes(GMAIL_READONLY_SCOPE)) {
    await revokeGoogleToken(tokens.refreshToken ?? tokens.accessToken);
    return redirectWithCleanup(request, {
      gmail_slot: transaction.slot,
      gmail_error:
        "The required read-only Gmail permission (gmail.readonly) was not granted. Please try connecting again and approve Gmail read-only access.",
    });
  }

  try {
    const profile = await fetchGmailUserProfile(tokens.accessToken);
    const saved = await saveConnectedGmailAccount({
      expectedUserId: user.id,
      slot: transaction.slot,
      gmailAddress: profile.emailAddress,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSeconds: tokens.expiresInSeconds,
      scope: GMAIL_READONLY_SCOPE,
      historyId: profile.historyId,
    });

    return redirectWithCleanup(request, {
      gmail_connected: saved.account_slot,
      gmail_email: saved.gmail_address,
    });
  } catch (err) {
    if (
      err instanceof GoogleOAuthError &&
      (err.code === "wrong_account_slot" ||
        err.code === "duplicate_gmail_address" ||
        err.code === "missing_refresh_token")
    ) {
      await revokeGoogleToken(tokens.refreshToken ?? tokens.accessToken);
    }

    return redirectWithCleanup(request, {
      gmail_slot: transaction.slot,
      gmail_error:
        err instanceof GoogleOAuthError
          ? err.message
          : "Failed to save connected Gmail account.",
    });
  }
}
