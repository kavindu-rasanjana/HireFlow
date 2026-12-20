import Link from "next/link";
import {
  BarChart3,
  Columns3,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const AUTH_HIGHLIGHTS = [
  {
    icon: Columns3,
    title: "Pipeline & Kanban",
    description:
      "Track applications from Applied to Offer with full PostgreSQL status history.",
  },
  {
    icon: Mail,
    title: "Gmail Sync & Replies",
    description:
      "Detect CV application emails and incoming company replies across connected accounts.",
  },
  {
    icon: BarChart3,
    title: "Search, Dedupe & Analytics",
    description:
      "Discover jobs, prevent duplicate submissions, and visualize response conversion.",
  },
] as const;

export function HireFlowAuthBrandHeader({
  centered = false,
}: {
  centered?: boolean;
}) {
  return (
    <div
      className={
        centered ? "flex flex-col items-center text-center" : "flex flex-col"
      }
    >
      <Link
        href="/"
        className="inline-flex items-center gap-3 focus:outline-none"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-purple-600 to-blue-500 shadow-lg shadow-violet-950/60 ring-1 ring-white/15">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div className="text-left">
          <span className="block text-lg font-bold tracking-tight text-white">
            HireFlow
          </span>
          <span className="block text-[11px] font-medium text-slate-400">
            Job Application Platform
          </span>
        </div>
      </Link>
    </div>
  );
}

export function HireFlowAuthShowcase() {
  return (
    <div className="hidden flex-col justify-between space-y-8 lg:flex">
      <div className="space-y-6">
        <HireFlowAuthBrandHeader />

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200">
            <ShieldCheck className="h-3.5 w-3.5 text-violet-300" />
            <span>Career Pipeline &amp; Gmail Workspace</span>
          </div>

          <h1 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            Every application, interview, and reply in one focused workspace.
          </h1>

          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Manage job discoveries, track application stages, prevent duplicate
            submissions, and monitor company responses without messy
            spreadsheets.
          </p>
        </div>

        <div className="space-y-3 pt-2">
          {AUTH_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/[0.08] bg-[#0B1224]/55 p-4 backdrop-blur-md"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    {item.title}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Protected by Supabase Auth &amp; PostgreSQL Row Level Security.
      </p>
    </div>
  );
}
