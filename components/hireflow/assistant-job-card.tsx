"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  Paperclip,
  Plus,
  Wallet,
} from "lucide-react";
import { createApplicationAction } from "@/lib/applications/actions";
import { getTodayDateString } from "@/lib/applications/types";
import { saveJobAction } from "@/lib/saved-jobs/actions";
import type { ApplicationEmailDraft, AssistantJobResult } from "@/lib/ai/types";
import { cn } from "@/lib/utils";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function scoreTone(score: number): { bar: string; text: string } {
  if (score >= 75) return { bar: "bg-emerald-500", text: "text-emerald-300" };
  if (score >= 50) return { bar: "bg-amber-500", text: "text-amber-300" };
  return { bar: "bg-rose-500", text: "text-rose-300" };
}

function SkillChips({
  skills,
  tone,
}: {
  skills: string[];
  tone: "neutral" | "good" | "missing";
}) {
  if (skills.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {skills.slice(0, 12).map((skill) => (
        <span
          key={skill}
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-medium",
            tone === "good" && "bg-emerald-500/15 text-emerald-300",
            tone === "missing" && "bg-rose-500/15 text-rose-300",
            tone === "neutral" && "bg-white/[0.07] text-slate-300",
          )}
        >
          {skill}
        </span>
      ))}
    </div>
  );
}

