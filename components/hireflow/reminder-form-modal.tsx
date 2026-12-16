"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Bell, Loader2, X } from "lucide-react";
import {
  createReminderAction,
  updateReminderAction,
} from "@/lib/reminders/actions";
import {
  REMINDER_TYPES,
  REMINDER_TYPE_LABELS,
  type Reminder,
  type ReminderType,
} from "@/lib/reminders/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ReminderFormModalProps {
  open: boolean;
  onClose: () => void;
  reminder?: Reminder | null;
  prefill?: {
    reminder_type?: ReminderType;
    title?: string;
    due_at?: string;
    application_id?: string | null;
    saved_job_id?: string | null;
    notes?: string;
  } | null;
  applications?: { id: string; company_name: string; job_title: string }[];
  savedJobs?: { id: string; company_name: string; job_title: string }[];
  onSuccess: (reminder: Reminder, message: string) => void;
}

function toDatetimeLocalValue(isoOrDate?: string): string {
  if (isoOrDate) {
    const parsed = new Date(isoOrDate);
    if (!Number.isNaN(parsed.getTime())) {
      const local = new Date(
        parsed.getTime() - parsed.getTimezoneOffset() * 60000,
      );
      return local.toISOString().slice(0, 16);
    }
  }
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const local = new Date(
    tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000,
  );
  return local.toISOString().slice(0, 16);
}

export function ReminderFormModal({
  open,
  onClose,
  reminder,
  prefill,
  applications = [],
  savedJobs = [],
  onSuccess,
}: ReminderFormModalProps) {
  const isEditing = Boolean(reminder);
  const [reminderType, setReminderType] = useState<ReminderType>(
    reminder?.reminder_type ?? prefill?.reminder_type ?? "follow_up",
  );
  const [title, setTitle] = useState(reminder?.title ?? prefill?.title ?? "");
  const [dueAt, setDueAt] = useState(() =>
    toDatetimeLocalValue(reminder?.due_at ?? prefill?.due_at),
  );
  const [applicationId, setApplicationId] = useState(
    reminder?.application_id ?? prefill?.application_id ?? "",
  );
  const [savedJobId, setSavedJobId] = useState(
    reminder?.saved_job_id ?? prefill?.saved_job_id ?? "",
  );
  const [notes, setNotes] = useState(reminder?.notes ?? prefill?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setReminderType(
        reminder?.reminder_type ?? prefill?.reminder_type ?? "follow_up",
      );
      setTitle(reminder?.title ?? prefill?.title ?? "");
      setDueAt(toDatetimeLocalValue(reminder?.due_at ?? prefill?.due_at));
      setApplicationId(
        reminder?.application_id ?? prefill?.application_id ?? "",
      );
      setSavedJobId(reminder?.saved_job_id ?? prefill?.saved_job_id ?? "");
      setNotes(reminder?.notes ?? prefill?.notes ?? "");
      setError(null);
      setIsSubmitting(false);
    }
  }, [open, reminder, prefill]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Reminder title is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        reminder_type: reminderType,
        title,
        due_at: dueAt,
        application_id: applicationId || null,
        saved_job_id: savedJobId || null,
        notes: notes || null,
      };

      const result = reminder
        ? await updateReminderAction(reminder.id, payload)
        : await createReminderAction(payload);

      if (!result.ok || !result.data) {
        setError(result.error ?? "Could not save reminder.");
        return;
      }

      onSuccess(
        result.data,
        result.message ??
          (isEditing ? "Reminder updated." : "Reminder created."),
      );
      onClose();
    } catch {
      setError("Failed to save reminder. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={() => !isSubmitting && onClose()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#0B1224] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="reminder-modal-title"
                className="text-base font-semibold text-white"
              >
                {isEditing ? "Edit Reminder" : "Schedule Reminder"}
              </h2>
              <p className="text-xs text-slate-400">
                Deadlines, follow-ups, interviews, or assessments
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close reminder modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-950/40 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reminder_type">Reminder Type</Label>
              <select
                id="reminder_type"
                value={reminderType}
                onChange={(e) =>
                  setReminderType(e.target.value as ReminderType)
                }
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 py-1 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {REMINDER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {REMINDER_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reminder_due_at">Due Date &amp; Time</Label>
              <Input
                id="reminder_due_at"
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reminder_title">Title</Label>
            <Input
              id="reminder_title"
              placeholder="e.g. Technical interview with Stripe / Follow up with HR"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          {applications.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="reminder_app">
                Link to Application (optional)
              </Label>
              <select
                id="reminder_app"
                value={applicationId}
                onChange={(e) => setApplicationId(e.target.value)}
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 py-1 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">None</option>
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.company_name} — {app.job_title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {savedJobs.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="reminder_saved_job">
                Link to Saved Job (optional)
              </Label>
              <select
                id="reminder_saved_job"
                value={savedJobId}
                onChange={(e) => setSavedJobId(e.target.value)}
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 py-1 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">None</option>
                {savedJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.company_name} — {job.job_title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reminder_notes">Notes (optional)</Label>
            <textarea
              id="reminder_notes"
              rows={2}
              placeholder="Meeting link, assessment instructions, follow-up talking points..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isSubmitting}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-white/[0.08] pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{isEditing ? "Save Changes" : "Save Reminder"}</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
