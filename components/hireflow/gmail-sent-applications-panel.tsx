"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  Inbox,
  Mail,
  MessageSquareReply,
  Paperclip,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  confirmSentMessageAction,
  dismissSentMessageAction,
} from "@/lib/gmail/actions";
import {
  EMAIL_RESPONSE_STATUS_LABELS,
  EMAIL_RESPONSE_STATUSES,
  GMAIL_SLOT_CONFIGS,
  REPLY_CATEGORY_LABELS,
  type EmailResponseStatus,
  type ReplyCategory,
  type SentApplicationImportStatus,
  type SentApplicationMessageItem,
} from "@/lib/gmail/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface GmailSentApplicationsPanelProps {
  messages: SentApplicationMessageItem[];
  onMessagesChange: (next: SentApplicationMessageItem[]) => void;
  migration004Ready: boolean;
  migration005Ready: boolean;
}

type StatusFilterValue = "all" | SentApplicationImportStatus;
type ResponseFilterValue = "all" | EmailResponseStatus;

function formatSentUtcDate(iso: string | null): string {
  if (!iso) return "Unknown date";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return `${new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

function getImportStatusBadge(status: SentApplicationImportStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "imported":
      return {
        label: "Imported",
        className:
          "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
      };
    case "needs_review":
      return {
        label: "Needs Review",
        className: "border-amber-500/30 bg-amber-500/15 text-amber-300",
      };
    case "duplicate_blocked":
      return {
        label: "Duplicate Blocked",
        className: "border-rose-500/30 bg-rose-500/15 text-rose-300",
      };
    case "dismissed":
      return {
        label: "Dismissed",
        className: "border-slate-500/30 bg-slate-500/15 text-slate-300",
      };
  }
}

function getResponseStatusBadge(status: EmailResponseStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "interview":
      return {
        label: EMAIL_RESPONSE_STATUS_LABELS.interview,
        className: "border-purple-400/35 bg-purple-500/20 text-purple-200",
      };
    case "rejected":
      return {
        label: EMAIL_RESPONSE_STATUS_LABELS.rejected,
        className: "border-rose-400/35 bg-rose-500/15 text-rose-200",
      };
    case "assessment":
      return {
        label: EMAIL_RESPONSE_STATUS_LABELS.assessment,
        className: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
      };
    case "reply_received":
      return {
        label: EMAIL_RESPONSE_STATUS_LABELS.reply_received,
        className: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
      };
    case "needs_review":
      return {
        label: EMAIL_RESPONSE_STATUS_LABELS.needs_review,
        className: "border-amber-400/35 bg-amber-500/15 text-amber-200",
      };
    default:
      return {
        label: EMAIL_RESPONSE_STATUS_LABELS.awaiting_reply,
        className: "border-blue-400/25 bg-blue-500/10 text-blue-200",
      };
  }
}

function getReplyCategoryBadgeClass(category: ReplyCategory): string {
  switch (category) {
    case "interview_invitation":
      return "border-purple-400/35 bg-purple-500/15 text-purple-200";
    case "rejection":
      return "border-rose-400/35 bg-rose-500/15 text-rose-200";
    case "assessment_invitation":
      return "border-cyan-400/35 bg-cyan-500/15 text-cyan-200";
    case "additional_info_requested":
      return "border-amber-400/35 bg-amber-500/15 text-amber-200";
    case "application_received":
      return "border-emerald-400/35 bg-emerald-500/15 text-emerald-200";
    case "automatic_reply":
    case "needs_review":
      return "border-slate-400/30 bg-slate-500/15 text-slate-300";
    default:
      return "border-blue-400/30 bg-blue-500/15 text-blue-200";
  }
}

function buildSafeGmailThreadUrl(
  gmailAddress: string,
  threadId: string,
): string {
  const email = encodeURIComponent(gmailAddress);
  const thread = encodeURIComponent(threadId);
  return `https://mail.google.com/mail/u/?authuser=${email}#all/${thread}`;
}

