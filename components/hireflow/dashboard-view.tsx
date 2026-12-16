"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Columns3,
  Compass,
  ExternalLink,
  Eye,
  History,
  Layers,
  Mail,
  MapPin,
  MessageSquare,
  MessageSquareReply,
  Plus,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { DashboardReminderPreview } from "@/lib/applications/queries";
import {
  computeApplicationStats,
  filterApplicationsByDateRange,
  type Application,
  type DateRangeFilter,
  type RecentStatusActivity,
} from "@/lib/applications/types";
import type { GmailReplyDashboardStats } from "@/lib/gmail/types";
import { Button } from "@/components/ui/button";
import { ApplicationAnalytics } from "./application-analytics";
import { ApplicationDetailsModal } from "./application-details-modal";
import { ApplicationFormModal } from "./application-form-modal";
import { StatusBadge } from "./status-badge";

interface DashboardViewProps {
  userName: string | null;
  userEmail: string;
  initialApplications: Application[];
  initialRecentActivity: RecentStatusActivity[];
  initialUpcomingReminders: DashboardReminderPreview[];
  initialGmailReplyStats: GmailReplyDashboardStats;
  initialError: string | null;
  initialActivityError: string | null;
}

const DATE_RANGE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: "all", label: "All Time" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "year", label: "This Year" },
];

