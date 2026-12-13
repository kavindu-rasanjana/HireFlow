"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, PieChart as PieChartIcon, TrendingUp } from "lucide-react";
import {
  computeApplicationStats,
  computeMonthlyApplicationActivity,
  type Application,
  type ApplicationStatus,
} from "@/lib/applications/types";

interface ApplicationAnalyticsProps {
  applications: Application[];
}

const STATUS_CHART_COLORS: Record<ApplicationStatus, string> = {
  Applied: "#3B82F6",
  Screening: "#F59E0B",
  Interview: "#8B5CF6",
  Offer: "#10B981",
  Rejected: "#F43F5E",
};

function formatPercent(numerator: number, denominator: number): string {
  if (denominator <= 0) return "—";
  return `${Math.round((numerator / denominator) * 100)}%`;
}

export function ApplicationAnalytics({
  applications,
}: ApplicationAnalyticsProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const stats = useMemo(
    () => computeApplicationStats(applications),
    [applications],
  );

  const statusData = useMemo(
    () =>
      [
        { name: "Applied", value: stats.applied, color: STATUS_CHART_COLORS.Applied },
        {
          name: "Screening",
          value: stats.screening,
          color: STATUS_CHART_COLORS.Screening,
        },
        {
          name: "Interview",
          value: stats.interview,
          color: STATUS_CHART_COLORS.Interview,
        },
        { name: "Offer", value: stats.offer, color: STATUS_CHART_COLORS.Offer },
        {
          name: "Rejected",
          value: stats.rejected,
          color: STATUS_CHART_COLORS.Rejected,
        },
      ].filter((item) => item.value > 0),
    [stats],
  );

  const monthlyData = useMemo(
    () => computeMonthlyApplicationActivity(applications),
    [applications],
  );

  const respondedCount = stats.screening + stats.interview + stats.offer;
  const interviewStageCount = stats.interview + stats.offer;

  return (
    <section
      id="analytics"
      aria-label="Application analytics"
      className="space-y-4"
    >
      {/* Conversion Summary Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Pipeline Progression
            </span>
            <TrendingUp className="h-4 w-4 text-blue-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {formatPercent(respondedCount, stats.total)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats.total > 0
              ? `${respondedCount} of ${stats.total} reached Screening, Interview, or Offer`
              : "Add applications to measure progression"}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Interview Conversion
            </span>
            <TrendingUp className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {formatPercent(interviewStageCount, stats.total)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats.total > 0
              ? `${interviewStageCount} of ${stats.total} reached Interview or Offer`
              : "No interview conversion data yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Offer Rate
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {formatPercent(stats.offer, stats.total)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {stats.total > 0
              ? `${stats.offer} of ${stats.total} applications resulted in offers`
              : "No offer data yet"}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Donut Chart: Status Distribution */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Status Distribution
              </h2>
              <p className="text-xs text-slate-400">
                Current breakdown across your hiring pipeline
              </p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <PieChartIcon className="h-4 w-4" />
            </div>
          </div>

          {stats.total === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#080D1B]/40 text-center">
              <PieChartIcon className="h-7 w-7 text-slate-500" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                No status data yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-400">
                Your pipeline distribution will appear here once you add your
                first application.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="relative h-56 w-full">
                {mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={84}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {statusData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0B1122",
                          border: "1px solid rgba(255,255,255,0.12)",
                          borderRadius: "10px",
                          color: "#F8FAFC",
                          fontSize: "12px",
                        }}
                        itemStyle={{ color: "#F8FAFC" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full w-full animate-pulse rounded-full bg-white/[0.04]" />
                )}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-white">
                    {stats.total}
                  </span>
                  <span className="text-[11px] uppercase tracking-wider text-slate-400">
                    Total
                  </span>
                </div>
              </div>

              <ul className="space-y-2.5">
                {(
                  [
                    ["Applied", stats.applied, STATUS_CHART_COLORS.Applied],
                    [
                      "Screening",
                      stats.screening,
                      STATUS_CHART_COLORS.Screening,
                    ],
                    [
                      "Interview",
                      stats.interview,
                      STATUS_CHART_COLORS.Interview,
                    ],
                    ["Offer", stats.offer, STATUS_CHART_COLORS.Offer],
                    ["Rejected", stats.rejected, STATUS_CHART_COLORS.Rejected],
                  ] as const
                ).map(([label, count, color]) => (
                  <li
                    key={label}
                    className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-300">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {label}
                    </span>
                    <span className="font-semibold text-white">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Bar Chart: Monthly Application Activity */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Monthly Application Activity
              </h2>
              <p className="text-xs text-slate-400">
                Volume of applications submitted by month
              </p>
            </div>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300">
              <BarChart3 className="h-4 w-4" />
            </div>
          </div>

          {monthlyData.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#080D1B]/40 text-center">
              <BarChart3 className="h-7 w-7 text-slate-500" />
              <p className="mt-3 text-sm font-medium text-slate-200">
                No monthly activity yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-400">
                Monthly application trends will populate automatically as you log
                applications.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="monthlyBarGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#8B5CF6" />
                        <stop offset="100%" stopColor="#3B82F6" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.12)"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94A3B8", fontSize: 12 }}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94A3B8", fontSize: 12 }}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(139, 92, 246, 0.08)" }}
                      contentStyle={{
                        backgroundColor: "#0B1122",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "10px",
                        color: "#F8FAFC",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="applications"
                      name="Applications"
                      fill="url(#monthlyBarGrad)"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full animate-pulse rounded-xl bg-white/[0.04]" />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
