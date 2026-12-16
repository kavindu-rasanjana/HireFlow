"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  DollarSign,
  ExternalLink,
  FileText,
  Globe,
  History,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  RefreshCw,
  X,
} from "lucide-react";
import { getApplicationStatusHistoryAction } from "@/lib/applications/actions";
import {
  APPLICATION_METHOD_LABELS,
  type Application,
  type ApplicationStatusHistoryItem,
} from "@/lib/applications/types";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "./status-badge";

interface ApplicationDetailsModalProps {
  application: Application | null;
  onClose: () => void;
  onEdit?: (application: Application) => void;
}

function formatAppliedDate(dateStr: string): string {
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatChangedAt(timestamp: string): string {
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

export function ApplicationDetailsModal({
  application,
  onClose,
  onEdit,
}: ApplicationDetailsModalProps) {
  const [history, setHistory] = useState<ApplicationStatusHistoryItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadHistory = useCallback(async (applicationId: string) => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const result = await getApplicationStatusHistoryAction(applicationId);
      if (!result.ok || !result.data) {
        setHistoryError(result.error ?? "Failed to load status history.");
        setHistory([]);
        return;
      }
      setHistory(result.data);
    } catch {
      setHistoryError("Something went wrong while loading status history.");
      setHistory([]);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (application) {
      loadHistory(application.id);
    } else {
      setHistory([]);
      setHistoryError(null);
      setIsLoadingHistory(false);
    }
  }, [application, loadHistory]);

  if (!application) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="application-details-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="application-details-title"
                className="truncate text-lg font-bold text-slate-900 dark:text-white sm:text-xl"
              >
                {application.job_title}
              </h2>
              <StatusBadge status={application.status} />
            </div>
            <p className="flex items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400">
              <Building2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{application.company_name}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close application details"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Application Details Grid */}
          <section aria-label="Application overview">
            <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5" />
                  Location
                </dt>
                <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {application.location || (
                    <span className="text-slate-400">Not specified</span>
                  )}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <DollarSign className="h-3.5 w-3.5" />
                  Salary
                </dt>
                <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {application.salary || (
                    <span className="text-slate-400">Not specified</span>
                  )}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5" />
                  Applied Date
                </dt>
                <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {formatAppliedDate(application.applied_date)}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Job URL
                </dt>
                <dd className="truncate text-sm font-medium">
                  {application.job_url ? (
                    <a
                      href={application.job_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 underline underline-offset-2 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                    >
                      <span className="truncate">Open job posting</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-slate-400">Not specified</span>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          {/* Method & Email Tracking Details */}
          {(application.application_method ||
            application.source_name ||
            application.recipient_email ||
            application.email_subject ||
            application.cv_version ||
            application.follow_up_date) && (
            <section
              aria-label="Submission details"
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {application.application_method === "email" ? (
                  <Mail className="h-3.5 w-3.5 text-violet-400" />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-blue-400" />
                )}
                Submission &amp; Email Tracking
              </h3>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                {application.application_method && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">
                      Method
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {APPLICATION_METHOD_LABELS[application.application_method]}
                    </dd>
                  </div>
                )}
                {application.source_name && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">
                      Source
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {application.source_name}
                    </dd>
                  </div>
                )}
                {application.recipient_email && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">
                      Recipient Email
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {application.recipient_email}
                    </dd>
                  </div>
                )}
                {application.cv_version && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">
                      CV Version
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {application.cv_version}
                    </dd>
                  </div>
                )}
                {application.email_subject && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">
                      Email Subject
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {application.email_subject}
                    </dd>
                  </div>
                )}
                {application.follow_up_date && (
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">
                      Follow-up Date
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {formatAppliedDate(application.follow_up_date)}
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          {/* Notes */}
          <section aria-label="Application notes" className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Notes
            </h3>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
              {application.notes ? (
                <p className="whitespace-pre-wrap leading-relaxed">
                  {application.notes}
                </p>
              ) : (
                <p className="italic text-slate-400">
                  No notes added for this application yet.
                </p>
              )}
            </div>
          </section>

          {/* Status History Timeline */}
          <section aria-label="Status history timeline" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Status History
              </h3>
              {history.length > 0 && (
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {history.length}{" "}
                  {history.length === 1 ? "change" : "changes"}
                </span>
              )}
            </div>

            {isLoadingHistory ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 py-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/30 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                <span>Loading status history...</span>
              </div>
            ) : historyError ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{historyError}</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => loadHistory(application.id)}
                  className="shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </Button>
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-8 text-center dark:border-slate-800 dark:bg-slate-950/30">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <Clock className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
                  No status changes recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  This application is currently in the{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {application.status}
                  </span>{" "}
                  stage. Future status updates will appear on this timeline
                  automatically.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/40 sm:p-5">
                <ol className="relative ml-2.5 border-l-2 border-indigo-100 pl-6 dark:border-indigo-950">
                  {history.map((item, idx) => (
                    <li
                      key={item.id}
                      className={
                        idx === history.length - 1 ? "relative" : "relative pb-6"
                      }
                    >
                      <span
                        className="absolute -left-[31px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-indigo-600 ring-2 ring-indigo-100 dark:border-slate-900 dark:ring-indigo-950"
                        aria-hidden="true"
                      />

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={item.old_status} />
                          <ArrowRight
                            className="h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                          />
                          <StatusBadge status={item.new_status} />
                        </div>

                        <time
                          dateTime={item.changed_at}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
                        >
                          <Clock className="h-3 w-3 shrink-0" />
                          {formatChangedAt(item.changed_at)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          {onEdit && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const target = application;
                onClose();
                onEdit(target);
              }}
            >
              <Pencil className="h-4 w-4" />
              <span>Edit Application</span>
            </Button>
          )}
          <Button
            type="button"
            onClick={onClose}
            className="bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