function formatAppliedDate(dateStr: string): string {
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatActivityTimestamp(timestamp: string): string {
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

export function DashboardView({
  userName,
  userEmail,
  initialApplications,
  initialRecentActivity,
  initialUpcomingReminders,
  initialGmailReplyStats,
  initialError,
  initialActivityError,
}: DashboardViewProps) {
  const router = useRouter();
  const [applications, setApplications] =
    useState<Application[]>(initialApplications);
  const [dateRange, setDateRange] = useState<DateRangeFilter>("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [viewingApp, setViewingApp] = useState<Application | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const filteredApplications = useMemo(
    () => filterApplicationsByDateRange(applications, dateRange),
    [applications, dateRange],
  );

  const stats = useMemo(
    () => computeApplicationStats(filteredApplications),
    [filteredApplications],
  );

  const recentApplications = useMemo(
    () => filteredApplications.slice(0, 5),
    [filteredApplications],
  );

  const firstName = userName?.trim().split(/\s+/)[0] || null;
  const welcomeHeading = firstName
    ? `Welcome back, ${firstName}`
    : "Welcome back to HireFlow";

  const statCards = [
    {
      label: "Total Applications",
      value: stats.total,
      icon: Layers,
      iconBg: "bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25",
      accentBar: "from-violet-500 to-blue-500",
    },
    {
      label: "Applied",
      value: stats.applied,
      icon: Send,
      iconBg: "bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25",
      accentBar: "from-blue-500 to-cyan-400",
    },
    {
      label: "Screening",
      value: stats.screening,
      icon: Clock,
      iconBg: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25",
      accentBar: "from-amber-500 to-orange-400",
    },
    {
      label: "Interview",
      value: stats.interview,
      icon: MessageSquare,
      iconBg: "bg-purple-500/15 text-purple-300 ring-1 ring-purple-400/25",
      accentBar: "from-purple-500 to-fuchsia-500",
    },
    {
      label: "Offers",
      value: stats.offer,
      icon: Award,
      iconBg: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25",
      accentBar: "from-emerald-500 to-teal-400",
    },
    {
      label: "Rejected",
      value: stats.rejected,
      icon: XCircle,
      iconBg: "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/25",
      accentBar: "from-rose-500 to-red-400",
    },
  ] as const;

  const handleCreated = (created: Application, message: string) => {
    setApplications((prev) => [created, ...prev]);
    setBannerMessage(message);
    router.refresh();
  };

  return (
    <div className="space-y-8">
      {/* 1. Hero Section with Local SVG Illustration */}
      <section
        aria-label="Dashboard overview hero"
        className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#0B1122] shadow-2xl"
      >
        <div
          aria-hidden="true"
          style={{ backgroundImage: "url('/images/dashboard-hero.svg')" }}
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-85"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080D1B]/95 via-[#080D1B]/80 to-[#080D1B]/45"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080D1B]/80 via-transparent to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between lg:p-10">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              <span>{userEmail}</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
              {welcomeHeading}
            </h1>

            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Track your applications, manage opportunities, and move closer to
              your dream career.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.12] bg-[#10182B]/85 px-3 py-1.5 backdrop-blur-md">
              <Calendar className="h-4 w-4 text-violet-300" />
              <label htmlFor="dashboard-date-range" className="sr-only">
                Filter dashboard by date range
              </label>
              <select
                id="dashboard-date-range"
                value={dateRange}
                onChange={(e) =>
                  setDateRange(e.target.value as DateRangeFilter)
                }
                className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none [&>option]:bg-[#0B1122] [&>option]:text-slate-100"
              >
                {DATE_RANGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-950/50 transition-all hover:from-violet-500 hover:to-blue-500"
            >
              <Plus className="h-4 w-4" />
              <span>Add Application</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Database / Feedback Alerts */}
      {initialError && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-950/40 p-4 text-sm text-rose-200 backdrop-blur-md">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold">
              Could not load applications from Supabase
            </p>
            <p className="mt-0.5 text-xs text-rose-200/80">{initialError}</p>
          </div>
        </div>
      )}

      {bannerMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/35 px-4 py-3 text-sm text-emerald-200 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-medium underline underline-offset-2 hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 2. Quick Actions */}
      <section aria-label="Quick actions">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="group flex items-center justify-between rounded-2xl border border-violet-500/30 bg-[#0B1224]/65 p-4 text-left shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-400/55 hover:bg-[#111B36]/80"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Add Application
                </p>
                <p className="text-xs text-slate-400">Log a new role</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-300" />
          </button>

          <Link
            href="/applications"
            className="group flex items-center justify-between rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-4 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-400/45 hover:bg-[#111B36]/80"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25">
                <Briefcase className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  View Applications
                </p>
                <p className="text-xs text-slate-400">Search & manage list</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-300" />
          </Link>

          <Link
            href="/kanban"
            className="group flex items-center justify-between rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-4 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-400/45 hover:bg-[#111B36]/80"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/15 text-purple-300 ring-1 ring-purple-400/25">
                <Columns3 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Open Kanban Board
                </p>
                <p className="text-xs text-slate-400">Drag pipeline stages</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-purple-300" />
          </Link>

          <Link
            href="/analytics"
            className="group flex items-center justify-between rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-4 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-400/45 hover:bg-[#111B36]/80"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  View Analytics
                </p>
                <p className="text-xs text-slate-400">Charts & conversion</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-300" />
          </Link>
        </div>
      </section>

      {/* 3. Advanced Statistics Cards */}
      <section aria-label="Application statistics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {statCards.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="group relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#10182B]/80"
              >
                <div
                  className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${stat.accentBar} opacity-70 transition-opacity group-hover:opacity-100`}
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">
                    {stat.label}
                  </span>
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${stat.iconBg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold tracking-tight text-white">
                  {stat.value}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3.5. Gmail Reply & Response Tracking Summary */}
      <section aria-label="Gmail reply tracking summary">
        <div className="rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">
                  Gmail Reply Tracking
                </h2>
                <p className="text-xs text-slate-400">
                  {initialGmailReplyStats.trackedGmailApplications > 0
                    ? `Tracking ${initialGmailReplyStats.trackedGmailApplications} sent Gmail application${initialGmailReplyStats.trackedGmailApplications === 1 ? "" : "s"}`
                    : "Sync sent applications & replies from Gmail in Settings"}
                </p>
              </div>
            </div>

            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <span>Manage &amp; Sync Gmail</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Total Replies</span>
                <MessageSquareReply className="h-4 w-4 text-emerald-300" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {initialGmailReplyStats.totalReplies}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Awaiting Replies</span>
                <Clock className="h-4 w-4 text-blue-300" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {initialGmailReplyStats.awaitingReplies}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Interviews</span>
                <MessageSquare className="h-4 w-4 text-purple-300" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {initialGmailReplyStats.interviews}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Rejections</span>
                <XCircle className="h-4 w-4 text-rose-300" />
              </div>
              <p className="mt-2 text-2xl font-bold text-white">
                {initialGmailReplyStats.rejections}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Application Analytics (Donut, Monthly Bar, Conversion Metrics) */}
      <ApplicationAnalytics applications={filteredApplications} />

      {/* 5, 6, 7. Recent Applications + Recent Activity + Upcoming Interviews */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Recent Applications (2 columns wide on xl) */}
        <section
          aria-label="Recent applications"
          className="rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl xl:col-span-2"
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Recent Applications
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Latest 5 submissions ordered by application date
              </p>
            </div>
            <Link
              href="/applications"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 transition-colors hover:text-violet-200"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentApplications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
                <Briefcase className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-white">
                {dateRange === "all"
                  ? "No applications yet"
                  : "No applications in this date range"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                {dateRange === "all"
                  ? "Start tracking your job hunt by adding your first application."
                  : "Try selecting All Time or add a new application."}
              </p>
              <Button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="mt-4 rounded-xl bg-violet-600 text-white hover:bg-violet-500"
                size="sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Application</span>
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {recentApplications.map((app) => (
                <li
                  key={app.id}
                  className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {app.company_name}
                      </span>
                      <span className="text-xs text-slate-500">•</span>
                      <span className="text-sm font-medium text-blue-300">
                        {app.job_title}
                      </span>
                      {app.job_url && (
                        <a
                          href={app.job_url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${app.company_name} job posting`}
                          className="text-slate-400 hover:text-violet-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-slate-500" />
                        {formatAppliedDate(app.applied_date)}
                      </span>
                      {app.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-500" />
                          {app.location}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 self-start sm:self-center">
                    <StatusBadge status={app.status} />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`View details for ${app.job_title} at ${app.company_name}`}
                      onClick={() => setViewingApp(app)}
                      className="h-8 rounded-lg text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View Details</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Right Column: Recent Activity & Upcoming Interviews */}
        <div className="space-y-6">
          {/* Recent Activity (from application_status_history) */}
          <section
            aria-label="Recent status activity"
            className="rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-violet-300" />
                <h2 className="text-base font-semibold text-white">
                  Recent Activity
                </h2>
              </div>
              <span className="text-[11px] text-slate-400">Status updates</span>
            </div>

            <div className="p-5">
              {initialActivityError ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{initialActivityError}</span>
                </div>
              ) : initialRecentActivity.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#080D1B]/40 px-4 py-7 text-center">
                  <History className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-2.5 text-xs font-medium text-slate-200">
                    No status activity yet
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Move an application on the Kanban board or update its status
                    to see real-time history here.
                  </p>
                </div>
              ) : (
                <ul className="space-y-4">
                  {initialRecentActivity.slice(0, 5).map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-white/[0.06] bg-[#0B1122]/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-white">
                          {item.company_name}
                        </p>
                        <time
                          dateTime={item.changed_at}
                          className="shrink-0 text-[11px] text-slate-400"
                        >
                          {formatActivityTimestamp(item.changed_at)}
                        </time>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={item.old_status} />
                        <ArrowRight className="h-3 w-3 text-slate-500" />
                        <StatusBadge status={item.new_status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Upcoming Interviews & Reminders */}
          <section
            aria-label="Upcoming interviews and reminders"
            className="rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-blue-300" />
                <h2 className="text-base font-semibold text-white">
                  Upcoming Interviews &amp; Deadlines
                </h2>
              </div>
              <Link
                href="/reminders"
                className="text-xs font-medium text-blue-300 hover:text-blue-200"
              >
                Reminder Center
              </Link>
            </div>

            <div className="p-5">
              {initialUpcomingReminders.length > 0 ? (
                <ul className="space-y-3">
                  {initialUpcomingReminders.slice(0, 4).map((rem) => (
                    <li
                      key={rem.id}
                      className="rounded-xl border border-white/[0.06] bg-[#0B1122]/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-white">
                          {rem.title}
                        </p>
                        <span className="shrink-0 rounded-full border border-blue-400/25 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium capitalize text-blue-300">
                          {rem.reminder_type.replace("_", " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatActivityTimestamp(rem.due_at)}
                        {rem.company_name ? ` • ${rem.company_name}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#080D1B]/40 px-4 py-6 text-center">
                  <CalendarClock className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-2.5 text-xs font-medium text-slate-200">
                    No scheduled interviews or deadlines yet
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {stats.interview > 0
                      ? `You currently have ${stats.interview} ${stats.interview === 1 ? "application" : "applications"} in the Interview stage. Schedule interview or follow-up reminders in the Reminder Center.`
                      : "Schedule interview dates, assessment deadlines, and follow-ups in the Reminder Center."}
                  </p>
                  <div className="mt-3 flex items-center justify-center gap-3">
                    <Link
                      href="/reminders"
                      className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-violet-200"
                    >
                      <span>Schedule Reminder</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href="/applications"
                      className="text-xs font-medium text-slate-400 hover:text-slate-200"
                    >
                      Applications
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* 9. Bottom Career Motivation Section */}
      <section aria-label="Career motivation">
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.09] bg-gradient-to-r from-[#0B1224]/75 via-[#121B36]/75 to-[#1A1638]/75 px-6 py-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-white">
                Every application is a step closer to your next opportunity.
              </p>
              <p className="text-xs text-slate-400">
                Keep your pipeline organized and follow up consistently.
              </p>
            </div>
          </div>

          <Link
            href="/kanban"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1] hover:text-white"
          >
            <Columns3 className="h-3.5 w-3.5 text-violet-300" />
            <span>Review Pipeline</span>
          </Link>
        </div>
      </section>

      <ApplicationDetailsModal
        application={viewingApp}
        onClose={() => setViewingApp(null)}
      />

      <ApplicationFormModal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSuccess={handleCreated}
      />
    </div>
  );
}