export function GmailSentApplicationsPanel({
  messages,
  onMessagesChange,
  migration004Ready,
  migration005Ready,
}: GmailSentApplicationsPanelProps) {
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("all");
  const [responseFilter, setResponseFilter] =
    useState<ResponseFilterValue>("all");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [draftCompany, setDraftCompany] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const knownAccounts = useMemo(() => {
    const set = new Set<string>(
      GMAIL_SLOT_CONFIGS.map((config) => config.targetEmail.toLowerCase()),
    );
    for (const msg of messages) {
      if (msg.gmail_address_snapshot) {
        set.add(msg.gmail_address_snapshot.toLowerCase());
      }
    }
    return Array.from(set);
  }, [messages]);

  const counts = useMemo(() => {
    let imported = 0;
    let needsReview = 0;
    let duplicateBlocked = 0;
    for (const msg of messages) {
      if (msg.import_status === "imported") imported += 1;
      else if (msg.import_status === "needs_review") needsReview += 1;
      else if (msg.import_status === "duplicate_blocked") duplicateBlocked += 1;
    }
    return {
      total: messages.length,
      imported,
      needsReview,
      duplicateBlocked,
    };
  }, [messages]);

  const filteredMessages = useMemo(() => {
    return messages.filter((msg) => {
      if (
        accountFilter !== "all" &&
        msg.gmail_address_snapshot.toLowerCase() !== accountFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && msg.import_status !== statusFilter) {
        return false;
      }
      if (
        responseFilter !== "all" &&
        (msg.import_status === "duplicate_blocked" ||
          msg.import_status === "dismissed" ||
          msg.response_status !== responseFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [messages, accountFilter, statusFilter, responseFilter]);

  function openReviewEditor(msg: SentApplicationMessageItem) {
    setReviewingId(msg.id);
    setDraftCompany(msg.extracted_company ?? "");
    setDraftTitle(msg.extracted_title ?? "");
    setDuplicateWarning(null);
    setFeedback(null);
  }

  function handleConfirmReview(msgId: string, allowDuplicate = false) {
    setFeedback(null);
    startTransition(async () => {
      const result = await confirmSentMessageAction({
        messageId: msgId,
        companyName: draftCompany,
        jobTitle: draftTitle,
        allowDuplicate,
      });

      if (result.sentMessages) {
        onMessagesChange(result.sentMessages);
      }

      if (result.duplicateWarning) {
        setDuplicateWarning(result.message);
        return;
      }

      if (result.success) {
        setReviewingId(null);
        setDuplicateWarning(null);
        setFeedback({ type: "success", text: result.message });
      } else {
        setFeedback({ type: "error", text: result.message });
      }
    });
  }

  function handleDismiss(msgId: string) {
    setFeedback(null);
    startTransition(async () => {
      const result = await dismissSentMessageAction(msgId);
      if (result.sentMessages) {
        onMessagesChange(result.sentMessages);
      }
      if (reviewingId === msgId) {
        setReviewingId(null);
      }
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
    });
  }

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-400/25">
            <Paperclip className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-white">
                Sent Applications (Gmail Sync)
              </h2>
              <Badge
                variant="outline"
                className="border-white/15 bg-white/[0.05] text-[11px] text-slate-200"
              >
                {counts.total} detected
              </Badge>
            </div>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-400">
              Job application emails detected from sent messages carrying CV
              attachments (.pdf, .doc, .docx). Attachment contents and full
              email bodies are never downloaded or stored.
            </p>
          </div>
        </div>

        <Link
          href="/applications"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <span>Open Applications Tracker</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!migration004Ready && (
        <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
          <p className="font-semibold text-amber-200">
            Sent Sync Database Columns Required
          </p>
          <p className="mt-1 leading-relaxed text-amber-100/85">
            Review and run{" "}
            <code className="rounded bg-black/30 px-1.5 py-0.5 text-amber-200">
              supabase/migrations/004_gmail_sent_sync.sql
            </code>{" "}
            in your Supabase SQL Editor before syncing sent emails so CV
            attachment filenames and MIME metadata can be stored.
          </p>
        </div>
      )}

      {!migration005Ready && migration004Ready && (
        <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
          <p className="font-semibold text-amber-200">
            Reply Tracking Migration Required
          </p>
          <p className="mt-1 leading-relaxed text-amber-100/85">
            Review and run{" "}
            <code className="rounded bg-black/30 px-1.5 py-0.5 text-amber-200">
              supabase/migrations/005_gmail_reply_tracking.sql
            </code>{" "}
            in your Supabase SQL Editor before clicking Sync Replies.
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`mt-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="mt-5 space-y-3 border-y border-white/[0.06] py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              Account:
            </span>
            <button
              type="button"
              onClick={() => setAccountFilter("all")}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                accountFilter === "all"
                  ? "bg-violet-600/30 text-violet-200 ring-1 ring-violet-400/40"
                  : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
            >
              All Accounts
            </button>
            {knownAccounts.map((email) => (
              <button
                key={email}
                type="button"
                onClick={() => setAccountFilter(email)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  accountFilter === email
                    ? "bg-blue-600/30 text-blue-200 ring-1 ring-blue-400/40"
                    : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                }`}
              >
                {email}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "all", label: `All (${counts.total})` },
                { value: "imported", label: `Imported (${counts.imported})` },
                {
                  value: "needs_review",
                  label: `Needs Review (${counts.needsReview})`,
                },
                {
                  value: "duplicate_blocked",
                  label: `Duplicates Blocked (${counts.duplicateBlocked})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === tab.value
                    ? "bg-white/15 text-white"
                    : "bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <MessageSquareReply className="h-3.5 w-3.5" />
            Response:
          </span>
          <button
            type="button"
            onClick={() => setResponseFilter("all")}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              responseFilter === "all"
                ? "bg-emerald-600/25 text-emerald-200 ring-1 ring-emerald-400/35"
                : "bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200"
            }`}
          >
            All Responses
          </button>
          {EMAIL_RESPONSE_STATUSES.map((respStatus) => {
            const countForStatus = messages.filter(
              (m) =>
                m.import_status !== "duplicate_blocked" &&
                m.import_status !== "dismissed" &&
                m.response_status === respStatus,
            ).length;
            return (
              <button
                key={respStatus}
                type="button"
                onClick={() => setResponseFilter(respStatus)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  responseFilter === respStatus
                    ? "bg-emerald-600/25 text-emerald-200 ring-1 ring-emerald-400/35"
                    : "bg-white/[0.03] text-slate-400 hover:bg-white/[0.07] hover:text-slate-200"
                }`}
              >
                {EMAIL_RESPONSE_STATUS_LABELS[respStatus]} ({countForStatus})
              </button>
            );
          })}
        </div>
      </div>

      {filteredMessages.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.015] px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-slate-400">
            <Inbox className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-white">
            No synced sent applications yet
          </h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
            {messages.length === 0
              ? "Click Sync Sent Emails on any connected Gmail card above to scan in:sent messages with CV attachments (.pdf, .doc, .docx)."
              : "No synced messages match the active account or status filter."}
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {filteredMessages.map((msg) => {
            const statusBadge = getImportStatusBadge(msg.import_status);
            const isEditingThis = reviewingId === msg.id;

            return (
              <div
                key={msg.id}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 transition-colors hover:border-white/[0.14]"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">
                        {msg.extracted_company ?? "Company needs review"}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-sm text-slate-200">
                        {msg.extracted_title ?? "Job title needs review"}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[11px] font-medium ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </Badge>
                      {msg.import_status !== "duplicate_blocked" &&
                        msg.import_status !== "dismissed" && (
                          <Badge
                            variant="outline"
                            className={`text-[11px] font-medium ${
                              getResponseStatusBadge(msg.response_status).className
                            }`}
                          >
                            {getResponseStatusBadge(msg.response_status).label}
                          </Badge>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-blue-300" />
                        <span className="text-slate-400">From:</span>{" "}
                        {msg.gmail_address_snapshot}
                      </span>
                      <span>
                        <span className="text-slate-400">To:</span>{" "}
                        {msg.recipient_email ?? "Unknown recipient"}
                      </span>
                      <span>
                        <span className="text-slate-400">Sent:</span>{" "}
                        {formatSentUtcDate(msg.sent_at)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-200">
                      <span className="text-slate-400">Subject:</span>{" "}
                      {msg.email_subject ?? "(No subject)"}
                    </p>

                    {msg.sanitized_snippet && (
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                        {msg.sanitized_snippet}
                      </p>
                    )}

                    {msg.attachment_filenames.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <FileText className="h-3.5 w-3.5 text-violet-300" />
                          CV ({msg.attachment_count}):
                        </span>
                        {msg.attachment_filenames.map((filename, index) => (
                          <span
                            key={`${msg.id}-${filename}`}
                            title={
                              msg.attachment_mime_types[index] ??
                              msg.attachment_mime_types[0] ??
                              "CV Attachment"
                            }
                            className="inline-flex items-center rounded-md border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 font-mono text-[11px] text-violet-200"
                          >
                            {filename}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.duplicate_reason && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
                        <span>{msg.duplicate_reason}</span>
                      </div>
                    )}

                    {msg.latest_reply_at ? (
                      <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-black/25 p-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                            <MessageSquareReply className="h-3.5 w-3.5" />
                            Latest Reply
                            {msg.reply_count > 1 ? ` (${msg.reply_count})` : ""}
                          </span>
                          {msg.latest_reply_category && (
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-medium ${getReplyCategoryBadgeClass(
                                msg.latest_reply_category,
                              )}`}
                            >
                              {REPLY_CATEGORY_LABELS[msg.latest_reply_category]}
                            </Badge>
                          )}
                          <span className="text-[11px] text-slate-400">
                            {formatSentUtcDate(msg.latest_reply_at)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300">
                          {msg.latest_reply_sender && (
                            <span>
                              <span className="text-slate-400">Sender:</span>{" "}
                              {msg.latest_reply_sender}
                            </span>
                          )}
                          {msg.latest_reply_subject && (
                            <span>
                              <span className="text-slate-400">Subject:</span>{" "}
                              {msg.latest_reply_subject}
                            </span>
                          )}
                        </div>
                        {msg.latest_reply_snippet && (
                          <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                            {msg.latest_reply_snippet}
                          </p>
                        )}
                      </div>
                    ) : (
                      msg.import_status !== "duplicate_blocked" &&
                      msg.import_status !== "dismissed" && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Clock className="h-3.5 w-3.5 text-slate-500" />
                          <span>
                            Awaiting reply (no incoming company reply detected in
                            this Gmail thread)
                          </span>
                        </div>
                      )
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <a
                      href={buildSafeGmailThreadUrl(
                        msg.gmail_address_snapshot,
                        msg.gmail_thread_id,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
                    >
                      <span>Open in Gmail</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>

                    {msg.import_status === "needs_review" && !isEditingThis && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => openReviewEditor(msg)}
                          className="h-8 rounded-lg bg-amber-500/20 px-3 text-[11px] font-medium text-amber-200 ring-1 ring-amber-400/30 hover:bg-amber-500/30"
                        >
                          Review & Track
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleDismiss(msg.id)}
                          className="h-8 rounded-lg px-2.5 text-[11px] text-slate-400 hover:bg-white/[0.07] hover:text-white"
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" />
                          Dismiss
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {isEditingThis && (
                  <div className="mt-4 space-y-3 rounded-xl border border-amber-500/25 bg-black/30 p-3.5">
                    <p className="text-xs font-medium text-amber-200">
                      Confirm company name and job title before creating a
                      tracked application:
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        value={draftCompany}
                        onChange={(e) => setDraftCompany(e.target.value)}
                        placeholder="Company Name (e.g. Acme Corp)"
                        className="h-9 border-white/15 bg-white/[0.05] text-xs text-white"
                      />
                      <Input
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder="Job Title (e.g. Software Engineer Intern)"
                        className="h-9 border-white/15 bg-white/[0.05] text-xs text-white"
                      />
                    </div>

                    {duplicateWarning && (
                      <div className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] text-rose-200">
                        <p>{duplicateWarning}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleConfirmReview(msg.id, true)}
                            className="h-7 rounded-md bg-rose-600 px-2.5 text-[11px] text-white hover:bg-rose-500"
                          >
                            Save Anyway (Override)
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          isPending ||
                          !draftCompany.trim() ||
                          !draftTitle.trim()
                        }
                        onClick={() => handleConfirmReview(msg.id, false)}
                        className="h-8 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-3 text-xs text-white hover:from-violet-500 hover:to-blue-500"
                      >
                        {isPending ? "Saving..." : "Confirm & Save Application"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => {
                          setReviewingId(null);
                          setDuplicateWarning(null);
                        }}
                        className="h-8 rounded-lg px-3 text-xs text-slate-300 hover:bg-white/[0.08] hover:text-white"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
