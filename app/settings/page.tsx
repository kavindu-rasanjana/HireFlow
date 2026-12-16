import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/hireflow/app-shell";
import { GmailSettingsSection } from "@/components/hireflow/gmail-settings-section";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getWorkspaceApplications } from "@/lib/applications/queries";
import { getGmailAccountsForUser } from "@/lib/gmail/accounts";
import { getSentApplicationMessagesForUser } from "@/lib/gmail/sync";

export const metadata: Metadata = {
  title: "Settings | HireFlow",
  description: "Manage your HireFlow security and account preferences.",
};

interface SettingsSearchParams {
  gmail_connected?: string;
  gmail_email?: string;
  gmail_error?: string;
}

async function resolveOriginFromHeaders(): Promise<string | undefined> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  if (!host) return undefined;
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

async function SettingsContent({
  searchParams,
}: {
  searchParams: Promise<SettingsSearchParams>;
}) {
  const [{ user }, resolvedParams, origin] = await Promise.all([
    getWorkspaceApplications(),
    searchParams,
    resolveOriginFromHeaders(),
  ]);

  const [gmailData, sentData] = await Promise.all([
    getGmailAccountsForUser(origin),
    getSentApplicationMessagesForUser(),
  ]);

  const oauthFeedback = resolvedParams.gmail_error
    ? {
        type: "error" as const,
        message: resolvedParams.gmail_error,
      }
    : resolvedParams.gmail_connected && resolvedParams.gmail_email
      ? {
          type: "success" as const,
          message: `Connected ${resolvedParams.gmail_email} (${resolvedParams.gmail_connected === "primary" ? "Primary" : "Secondary"} slot) with read-only Gmail access.`,
        }
      : null;

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage authentication security and workspace preferences.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-white">
                  Password & Authentication
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  Update your Supabase account password using the built-in
                  authentication flow.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <Link
                href="/auth/update-password"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white shadow-md transition-all hover:from-violet-500 hover:to-blue-500"
              >
                <span>Update Password</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-white">
                  Data Isolation & Security
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  Signed in as <span className="text-white">{user.email}</span>.
                  All applications and status history records are protected by
                  PostgreSQL Row Level Security.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <span>View Profile Details</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        <GmailSettingsSection
          initialData={gmailData}
          initialSentData={sentData}
          oauthFeedback={oauthFeedback}
        />
      </div>
    </AppShell>
  );
}

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SettingsSearchParams>;
}) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <SettingsContent searchParams={searchParams} />
    </Suspense>
  );
}
