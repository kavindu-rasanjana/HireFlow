import "server-only";

import { createAdminClient, SupabaseAdminConfigError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getValidGmailAccessToken } from "./accounts";
import { fetchGmailThreadMetadata } from "./client";
import { GoogleOAuthError } from "./oauth";
import {
  parseIncomingThreadReplies,
  summarizeThreadReplies,
} from "./reply-parser";
import type {
  GmailAccountSummary,
  GmailReplyDashboardStats,
  GmailReplySyncStats,
  ReplyCategory,
  SentApplicationMessageItem,
} from "./types";

const MAX_THREADS_PER_SYNC = 60;
const THREAD_BATCH_SIZE = 4;
const BATCH_DELAY_MS = 120;

const ACCOUNT_SUMMARY_SELECT_005 =
  "id, account_slot, gmail_address, connection_status, granted_scope, token_expires_at, has_refresh_token, last_synced_at, last_sync_status, last_sync_error, last_sync_stats, last_replies_checked_at, last_reply_sync_status, last_reply_sync_error, last_reply_sync_stats, connected_at, disconnected_at, updated_at";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isMissingPhase4SchemaError(error: {
  code?: string;
  message?: string;
}): boolean {
  const msg = error.message?.toLowerCase() ?? "";
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("column") ||
    msg.includes("schema cache")
  );
}

function getVerifiedAdminClient() {
  try {
    return createAdminClient();
  } catch (err) {
    if (err instanceof SupabaseAdminConfigError) {
      throw new GoogleOAuthError(err.message, {
        code: "missing_service_role_key",
      });
    }
    throw new GoogleOAuthError("Unable to initialize server storage client.");
  }
}

async function assertVerifiedUser(): Promise<{
  userId: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new GoogleOAuthError("Authentication required.", {
      code: "unauthenticated",
    });
  }

  return { userId: user.id, supabase };
}

interface StoredReplyRow {
  gmail_reply_message_id: string;
  gmail_thread_id: string;
  sender_email: string;
  reply_subject: string | null;
  reply_snippet: string | null;
  reply_category: ReplyCategory;
  is_automated: boolean;
  received_at: string;
}

