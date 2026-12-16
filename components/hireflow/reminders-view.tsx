"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  deleteReminderAction,
  toggleReminderCompleteAction,
  upsertNotificationPreferencesAction,
} from "@/lib/reminders/actions";
import {
  REMINDER_TYPE_LABELS,
  type NotificationPreferences,
  type Reminder,
} from "@/lib/reminders/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReminderFormModal } from "./reminder-form-modal";

interface RemindersViewProps {
  initialReminders: Reminder[];
  initialPreferences: NotificationPreferences;
  initialNowIso: string;
  applications: { id: string; company_name: string; job_title: string }[];
  savedJobs: { id: string; company_name: string; job_title: string }[];
  initialError: string | null;
}

type ReminderTab = "upcoming" | "overdue" | "completed";

function formatDueAt(timestamp: string): string {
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

export function RemindersView({
  initialReminders,
  initialPreferences,
  initialNowIso,
  applications,
  savedJobs,
  initialError,
}: RemindersViewProps) {
  const router = useRouter();
  const [reminders, setReminders] = useState<Reminder[]>(initialReminders);
  const [activeTab, setActiveTab] = useState<ReminderTab>("upcoming");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(initialNowIso).getTime(),
  );

  const [prefs, setPrefs] =
    useState<NotificationPreferences>(initialPreferences);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, [reminders]);

  const { overdue, upcoming, completed } = useMemo(() => {
    const overdueList: Reminder[] = [];
    const upcomingList: Reminder[] = [];
    const completedList: Reminder[] = [];

    for (const r of reminders) {
      if (r.is_completed) {
        completedList.push(r);
      } else if (new Date(r.due_at).getTime() < nowMs) {
        overdueList.push(r);
      } else {
        upcomingList.push(r);
      }
    }

    return {
      overdue: overdueList,
      upcoming: upcomingList,
      completed: completedList,
    };
  }, [reminders, nowMs]);

  const displayedReminders =
    activeTab === "overdue"
      ? overdue
      : activeTab === "completed"
        ? completed
        : upcoming;

  const handleToggle = async (reminder: Reminder) => {
    setBusyId(reminder.id);
    setFeedback(null);
    try {
      const res = await toggleReminderCompleteAction(
        reminder.id,
        !reminder.is_completed,
      );
      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Failed to update reminder.",
        });
        return;
      }
      setReminders((prev) =>
        prev.map((item) => (item.id === reminder.id ? res.data! : item)),
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await deleteReminderAction(id);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Failed to delete reminder.",
        });
        return;
      }
      setReminders((prev) => prev.filter((item) => item.id !== id));
      setFeedback({ type: "success", text: "Reminder deleted." });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setFeedback(null);
    try {
      const res = await upsertNotificationPreferencesAction(prefs);
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Could not save preferences.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: res.message ?? "Notification preferences saved.",
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Reminder Center
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Stay ahead of application deadlines, follow-ups, interviews, and
            assessments.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditingReminder(null);
            setIsFormOpen(true);
          }}
          className="bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
        >
          <Plus className="h-4 w-4" />
          <span>Add Reminder</span>
        </Button>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Reminders List */}
        <div className="space-y-4 lg:col-span-2">
          {/* Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["upcoming", "Upcoming", upcoming.length],
                ["overdue", "Overdue", overdue.length],
                ["completed", "Completed", completed.length],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  activeTab === key
                    ? "bg-violet-600 text-white shadow-md"
                    : "border border-white/[0.08] bg-[#0B1224]/65 text-slate-300 hover:bg-white/[0.06]"
                }`}
              >
                <span>{label}</span>
                <span className="rounded-full bg-black/25 px-2 py-0.5 text-[11px]">
                  {count}
                </span>
              </button>
            ))}
          </div>

          {displayedReminders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 px-6 py-14 text-center backdrop-blur-xl">
              <Bell className="h-8 w-8 text-slate-500" />
              <h2 className="mt-3 text-base font-semibold text-white">
                No {activeTab} reminders
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Schedule reminders for application deadlines, HR follow-ups,
                interviews, or technical assessments.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingReminder(null);
                  setIsFormOpen(true);
                }}
                className="mt-4 bg-violet-600 text-white hover:bg-violet-500"
              >
                <Plus className="h-4 w-4" />
                <span>Schedule Reminder</span>
              </Button>
            </div>
          ) : (
            <ul className="space-y-3">
              {displayedReminders.map((rem) => {
                const isOverdue =
                  !rem.is_completed && new Date(rem.due_at).getTime() < nowMs;
                return (
                  <li
                    key={rem.id}
                    className="flex flex-col gap-3 rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-4 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        disabled={busyId === rem.id}
                        onClick={() => handleToggle(rem)}
                        aria-label={
                          rem.is_completed
                            ? `Reopen ${rem.title}`
                            : `Complete ${rem.title}`
                        }
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          rem.is_completed
                            ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                            : "border-slate-500 hover:border-violet-400"
                        }`}
                      >
                        {rem.is_completed && (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              rem.is_completed
                                ? "text-slate-400 line-through"
                                : "text-white"
                            }`}
                          >
                            {rem.title}
                          </span>
                          <span className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-300">
                            {REMINDER_TYPE_LABELS[rem.reminder_type]}
                          </span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 text-xs ${
                            isOverdue ? "text-rose-300" : "text-slate-400"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>{formatDueAt(rem.due_at)}</span>
                          {isOverdue && (
                            <span className="font-semibold text-rose-400">
                              • Overdue
                            </span>
                          )}
                        </div>
                        {rem.notes && (
                          <p className="text-xs text-slate-400">{rem.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 self-end sm:self-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === rem.id}
                        onClick={() => {
                          setEditingReminder(rem);
                          setIsFormOpen(true);
                        }}
                        aria-label={`Edit ${rem.title}`}
                        className="text-slate-400 hover:bg-white/[0.06] hover:text-violet-300"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === rem.id}
                        onClick={() => handleDelete(rem.id)}
                        aria-label={`Delete ${rem.title}`}
                        className="text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Notification Preferences */}
        <section className="h-fit rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
          <div className="flex items-center gap-2.5 border-b border-white/[0.07] pb-4">
            <Settings2 className="h-4 w-4 text-violet-300" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Notification Preferences
              </h2>
              <p className="text-xs text-slate-400">
                Customize reminder defaults
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePrefs} className="mt-5 space-y-4">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#080D1B]/60 p-3 text-sm">
              <span className="flex items-center gap-2 text-slate-200">
                <BellRing className="h-4 w-4 text-violet-300" />
                In-app reminders
              </span>
              <input
                type="checkbox"
                checked={prefs.in_app_enabled}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, in_app_enabled: e.target.checked }))
                }
                className="h-4 w-4 accent-violet-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#080D1B]/60 p-3 text-sm">
              <div>
                <p className="text-slate-200">Email digest opt-in</p>
                <p className="text-[11px] text-slate-400">
                  Saved for future scheduled email digests
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.email_digest_enabled}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    email_digest_enabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-violet-500"
              />
            </label>

            <div className="space-y-1.5">
              <Label htmlFor="deadline_lead_hours">
                Deadline lead time (hours)
              </Label>
              <Input
                id="deadline_lead_hours"
                type="number"
                min={1}
                max={336}
                value={prefs.deadline_lead_hours}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    deadline_lead_hours: Number(e.target.value) || 48,
                  }))
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="follow_up_default_days">
                Default follow-up interval (days)
              </Label>
              <Input
                id="follow_up_default_days"
                type="number"
                min={1}
                max={60}
                value={prefs.follow_up_default_days}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    follow_up_default_days: Number(e.target.value) || 7,
                  }))
                }
              />
            </div>

            <Button
              type="submit"
              disabled={savingPrefs}
              className="w-full bg-violet-600 text-white hover:bg-violet-500"
            >
              {savingPrefs ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Preferences</span>
              )}
            </Button>
          </form>
        </section>
      </div>

      <ReminderFormModal
        open={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingReminder(null);
        }}
        reminder={editingReminder}
        applications={applications}
        savedJobs={savedJobs}
        onSuccess={(saved, message) => {
          setReminders((prev) => {
            const exists = prev.some((item) => item.id === saved.id);
            if (exists) {
              return prev.map((item) => (item.id === saved.id ? saved : item));
            }
            return [saved, ...prev];
          });
          setFeedback({ type: "success", text: message });
          router.refresh();
        }}
      />
    </div>
  );
}
