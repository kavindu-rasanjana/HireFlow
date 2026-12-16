"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BellPlus,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { Application, ApplicationFormValues } from "@/lib/applications/types";
import {
  removeSavedJobAction,
  updateSavedJobNotesAction,
  type SavedJob,
} from "@/lib/saved-jobs/actions";
import { Button } from "@/components/ui/button";
import { ApplicationFormModal } from "./application-form-modal";
import { ReminderFormModal } from "./reminder-form-modal";

interface SavedJobsViewProps {
  initialSavedJobs: SavedJob[];
  initialError: string | null;
}

function formatDate(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function SavedJobsView({
  initialSavedJobs,
  initialError,
}: SavedJobsViewProps) {
  const router = useRouter();
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>(initialSavedJobs);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotesId, setSavingNotesId] = useState<string | null>(null);

  const [trackPrefill, setTrackPrefill] =
    useState<Partial<ApplicationFormValues> | null>(null);
  const [isTrackOpen, setIsTrackOpen] = useState(false);
  const [reminderPrefill, setReminderPrefill] = useState<{
    reminder_type: "deadline";
    title: string;
    due_at?: string;
    saved_job_id: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleRemove = async (job: SavedJob) => {
    setRemovingId(job.id);
    setFeedback(null);
    try {
      const res = await removeSavedJobAction(job.id);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Could not remove saved job.",
        });
        return;
      }
      setSavedJobs((prev) => prev.filter((item) => item.id !== job.id));
      setFeedback({
        type: "success",
        text: `Removed ${job.job_title} at ${job.company_name} from Saved Jobs.`,
      });
      router.refresh();
    } finally {
      setRemovingId(null);
    }
  };

  const handleStartEditNotes = (job: SavedJob) => {
    setEditingNotesId(job.id);
    setNotesDraft(job.notes ?? "");
    setFeedback(null);
  };

  const handleSaveNotes = async (jobId: string) => {
    setSavingNotesId(jobId);
    setFeedback(null);
    try {
      const res = await updateSavedJobNotesAction(jobId, notesDraft);
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Could not update saved job notes.",
        });
        return;
      }
      setSavedJobs((prev) =>
        prev.map((item) => (item.id === jobId ? res.data! : item)),
      );
      setEditingNotesId(null);
      setFeedback({
        type: "success",
        text: res.message ?? "Saved job notes updated.",
      });
      router.refresh();
    } finally {
      setSavingNotesId(null);
    }
  };

  const handleTrackApplication = (job: SavedJob) => {
    setTrackPrefill({
      company_name: job.company_name,
      job_title: job.job_title,
      location: job.location ?? "",
      job_url: job.source_url ?? "",
      salary: job.salary_text ?? "",
      source_name: job.source_name,
      job_listing_id: job.job_listing_id ?? "",
      notes: job.notes ?? "",
    });
    setIsTrackOpen(true);
  };

  const handleApplicationCreated = (_app: Application, message: string) => {
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Saved Jobs
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Bookmarked opportunities ready for deadline tracking or application
            submission.
          </p>
        </div>

        <Link
          href="/jobs"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-sm font-medium text-white shadow-lg transition-all hover:from-violet-500 hover:to-blue-500"
        >
          <Compass className="h-4 w-4" />
          <span>Discover Jobs</span>
        </Link>
      </div>

      {initialError && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-950/35 p-4 text-sm text-amber-200 backdrop-blur-xl">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <span>{initialError}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-xl ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-950/35 text-emerald-200"
              : "border-rose-500/30 bg-rose-950/35 text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {savedJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 px-6 py-16 text-center shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
            <Bookmark className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            No saved jobs yet
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-400">
            Browse opportunities on Job Discovery or import a listing from
            LinkedIn, TopJobs, or company career sites to keep track of
            deadlines before applying.
          </p>
          <Link
            href="/jobs"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
          >
            <Compass className="h-4 w-4" />
            <span>Browse Jobs</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {savedJobs.map((job) => {
            const isEditingNotes = editingNotesId === job.id;
            const isSavingNotes = savingNotesId === job.id;

            return (
              <div
                key={job.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-colors hover:border-violet-400/35"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-flex items-center rounded-full border border-blue-400/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-300">
                        {job.source_name}
                      </span>
                      <h2 className="mt-2 truncate text-base font-semibold text-white">
                        {job.job_title}
                      </h2>
                      <p className="text-sm font-medium text-violet-300">
                        {job.company_name}
                      </p>
                    </div>

                    {job.source_url && (
                      <a
                        href={job.source_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${job.job_title} on ${job.source_name}`}
                        className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-slate-300 hover:border-violet-400/40 hover:text-white"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                    {job.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {job.location}
                      </span>
                    )}
                    {job.salary_text && <span>{job.salary_text}</span>}
                    {job.closing_at && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Clock className="h-3.5 w-3.5" />
                        Closes {formatDate(job.closing_at)}
                      </span>
                    )}
                  </div>

                  {/* Notes & Inline Editor */}
                  {isEditingNotes ? (
                    <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#080D1B]/70 p-3">
                      <textarea
                        rows={2}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        disabled={isSavingNotes}
                        placeholder="Add preparation notes, deadline details, or referral contacts..."
                        className="w-full rounded-md border border-input bg-transparent px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isSavingNotes}
                          onClick={() => setEditingNotesId(null)}
                          className="h-7 px-2.5 text-xs"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isSavingNotes}
                          onClick={() => handleSaveNotes(job.id)}
                          className="h-7 bg-violet-600 px-2.5 text-xs text-white hover:bg-violet-500"
                        >
                          {isSavingNotes ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Save Notes</span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#080D1B]/45 px-3 py-2">
                      <p className="text-xs text-slate-300">
                        {job.notes ? (
                          job.notes
                        ) : (
                          <span className="italic text-slate-500">
                            No notes added yet.
                          </span>
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleStartEditNotes(job)}
                        aria-label={`Edit notes for ${job.job_title}`}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-white/[0.06] hover:text-violet-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleTrackApplication(job)}
                      className="bg-violet-600 text-white hover:bg-violet-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Track Application</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setReminderPrefill({
                          reminder_type: "deadline",
                          title: `Apply to ${job.company_name} (${job.job_title})`,
                          due_at: job.closing_at ?? undefined,
                          saved_job_id: job.id,
                        })
                      }
                    >
                      <BellPlus className="h-3.5 w-3.5" />
                      <span>Deadline Reminder</span>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={removingId === job.id}
                    onClick={() => handleRemove(job)}
                    className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Unsave</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ApplicationFormModal
        open={isTrackOpen}
        onClose={() => {
          setIsTrackOpen(false);
          setTrackPrefill(null);
        }}
        prefill={trackPrefill}
        onSuccess={handleApplicationCreated}
      />

      <ReminderFormModal
        open={Boolean(reminderPrefill)}
        onClose={() => setReminderPrefill(null)}
        prefill={reminderPrefill}
        onSuccess={(_reminder, message) => {
          setFeedback({ type: "success", text: message });
          router.refresh();
        }}
      />
    </div>
  );
}
