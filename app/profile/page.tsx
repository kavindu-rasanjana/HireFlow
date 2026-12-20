import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Calendar, Mail, ShieldCheck, User } from "lucide-react";
import { AppShell } from "@/components/hireflow/app-shell";
import { CvSection } from "@/components/hireflow/cv-section";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getWorkspaceApplications } from "@/lib/applications/queries";

export const metadata: Metadata = {
  title: "Profile | HireFlow",
  description: "View your HireFlow account profile and application summary.",
};

function formatCreatedAt(timestamp: string | null): string {
  if (!timestamp) return "Unavailable";
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return parsed.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

async function ProfileContent() {
  const { user, stats } = await getWorkspaceApplications();
  const displayName = user.fullName || user.email.split("@")[0] || "User";
  const initial = (displayName.trim()[0] ?? "U").toUpperCase();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Profile
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Your authenticated Supabase account details and workspace summary.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl lg:col-span-2">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-blue-500/30 text-2xl font-bold text-violet-200 ring-1 ring-violet-400/35">
                {initial}
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">
                  {displayName}
                </h2>
                <p className="text-sm text-slate-400">{user.email}</p>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-white/[0.07] pt-6 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.06] bg-[#0B1122]/70 p-4">
                <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Mail className="h-3.5 w-3.5 text-blue-400" />
                  Email Address
                </dt>
                <dd className="mt-1.5 truncate text-sm font-medium text-white">
                  {user.email}
                </dd>
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-[#0B1122]/70 p-4">
                <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-violet-400" />
                  Member Since
                </dt>
                <dd className="mt-1.5 text-sm font-medium text-white">
                  {formatCreatedAt(user.createdAt)}
                </dd>
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-[#0B1122]/70 p-4 sm:col-span-2">
                <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                  <User className="h-3.5 w-3.5 text-emerald-400" />
                  Supabase User ID
                </dt>
                <dd className="mt-1.5 break-all font-mono text-xs text-slate-300">
                  {user.id}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Pipeline Snapshot</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Isolated to your authenticated account via Row Level Security.
            </p>

            <div className="mt-5 space-y-2.5 text-sm">
              <div className="flex justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-slate-400">Total Applications</span>
                <span className="font-semibold text-white">{stats.total}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-slate-400">Active Interviews</span>
                <span className="font-semibold text-violet-300">
                  {stats.interview}
                </span>
              </div>
              <div className="flex justify-between rounded-xl bg-white/[0.03] px-3.5 py-2.5">
                <span className="text-slate-400">Offers</span>
                <span className="font-semibold text-emerald-300">
                  {stats.offer}
                </span>
              </div>
            </div>

            <Link
              href="/settings"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              Account Settings
            </Link>
          </div>
        </div>

        <CvSection />
      </div>
    </AppShell>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
