import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkGmailTablesReady } from "@/lib/gmail/accounts";
import { createSignedOAuthTransaction } from "@/lib/gmail/crypto";
import {
  buildGoogleOAuthConsentUrl,
  getGmailConfigStatus,
  resolveGmailRedirectUri,
} from "@/lib/gmail/oauth";
import { getSlotDefaultEmail, isGmailAccountSlot } from "@/lib/gmail/types";

export const OAUTH_COOKIE_NAME = "hireflow_gmail_oauth";

function buildSettingsRedirect(
  request: NextRequest,
  params: Record<string, string>,
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = "/settings";
  url.search = new URLSearchParams(params).toString();
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const slotParam = request.nextUrl.searchParams.get("slot") ?? "";
  if (!isGmailAccountSlot(slotParam)) {
    return buildSettingsRedirect(request, {
      gmail_error: "Invalid Gmail account slot requested.",
    });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/auth/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  const configStatus = getGmailConfigStatus(request.nextUrl.origin);
  if (!configStatus.isConfigured) {
    return buildSettingsRedirect(request, {
      gmail_slot: slotParam,
      gmail_error: `Google OAuth server configuration is incomplete (${configStatus.missingEnvVars.join(", ")}).`,
    });
  }

  // Verify Phase 2 metadata + token vault tables exist before redirecting to Google OAuth.
  try {
    const readiness = await checkGmailTablesReady();
    if (!readiness.ready) {
      return buildSettingsRedirect(request, {
        gmail_slot: slotParam,
        gmail_error:
          readiness.message ??
          "Run supabase/migrations/003_gmail_integration.sql in Supabase SQL Editor before connecting Gmail accounts.",
      });
    }
  } catch (err) {
    return buildSettingsRedirect(request, {
      gmail_slot: slotParam,
      gmail_error:
        err instanceof Error
          ? err.message
          : "Unable to verify Gmail storage tables.",
    });
  }

  const redirectUri = resolveGmailRedirectUri(request.nextUrl.origin);
  const { stateParam, encryptedCookieValue, codeChallenge } =
    createSignedOAuthTransaction({
      userId: user.id,
      slot: slotParam,
      redirectUri,
    });

  const authUrl = buildGoogleOAuthConsentUrl({
    state: stateParam,
    codeChallenge,
    redirectUri,
    loginHint: getSlotDefaultEmail(slotParam),
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(OAUTH_COOKIE_NAME, encryptedCookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/gmail",
    maxAge: 600,
  });

  return response;
}
