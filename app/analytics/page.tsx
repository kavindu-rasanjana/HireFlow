import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertCircle, ArrowRight, History } from "lucide-react";
import { AppShell } from "@/components/hireflow/app-shell";
import { ApplicationAnalytics } from "@/components/hireflow/application-analytics";
import { StatusBadge } from "@/components/hireflow/status-badge";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getDashboardData } from "@/lib/applications/queries";

export const metadata: Metadata = {
  title: "Analytics | HireFlow",
  description:
    "Analyze your job application pipeline, conversion rates, and monthly activity in HireFlow.",
};

function formatTimestamp(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function AnalyticsContent() {
  const { user, applications, recentActivity, error, activityError } =
    await getDashboardData();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <div className="space-y-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Analytics
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Real-time pipeline conversion metrics, status breakdown, and
              monthly submission volume.
            </p>
          </div>
          <Link
            href="/applications"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#10182B] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-violet-400/40 hover:text-white"
          >
            <span>Manage Applications</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/40 p-4 text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <ApplicationAnalytics applications={applications} />

        {/* Recent Status Transitions */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-violet-300" />
              <h2 className="text-base font-semibold text-white">
                Recent Pipeline Transitions
              </h2>
            </div>
            <Link
              href="/kanban"
              className="text-xs font-medium text-violet-300 hover:text-violet-200"
            >
              Open Kanban Board
            </Link>
          </div>

          <div className="p-6">
            {activityError ? (
              <p className="text-sm text-rose-300">{activityError}</p>
            ) : recentActivity.length === 0 ? (
              <p className="text-sm text-slate-400">
                No status changes recorded yet. Update an application&apos;s
                status to track transitions over time.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {recentActivity.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {item.company_name}
                        {item.job_title ? (
                          <span className="ml-2 text-xs font-normal text-slate-400">
                            {item.job_title}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={item.old_status} />
                        <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                        <StatusBadge status={item.new_status} />
                      </div>
                      <time
                        dateTime={item.changed_at}
                        className="text-xs text-slate-400"
                      >
                        {formatTimestamp(item.changed_at)}
                      </time>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <AnalyticsContent />
    </Suspense>
  );
}