export async function syncGmailAccountReplies(
  accountId: string,
  options?: { threadOffset?: number },
): Promise<{
  account: GmailAccountSummary;
  stats: GmailReplySyncStats;
}> {
  const { userId, supabase } = await assertVerifiedUser();
  const admin = getVerifiedAdminClient();

  // Verify Phase 4 SQL migration (005_gmail_reply_tracking.sql) has been executed.
  const [accountColCheck, messageColCheck] = await Promise.all([
    admin
      .from("gmail_accounts")
      .select("last_replies_checked_at, last_reply_sync_stats")
      .eq("user_id", userId)
      .limit(1),
    admin
      .from("gmail_application_messages")
      .select("response_status, latest_reply_category, latest_reply_snippet")
      .eq("user_id", userId)
      .limit(1),
  ]);

  const schemaError = accountColCheck.error ?? messageColCheck.error;
  if (schemaError) {
    throw new GoogleOAuthError(
      isMissingPhase4SchemaError(schemaError)
        ? "Run supabase/migrations/005_gmail_reply_tracking.sql in Supabase SQL Editor before syncing replies."
        : "Unable to verify Gmail reply tracking columns.",
      { code: "migration_005_required" },
    );
  }

  const { accessToken, account } = await getValidGmailAccessToken(accountId);

  const stats: GmailReplySyncStats = {
    threadsChecked: 0,
    incomingMessagesScanned: 0,
    newRepliesSaved: 0,
    skippedExistingReplies: 0,
    threadsWithReplies: 0,
    interviewsDetected: 0,
    rejectionsDetected: 0,
    assessmentsDetected: 0,
    hasMoreThreads: false,
    nextThreadOffset: 0,
  };

  try {
    const [accountsRes, sentMessagesRes, existingRepliesRes] = await Promise.all([
      supabase
        .from("gmail_accounts")
        .select("gmail_address")
        .eq("user_id", userId),
      supabase
        .from("gmail_application_messages")
        .select(
          "id, gmail_account_id, gmail_address_snapshot, application_id, gmail_message_id, gmail_thread_id, sent_at, import_status, response_status, latest_reply_category",
        )
        .eq("user_id", userId)
        .in("import_status", ["imported", "needs_review"])
        .order("sent_at", { ascending: false, nullsFirst: false }),
      supabase
        .from("gmail_application_replies")
        .select(
          "gmail_reply_message_id, gmail_thread_id, sender_email, reply_subject, reply_snippet, reply_category, is_automated, received_at",
        )
        .eq("user_id", userId),
    ]);

    const ownConnectedAddresses = new Set<string>(
      (accountsRes.data ?? []).map((row) => row.gmail_address.toLowerCase()),
    );
    ownConnectedAddresses.add(account.gmail_address.toLowerCase());

    const allSentForAccount = ((sentMessagesRes.data ?? []) as Array<
      Pick<
        SentApplicationMessageItem,
        | "id"
        | "gmail_account_id"
        | "gmail_address_snapshot"
        | "application_id"
        | "gmail_message_id"
        | "gmail_thread_id"
        | "sent_at"
      >
    >).filter(
      (row) =>
        (row.gmail_account_id === account.id ||
          row.gmail_address_snapshot.toLowerCase() ===
            account.gmail_address.toLowerCase()) &&
        Boolean(row.gmail_thread_id),
    );

    const existingReplyIds = new Set<string>();
    const repliesByThread = new Map<
      string,
      Array<{
        gmailReplyMessageId: string;
        senderEmail: string;
        replySubject: string | null;
        replySnippet: string | null;
        replyCategory: ReplyCategory;
        isAutomated: boolean;
        receivedAtIso: string;
      }>
    >();

    for (const row of (existingRepliesRes.data ?? []) as StoredReplyRow[]) {
      existingReplyIds.add(row.gmail_reply_message_id);
      const list = repliesByThread.get(row.gmail_thread_id) ?? [];
      list.push({
        gmailReplyMessageId: row.gmail_reply_message_id,
        senderEmail: row.sender_email,
        replySubject: row.reply_subject,
        replySnippet: row.reply_snippet,
        replyCategory: row.reply_category,
        isAutomated: row.is_automated,
        receivedAtIso: row.received_at,
      });
      repliesByThread.set(row.gmail_thread_id, list);
    }

    // Group sent messages by unique gmail_thread_id.
    const uniqueThreadIds: string[] = [];
    const messagesByThread = new Map<
      string,
      typeof allSentForAccount
    >();
    for (const msg of allSentForAccount) {
      const existingGroup = messagesByThread.get(msg.gmail_thread_id);
      if (existingGroup) {
        existingGroup.push(msg);
      } else {
        uniqueThreadIds.push(msg.gmail_thread_id);
        messagesByThread.set(msg.gmail_thread_id, [msg]);
      }
    }

    const offset = Math.max(0, options?.threadOffset ?? 0);
    const threadSlice = uniqueThreadIds.slice(
      offset,
      offset + MAX_THREADS_PER_SYNC,
    );
    stats.hasMoreThreads = offset + threadSlice.length < uniqueThreadIds.length;
    stats.nextThreadOffset = stats.hasMoreThreads
      ? offset + threadSlice.length
      : 0;

    for (let i = 0; i < threadSlice.length; i += THREAD_BATCH_SIZE) {
      const batch = threadSlice.slice(i, i + THREAD_BATCH_SIZE);
      const threadResults = await Promise.all(
        batch.map((threadId) => fetchGmailThreadMetadata(accessToken, threadId)),
      );

      for (let idx = 0; idx < batch.length; idx += 1) {
        const threadId = batch[idx];
        const threadData = threadResults[idx];
        const linkedSentMessages = messagesByThread.get(threadId) ?? [];
        if (linkedSentMessages.length === 0) continue;

        stats.threadsChecked += 1;

        const primarySent = linkedSentMessages[0];
        const existingForThread = repliesByThread.get(threadId) ?? [];

        if (threadData?.messages && threadData.messages.length > 0) {
          // Use the earliest sent_at timestamp in this thread if multiple exist.
          const earliestSentIso =
            linkedSentMessages
              .map((m) => m.sent_at)
              .filter((d): d is string => Boolean(d))
              .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;

          const detected = parseIncomingThreadReplies({
            threadMessages: threadData.messages,
            sentGmailMessageId: primarySent.gmail_message_id,
            sentAtIso: earliestSentIso,
            ownConnectedAddresses,
          });

          stats.incomingMessagesScanned += detected.length;

          for (const reply of detected) {
            if (existingReplyIds.has(reply.gmailReplyMessageId)) {
              stats.skippedExistingReplies += 1;
              continue;
            }

            const { error: insertReplyError } = await admin
              .from("gmail_application_replies")
              .upsert(
                {
                  user_id: userId,
                  application_id: primarySent.application_id,
                  gmail_message_record_id: primarySent.id,
                  gmail_account_id: account.id,
                  gmail_reply_message_id: reply.gmailReplyMessageId,
                  gmail_thread_id: threadId,
                  sender_email: reply.senderEmail,
                  sender_name: reply.senderName,
                  reply_subject: reply.replySubject,
                  reply_snippet: reply.replySnippet,
                  reply_category: reply.replyCategory,
                  is_automated: reply.isAutomated,
                  received_at: reply.receivedAtIso,
                },
                {
                  onConflict: "user_id,gmail_reply_message_id",
                  ignoreDuplicates: true,
                },
              );

            if (!insertReplyError) {
              existingReplyIds.add(reply.gmailReplyMessageId);
              existingForThread.push({
                gmailReplyMessageId: reply.gmailReplyMessageId,
                senderEmail: reply.senderEmail,
                replySubject: reply.replySubject,
                replySnippet: reply.replySnippet,
                replyCategory: reply.replyCategory,
                isAutomated: reply.isAutomated,
                receivedAtIso: reply.receivedAtIso,
              });
              stats.newRepliesSaved += 1;
            }
          }
        }

        if (existingForThread.length > 0) {
          stats.threadsWithReplies += 1;
          const summary = summarizeThreadReplies(existingForThread);

          if (summary.responseStatus === "interview") {
            stats.interviewsDetected += 1;
          } else if (summary.responseStatus === "rejected") {
            stats.rejectionsDetected += 1;
          } else if (summary.responseStatus === "assessment") {
            stats.assessmentsDetected += 1;
          }

          if (summary.latestReply) {
            const nowIso = new Date().toISOString();

            for (const sentMsg of linkedSentMessages) {
              await admin
                .from("gmail_application_messages")
                .update({
                  response_status: summary.responseStatus,
                  latest_reply_category: summary.latestReply.replyCategory,
                  latest_reply_at: summary.latestReply.receivedAtIso,
                  latest_reply_sender: summary.latestReply.senderEmail,
                  latest_reply_subject: summary.latestReply.replySubject,
                  latest_reply_snippet: summary.latestReply.replySnippet,
                  reply_count: existingForThread.length,
                  updated_at: nowIso,
                })
                .eq("id", sentMsg.id)
                .eq("user_id", userId);

              if (sentMsg.application_id) {
                // Update only Gmail response metadata on applications; never overwrite
                // user-confirmed pipeline status, company, title, or notes.
                await supabase
                  .from("applications")
                  .update({
                    email_response_status: summary.responseStatus,
                    reply_category: summary.latestReply.replyCategory,
                    last_reply_at: summary.latestReply.receivedAtIso,
                    last_reply_sender: summary.latestReply.senderEmail,
                  })
                  .eq("id", sentMsg.application_id)
                  .eq("user_id", userId);
              }
            }
          }
        }
      }

      if (i + THREAD_BATCH_SIZE < threadSlice.length) {
        await sleep(BATCH_DELAY_MS);
      }
    }

    const nowIso = new Date().toISOString();
    const { data: updatedAccount, error: updateAccountError } = await admin
      .from("gmail_accounts")
      .update({
        connection_status: "connected",
        last_replies_checked_at: nowIso,
        last_reply_sync_status: stats.hasMoreThreads ? "partial" : "completed",
        last_reply_sync_error: null,
        last_reply_sync_stats: stats,
        updated_at: nowIso,
      })
      .eq("id", account.id)
      .eq("user_id", userId)
      .select(ACCOUNT_SUMMARY_SELECT_005)
      .single();

    if (updateAccountError || !updatedAccount) {
      throw new GoogleOAuthError("Unable to save reply sync summary status.");
    }

    return {
      account: updatedAccount as GmailAccountSummary,
      stats,
    };
  } catch (err) {
    const oauthErr =
      err instanceof GoogleOAuthError
        ? err
        : new GoogleOAuthError("Reply sync encountered an unexpected error.");

    await admin
      .from("gmail_accounts")
      .update({
        connection_status: oauthErr.requiresReconnect
          ? "reconnect_required"
          : "sync_error",
        last_reply_sync_status: "error",
        last_reply_sync_error: oauthErr.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .eq("user_id", userId);

    throw oauthErr;
  }
}

export async function getGmailReplyDashboardStats(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<GmailReplyDashboardStats> {
  const { data, error } = await supabase
    .from("gmail_application_messages")
    .select("import_status, response_status, latest_reply_at")
    .eq("user_id", userId)
    .in("import_status", ["imported", "needs_review"]);

  if (error) {
    return {
      trackedGmailApplications: 0,
      totalReplies: 0,
      awaitingReplies: 0,
      interviews: 0,
      rejections: 0,
      assessments: 0,
      needsReview: 0,
      migrationReady: !isMissingPhase4SchemaError(error),
    };
  }

  const rows = (data ?? []) as Array<{
    import_status: string;
    response_status: string | null;
    latest_reply_at: string | null;
  }>;

  let totalReplies = 0;
  let awaitingReplies = 0;
  let interviews = 0;
  let rejections = 0;
  let assessments = 0;
  let needsReview = 0;

  for (const row of rows) {
    const status = row.response_status ?? "awaiting_reply";
    // Requirement #15: count a reply only when a matching incoming reply timestamp exists.
    const hasVerifiedReply = Boolean(row.latest_reply_at);

    if (hasVerifiedReply && status !== "awaiting_reply") {
      totalReplies += 1;
    }

    switch (status) {
      case "interview":
        if (hasVerifiedReply) interviews += 1;
        else awaitingReplies += 1;
        break;
      case "rejected":
        if (hasVerifiedReply) rejections += 1;
        else awaitingReplies += 1;
        break;
      case "assessment":
        if (hasVerifiedReply) assessments += 1;
        else awaitingReplies += 1;
        break;
      case "needs_review":
        needsReview += 1;
        break;
      case "reply_received":
        if (!hasVerifiedReply) awaitingReplies += 1;
        break;
      default:
        awaitingReplies += 1;
        break;
    }
  }

  return {
    trackedGmailApplications: rows.length,
    totalReplies,
    awaitingReplies,
    interviews,
    rejections,
    assessments,
    needsReview,
    migrationReady: true,
  };
}