function EmailDraftSection({ draft }: { draft: ApplicationEmailDraft }) {
  const [to, setTo] = useState(draft.to ?? "");
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [copied, setCopied] = useState(false);

  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const mailtoUrl = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const field =
    "w-full rounded-md border border-white/[0.08] bg-[#070B19]/80 px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-violet-400/50";

  return (
    <div className="space-y-2 rounded-lg bg-white/[0.04] p-2.5">
      <p className="flex items-center gap-1.5 font-semibold text-white">
        <Mail className="h-3.5 w-3.5 text-violet-300" /> Application email
      </p>
      <label className="block space-y-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">To</span>
        <input
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder="hr@company.com"
          className={field}
        />
      </label>
      <label className="block space-y-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Subject</span>
        <input value={subject} onChange={(event) => setSubject(event.target.value)} className={field} />
      </label>
      <label className="block space-y-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Email (edit karanna puluwan)
        </span>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={12}
          className={cn(field, "resize-y leading-relaxed")}
        />
      </label>
      <p className="flex items-start gap-1 text-[11px] text-amber-300">
        <Paperclip className="mt-0.5 h-3 w-3 shrink-0" />
        Gmail eke CV PDF eka attach karanna amathaka karanna epa.
      </p>
      <div className="flex gap-2">
        <a
          href={gmailUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-2 py-2 font-medium text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Open in Gmail
        </a>
        <button
          type="button"
          onClick={() => void copy()}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] px-2.5 py-2 font-medium text-slate-200 hover:bg-white/[0.06]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
        <a
          href={mailtoUrl}
          title="Phone / computer eke email app eken"
          className="flex items-center justify-center rounded-lg border border-white/[0.12] px-2.5 py-2 text-slate-200 hover:bg-white/[0.06]"
        >
          <Mail className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}

export function AssistantJobCard({ job }: { job: AssistantJobResult }) {
  const { details, match } = job;
  const [busy, setBusy] = useState<"apply" | "save" | null>(null);
  const [done, setDone] = useState<{ kind: "apply" | "save"; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const company = details.company_name?.trim() ?? "";
  const title = details.job_title?.trim() ?? "";
  const canSubmit = Boolean(company && title);

  const notes = [
    details.summary,
    details.required_skills.length
      ? `Required: ${details.required_skills.join(", ")}`
      : "",
    details.closing_date ? `Closing: ${details.closing_date}` : "",
    match ? `CV match: ${match.score}%` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 2000);

  const addApplication = async () => {
    setBusy("apply");
    setError(null);
    const email = details.apply_email && EMAIL_RE.test(details.apply_email) ? details.apply_email : "";
    const result = await createApplicationAction({
      company_name: company.slice(0, 120),
      job_title: title.slice(0, 120),
      location: (details.location ?? "").slice(0, 120),
      job_url: details.job_url ?? "",
      salary: (details.salary ?? "").slice(0, 80),
      status: "Applied",
      applied_date: getTodayDateString(),
      notes,
      source_name: "Ask HireFlow",
      job_listing_id: "",
      application_method: email ? "email" : "website",
      recipient_email: email,
      email_subject: (job.email?.subject ?? "").slice(0, 200),
      cv_version: "",
      follow_up_date: "",
    });
    setBusy(null);
    if (result.ok) {
      setDone({ kind: "apply", text: "Applications walata add kala ✓" });
    } else {
      const fieldError = result.fieldErrors ? Object.values(result.fieldErrors)[0] : null;
      setError(fieldError || result.error || "Add karanna bari una.");
    }
  };

  const saveJob = async () => {
    setBusy("save");
    setError(null);
    const result = await saveJobAction({
      source_name: "Ask HireFlow",
      source_url: details.job_url,
      company_name: company,
      job_title: title,
      location: details.location,
      salary_text: details.salary,
      closing_at: details.closing_date ? `${details.closing_date}T23:59:00Z` : null,
      notes,
    });
    setBusy(null);
    if (result.ok) {
      setDone({ kind: "save", text: "Saved Jobs walata add kala ✓" });
    } else {
      setError(result.error || "Save karanna bari una.");
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-violet-500/25 bg-[#0B1226]/95 p-3 text-xs">
      <div>
        <p className="text-sm font-semibold text-white">{title || "Job title not found"}</p>
        <p className="text-slate-400">{company || "Company not found"}</p>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
          {details.location && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {details.location}
            </span>
          )}
          {details.salary && (
            <span className="flex items-center gap-1">
              <Wallet className="h-3 w-3" /> {details.salary}
            </span>
          )}
          {details.closing_date && (
            <span className="flex items-center gap-1 text-amber-300">
              <CalendarClock className="h-3 w-3" /> Closes {details.closing_date}
            </span>
          )}
        </div>
      </div>

      {details.summary && <p className="leading-relaxed text-slate-300">{details.summary}</p>}

      {details.required_skills.length > 0 && !match && (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Required skills
          </p>
          <SkillChips skills={details.required_skills} tone="neutral" />
        </div>
      )}

      {match && (
        <div className="space-y-2 rounded-lg bg-white/[0.04] p-2.5">
          {match.ats_score !== undefined && (
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
              <p className="font-semibold text-white">
                ATS score{" "}
                <span className="font-normal text-slate-500">(JD keywords in your CV)</span>
              </p>
              <p className={cn("text-base font-bold", scoreTone(match.ats_score).text)}>
                {match.ats_score}%
              </p>
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="font-semibold text-white">CV match</p>
            <p className={cn("text-base font-bold", scoreTone(match.score).text)}>
              {match.score}%
            </p>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={cn("h-full rounded-full", scoreTone(match.score).bar)}
              style={{ width: `${match.score}%` }}
            />
          </div>
          <p className="text-slate-300">{match.verdict}</p>
          {match.matched_skills.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                You have
              </p>
              <SkillChips skills={match.matched_skills} tone="good" />
            </div>
          )}
          {match.missing_skills.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Missing
              </p>
              <SkillChips skills={match.missing_skills} tone="missing" />
            </div>
          )}
          {match.tips.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                CV tips
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-slate-300">
                {match.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {job.email && <EmailDraftSection draft={job.email} />}

      {!job.hasCv && (
        <p className="text-[11px] text-slate-400">
          💡 Match score ekai application email ekai ganna{" "}
          <Link href="/profile#cv" className="text-violet-300 underline">
            Profile eke CV eka save karanna
          </Link>
          .
        </p>
      )}

      {done ? (
        <p className="flex items-center gap-1.5 font-medium text-emerald-300">
          <Check className="h-3.5 w-3.5" /> {done.text}{" "}
          <Link
            href={done.kind === "apply" ? "/applications" : "/saved-jobs"}
            className="text-violet-300 underline"
          >
            Open
          </Link>
        </p>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!canSubmit || busy !== null}
            onClick={() => void addApplication()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-2 py-2 font-medium text-white disabled:opacity-40"
          >
            {busy === "apply" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Apply kala - add
          </button>
          <button
            type="button"
            disabled={!canSubmit || busy !== null}
            onClick={() => void saveJob()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] px-2 py-2 font-medium text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
          >
            {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bookmark className="h-3.5 w-3.5" />}
            Save job
          </button>
        </div>
      )}
      {error && <p className="text-rose-300">{error}</p>}
    </div>
  );
}
