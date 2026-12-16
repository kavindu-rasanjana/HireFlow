import "server-only";

import {
  findDuplicateCandidates,
  normalizeCompanyName,
  normalizeJobTitle,
  type ExistingApplicationDedupeRow,
} from "@/lib/applications/dedupe";
import { createAdminClient, SupabaseAdminConfigError } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getValidGmailAccessToken } from "./accounts";
import { fetchSentMessageMetadata, listSentMessagesPage } from "./client";
import { GoogleOAuthError } from "./oauth";
import { parseSentEmailForApplication } from "./parser";
import type {
  GmailAccountSummary,
  GmailSyncStats,
  SentApplicationMessageItem,
  SentApplicationsLoadResult,
} from "./types";

const MAX_PAGES_PER_SYNC = 4;
const PAGE_SIZE = 50;
const DETAIL_BATCH_SIZE = 4;
const BATCH_DELAY_MS = 120;

const SENT_MESSAGES_005_SELECT =
  "id, gmail_account_id, gmail_address_snapshot, application_id, gmail_message_id, gmail_thread_id, recipient_email, email_subject, sent_at, extracted_company, extracted_title, extracted_job_url, confidence, import_status, duplicate_of_application_id, duplicate_reason, attachment_filenames, attachment_mime_types, attachment_count, sanitized_snippet, response_status, latest_reply_category, latest_reply_at, latest_reply_sender, latest_reply_subject, latest_reply_snippet, reply_count, created_at";

const SENT_MESSAGES_004_SELECT =
  "id, gmail_account_id, gmail_address_snapshot, application_id, gmail_message_id, gmail_thread_id, recipient_email, email_subject, sent_at, extracted_company, extracted_title, extracted_job_url, confidence, import_status, duplicate_of_application_id, duplicate_reason, attachment_filenames, attachment_mime_types, attachment_count, sanitized_snippet, created_at";

const SENT_MESSAGES_003_FALLBACK_SELECT =
  "id, gmail_account_id, gmail_address_snapshot, application_id, gmail_message_id, gmail_thread_id, recipient_email, email_subject, sent_at, extracted_company, extracted_title, extracted_job_url, confidence, import_status, duplicate_of_application_id, duplicate_reason, created_at";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isMissingColumnOrTableError(error: {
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

interface ApplicationLookupRow extends ExistingApplicationDedupeRow {
  gmail_account_email: string | null;
}

export async function getSentApplicationMessagesForUser(): Promise<SentApplicationsLoadResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      messages: [],
      migration004Ready: true,
      migration005Ready: true,
      errorMessage: "Authentication required.",
    };
  }

  const latestRes = await supabase
    .from("gmail_application_messages")
    .select(SENT_MESSAGES_005_SELECT)
    .eq("user_id", user.id)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (!latestRes.error) {
    return {
      messages: (latestRes.data ?? []) as SentApplicationMessageItem[],
      migration004Ready: true,
      migration005Ready: true,
      errorMessage: null,
    };
  }

  if (!isMissingColumnOrTableError(latestRes.error)) {
    return {
      messages: [],
      migration004Ready: true,
      migration005Ready: true,
      errorMessage: "Unable to load synced sent email applications.",
    };
  }

  // Fallback gracefully if migration 004 exists without 005 reply columns.
  const v004Res = await supabase
    .from("gmail_application_messages")
    .select(SENT_MESSAGES_004_SELECT)
    .eq("user_id", user.id)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (!v004Res.error) {
    const mapped004 = (v004Res.data ?? []).map((row) => ({
      ...row,
      response_status: "awaiting_reply" as const,
      latest_reply_category: null,
      latest_reply_at: null,
      latest_reply_sender: null,
      latest_reply_subject: null,
      latest_reply_snippet: null,
      reply_count: 0,
    })) as SentApplicationMessageItem[];

    return {
      messages: mapped004,
      migration004Ready: true,
      migration005Ready: false,
      errorMessage: null,
    };
  }

  // Fallback gracefully if migration 003 exists without 004/005 columns, or if 003 is absent.
  const fallbackRes = await supabase
    .from("gmail_application_messages")
    .select(SENT_MESSAGES_003_FALLBACK_SELECT)
    .eq("user_id", user.id)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (fallbackRes.error) {
    return {
      messages: [],
      migration004Ready: false,
      migration005Ready: false,
      errorMessage: null,
    };
  }

  const mapped = (fallbackRes.data ?? []).map((row) => ({
    ...row,
    attachment_filenames: [],
    attachment_mime_types: [],
    attachment_count: 0,
    sanitized_snippet: null,
    response_status: "awaiting_reply" as const,
    latest_reply_category: null,
    latest_reply_at: null,
    latest_reply_sender: null,
    latest_reply_subject: null,
    latest_reply_snippet: null,
    reply_count: 0,
  })) as SentApplicationMessageItem[];

  return {
    messages: mapped,
    migration004Ready: false,
    migration005Ready: false,
    errorMessage: null,
  };
}

export async function syncGmailAccountSentEmails(
  accountId: string,
  options?: { pageToken?: string | null },
): Promise<{
  account: GmailAccountSummary;
  stats: GmailSyncStats;
}> {
  const { userId, supabase } = await assertVerifiedUser();
  const admin = getVerifiedAdminClient();

  // Ensure migration 004 columns exist before persisting synced attachment metadata.
  const { error: schemaCheckError } = await admin
    .from("gmail_application_messages")
    .select("attachment_filenames, attachment_mime_types, attachment_count, sanitized_snippet")
    .eq("user_id", userId)
    .limit(1);

  if (schemaCheckError) {
    throw new GoogleOAuthError(
      isMissingColumnOrTableError(schemaCheckError)
        ? "Run supabase/migrations/004_gmail_sent_sync.sql in Supabase SQL Editor before syncing sent emails."
        : "Unable to verify Gmail sent-sync database columns.",
      { code: "migration_004_required" },
    );
  }

  const { accessToken, account } = await getValidGmailAccessToken(accountId);

  const stats: GmailSyncStats = {
    scannedMessages: 0,
    cvEmailsDetected: 0,
    jobApplicationsDetected: 0,
    importedCount: 0,
    needsReviewCount: 0,
    duplicateBlockedCount: 0,
    skippedExistingCount: 0,
    skippedNonJobCount: 0,
    pagesProcessed: 0,
    hasMorePages: false,
    nextPageToken: null,
  };

  try {
    // Load connected emails, existing applications, and existing Gmail messages in parallel.
    const [accountsRes, applicationsRes, existingMessagesRes] = await Promise.all([
      supabase
        .from("gmail_accounts")
        .select("gmail_address")
        .eq("user_id", userId),
      supabase
        .from("applications")
        .select(
          "id, company_name, job_title, job_url, location, status, applied_date, gmail_account_email",
        )
        .eq("user_id", userId),
      supabase
        .from("gmail_application_messages")
        .select(
          "id, gmail_account_id, gmail_address_snapshot, gmail_message_id, extracted_company, extracted_title, import_status",
        )
        .eq("user_id", userId),
    ]);

    const ownConnectedAddresses = new Set<string>(
      (accountsRes.data ?? []).map((row) => row.gmail_address.toLowerCase()),
    );
    ownConnectedAddresses.add(account.gmail_address.toLowerCase());

    const existingApplications = (applicationsRes.data ?? []) as ApplicationLookupRow[];
    const existingMessages = (existingMessagesRes.data ?? []) as Array<{
      id: string;
      gmail_account_id: string | null;
      gmail_address_snapshot: string;
      gmail_message_id: string;
      extracted_company: string | null;
      extracted_title: string | null;
      import_status: string;
    }>;

    // Track message IDs already processed for this Gmail account to avoid re-fetching or double-importing.
    const seenMessageIdsForAccount = new Set<string>(
      existingMessages
        .filter(
          (msg) =>
            msg.gmail_account_id === account.id ||
            msg.gmail_address_snapshot.toLowerCase() ===
              account.gmail_address.toLowerCase(),
        )
        .map((msg) => msg.gmail_message_id),
    );

    const pendingMessagesFromOtherRuns = existingMessages.filter(
      (msg) =>
        (msg.import_status === "needs_review" || msg.import_status === "imported") &&
        Boolean(msg.extracted_company && msg.extracted_title),
    );

    let currentPageToken: string | null = options?.pageToken?.trim() || null;

    for (let pageIndex = 0; pageIndex < MAX_PAGES_PER_SYNC; pageIndex += 1) {
      const page = await listSentMessagesPage(accessToken, {
        pageToken: currentPageToken,
        maxResults: PAGE_SIZE,
      });

      stats.pagesProcessed += 1;
      stats.scannedMessages += page.messages.length;

      const unseenRefs = page.messages.filter((ref) => {
        if (seenMessageIdsForAccount.has(ref.id)) {
          stats.skippedExistingCount += 1;
          return false;
        }
        return true;
      });

      // Fetch metadata in small rate-limited batches without downloading bodies or attachment data.
      for (let i = 0; i < unseenRefs.length; i += DETAIL_BATCH_SIZE) {
        const batch = unseenRefs.slice(i, i + DETAIL_BATCH_SIZE);
        const metadataList = await Promise.all(
          batch.map((ref) => fetchSentMessageMetadata(accessToken, ref.id)),
        );

        for (const metadata of metadataList) {
          seenMessageIdsForAccount.add(metadata.id);

          const parsed = parseSentEmailForApplication(
            metadata,
            ownConnectedAddresses,
          );

          if (!parsed) {
            stats.skippedNonJobCount += 1;
            continue;
          }

          stats.cvEmailsDetected += 1;
          stats.jobApplicationsDetected += 1;

          const hasCompanyAndTitle = Boolean(
            parsed.extractedCompany && parsed.extractedTitle,
          );

          let duplicateApp: ApplicationLookupRow | null = null;
          let duplicateReason: string | null = null;

          if (hasCompanyAndTitle) {
            const matches = findDuplicateCandidates(
              {
                company_name: parsed.extractedCompany!,
                job_title: parsed.extractedTitle!,
                job_url: parsed.extractedJobUrl,
                location: null,
              },
              existingApplications,
              [],
            );

            if (matches.length > 0) {
              const firstMatch = matches[0];
              duplicateApp =
                existingApplications.find((app) => app.id === firstMatch.id) ??
                null;
              const accountNote = duplicateApp?.gmail_account_email
                ? `via ${duplicateApp.gmail_account_email}`
                : "in tracked applications";
              duplicateReason = `${firstMatch.matchReason} — already tracked ${accountNote} on ${firstMatch.applied_date ?? "an earlier date"}.`;
            } else {
              // Also check pending needs_review entries across either Gmail account.
              const normCo = normalizeCompanyName(parsed.extractedCompany!);
              const normTitle = normalizeJobTitle(parsed.extractedTitle!);
              const pendingCrossMatch = pendingMessagesFromOtherRuns.find(
                (msg) =>
                  normalizeCompanyName(msg.extracted_company ?? "") === normCo &&
                  normalizeJobTitle(msg.extracted_title ?? "") === normTitle,
              );

              if (pendingCrossMatch) {
                duplicateReason = `Possible duplicate of a sent email pending review from ${pendingCrossMatch.gmail_address_snapshot}.`;
              }
            }
          }

          let linkedApplicationId: string | null = null;
          let importStatus: "imported" | "needs_review" | "duplicate_blocked" =
            "needs_review";

          if (duplicateReason) {
            importStatus = "duplicate_blocked";
            stats.duplicateBlockedCount += 1;
          } else if (hasCompanyAndTitle && parsed.confidence !== "low") {
            const normalizedCompany = normalizeCompanyName(
              parsed.extractedCompany!,
            );
            const normalizedTitle = normalizeJobTitle(parsed.extractedTitle!);

            const { data: insertedApp, error: insertAppError } = await supabase
              .from("applications")
              .insert({
                user_id: userId,
                company_name: parsed.extractedCompany!,
                job_title: parsed.extractedTitle!,
                job_url: parsed.extractedJobUrl,
                canonical_job_url: parsed.extractedJobUrl,
                normalized_company: normalizedCompany,
                normalized_title: normalizedTitle,
                status: "Applied",
                applied_date: parsed.appliedDate,
                source_name: "Gmail Sync",
                application_method: "email",
                recipient_email: parsed.recipientEmail,
                email_subject: parsed.emailSubject,
                cv_version: parsed.attachmentFilenames[0] ?? null,
                gmail_account_id: account.id,
                gmail_account_email: account.gmail_address,
                gmail_message_id: parsed.gmailMessageId,
                gmail_thread_id: parsed.gmailThreadId,
                email_response_status: "awaiting_reply",
                needs_review: false,
                notes: parsed.sanitizedSnippet
                  ? `Gmail snippet: ${parsed.sanitizedSnippet}`
                  : null,
              })
              .select(
                "id, company_name, job_title, job_url, location, status, applied_date, gmail_account_email",
              )
              .single();

            if (!insertAppError && insertedApp) {
              const appRow = insertedApp as ApplicationLookupRow;
              linkedApplicationId = appRow.id;
              importStatus = "imported";
              existingApplications.push(appRow);
              stats.importedCount += 1;
            } else if (insertAppError?.code === "23505") {
              // Concurrent sync already inserted this exact gmail_message_id.
              stats.skippedExistingCount += 1;
              continue;
            } else {
              importStatus = "needs_review";
              stats.needsReviewCount += 1;
            }
          } else {
            importStatus = "needs_review";
            stats.needsReviewCount += 1;
          }

          await admin.from("gmail_application_messages").upsert(
            {
              user_id: userId,
              gmail_account_id: account.id,
              gmail_address_snapshot: account.gmail_address,
              application_id: linkedApplicationId,
              gmail_message_id: parsed.gmailMessageId,
              gmail_thread_id: parsed.gmailThreadId,
              recipient_email: parsed.recipientEmail,
              email_subject: parsed.emailSubject,
              sent_at: parsed.sentAtIso,
              extracted_company: parsed.extractedCompany,
              extracted_title: parsed.extractedTitle,
              extracted_job_url: parsed.extractedJobUrl,
              confidence: parsed.confidence,
              import_status: importStatus,
              duplicate_of_application_id: duplicateApp?.id ?? null,
              duplicate_reason: duplicateReason,
              attachment_filenames: parsed.attachmentFilenames,
              attachment_mime_types: parsed.attachmentMimeTypes,
              attachment_count: parsed.attachmentCount,
              sanitized_snippet: parsed.sanitizedSnippet,
              updated_at: new Date().toISOString(),
            },
            {
              onConflict: "user_id,gmail_address_snapshot,gmail_message_id",
            },
          );

          if (importStatus === "needs_review" && hasCompanyAndTitle) {
            pendingMessagesFromOtherRuns.push({
              id: parsed.gmailMessageId,
              gmail_account_id: account.id,
              gmail_address_snapshot: account.gmail_address,
              gmail_message_id: parsed.gmailMessageId,
              extracted_company: parsed.extractedCompany,
              extracted_title: parsed.extractedTitle,
              import_status: importStatus,
            });
          }
        }

        if (i + DETAIL_BATCH_SIZE < unseenRefs.length) {
          await sleep(BATCH_DELAY_MS);
        }
      }

      if (!page.nextPageToken) {
        currentPageToken = null;
        break;
      }

      currentPageToken = page.nextPageToken;
    }

    stats.hasMorePages = Boolean(currentPageToken);
    stats.nextPageToken = currentPageToken;

    const nowIso = new Date().toISOString();
    const { data: updatedAccount, error: updateAccountError } = await admin
      .from("gmail_accounts")
      .update({
        connection_status: "connected",
        last_synced_at: nowIso,
        last_sync_status: stats.hasMorePages ? "partial" : "completed",
        last_sync_error: null,
        last_sync_stats: stats,
        updated_at: nowIso,
      })
      .eq("id", account.id)
      .eq("user_id", userId)
      .select(
        "id, account_slot, gmail_address, connection_status, granted_scope, token_expires_at, has_refresh_token, last_synced_at, last_sync_status, last_sync_error, last_sync_stats, connected_at, disconnected_at, updated_at",
      )
      .single();

    if (updateAccountError || !updatedAccount) {
      throw new GoogleOAuthError("Unable to save sync summary status.");
    }

    return {
      account: updatedAccount as GmailAccountSummary,
      stats,
    };
  } catch (err) {
    const oauthErr =
      err instanceof GoogleOAuthError
        ? err
        : new GoogleOAuthError("Sent email sync encountered an unexpected error.");

    await admin
      .from("gmail_accounts")
      .update({
        connection_status: oauthErr.requiresReconnect
          ? "reconnect_required"
          : "sync_error",
        last_sync_status: "error",
        last_sync_error: oauthErr.message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .eq("user_id", userId);

    throw oauthErr;
  }
}

export async function confirmSentMessageAsApplication(input: {
  messageId: string;
  companyName: string;
  jobTitle: string;
  allowDuplicate?: boolean;
}): Promise<{
  status: "imported" | "duplicate_warning";
  duplicateReason?: string;
  applicationId?: string;
}> {
  const { userId, supabase } = await assertVerifiedUser();
  const admin = getVerifiedAdminClient();

  const trimmedCompany = input.companyName.trim();
  const trimmedTitle = input.jobTitle.trim();

  if (!trimmedCompany || !trimmedTitle) {
    throw new GoogleOAuthError(
      "Both company name and job title are required to confirm an application.",
    );
  }

  const { data: msgRow, error: msgError } = await supabase
    .from("gmail_application_messages")
    .select(SENT_MESSAGES_004_SELECT)
    .eq("id", input.messageId)
    .eq("user_id", userId)
    .single();

  if (msgError || !msgRow) {
    throw new GoogleOAuthError("Sent email record was not found.");
  }

  const message = msgRow as SentApplicationMessageItem;
  if (message.application_id && message.import_status === "imported") {
    return {
      status: "imported",
      applicationId: message.application_id,
    };
  }

  if (!input.allowDuplicate) {
    const { data: existingApps } = await supabase
      .from("applications")
      .select("id, company_name, job_title, job_url, location, status, applied_date, gmail_account_email")
      .eq("user_id", userId);

    const apps = (existingApps ?? []) as ApplicationLookupRow[];
    const matches = findDuplicateCandidates(
      {
        company_name: trimmedCompany,
        job_title: trimmedTitle,
        job_url: message.extracted_job_url,
        location: null,
      },
      apps,
      [],
    );

    if (matches.length > 0) {
      const firstMatch = matches[0];
      const matchedApp = apps.find((app) => app.id === firstMatch.id);
      const via = matchedApp?.gmail_account_email
        ? `via ${matchedApp.gmail_account_email}`
        : "in tracked applications";
      const reason = `${firstMatch.matchReason} — already tracked ${via} on ${firstMatch.applied_date ?? "an earlier date"}.`;

      await admin
        .from("gmail_application_messages")
        .update({
          extracted_company: trimmedCompany,
          extracted_title: trimmedTitle,
          duplicate_of_application_id: firstMatch.id,
          duplicate_reason: reason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", message.id)
        .eq("user_id", userId);

      return {
        status: "duplicate_warning",
        duplicateReason: reason,
      };
    }
  }

  const appliedDate = message.sent_at
    ? message.sent_at.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const { data: createdApp, error: createError } = await supabase
    .from("applications")
    .insert({
      user_id: userId,
      company_name: trimmedCompany,
      job_title: trimmedTitle,
      job_url: message.extracted_job_url,
      canonical_job_url: message.extracted_job_url,
      normalized_company: normalizeCompanyName(trimmedCompany),
      normalized_title: normalizeJobTitle(trimmedTitle),
      status: "Applied",
      applied_date: appliedDate,
      source_name: "Gmail Sync",
      application_method: "email",
      recipient_email: message.recipient_email,
      email_subject: message.email_subject,
      cv_version: message.attachment_filenames[0] ?? null,
      gmail_account_id: message.gmail_account_id,
      gmail_account_email: message.gmail_address_snapshot,
      gmail_message_id: message.gmail_message_id,
      gmail_thread_id: message.gmail_thread_id,
      email_response_status: "awaiting_reply",
      needs_review: false,
      status_confirmed_by_user: true,
      notes: message.sanitized_snippet
        ? `Gmail snippet: ${message.sanitized_snippet}`
        : null,
    })
    .select("id")
    .single();

  if (createError || !createdApp) {
    throw new GoogleOAuthError(
      createError?.code === "23505"
        ? "This Gmail message is already linked to a tracked application."
        : "Unable to create application from this sent email.",
    );
  }

  await admin
    .from("gmail_application_messages")
    .update({
      application_id: createdApp.id,
      extracted_company: trimmedCompany,
      extracted_title: trimmedTitle,
      import_status: "imported",
      confidence: "high",
      duplicate_of_application_id: null,
      duplicate_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", message.id)
    .eq("user_id", userId);

  return {
    status: "imported",
    applicationId: createdApp.id,
  };
}

export async function dismissSentMessage(messageId: string): Promise<void> {
  const { userId, supabase } = await assertVerifiedUser();
  const admin = getVerifiedAdminClient();

  const { data: msgRow, error: msgError } = await supabase
    .from("gmail_application_messages")
    .select("id")
    .eq("id", messageId)
    .eq("user_id", userId)
    .single();

  if (msgError || !msgRow) {
    throw new GoogleOAuthError("Sent email record was not found.");
  }

  const { error: updateError } = await admin
    .from("gmail_application_messages")
    .update({
      import_status: "dismissed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", messageId)
    .eq("user_id", userId);

  if (updateError) {
    throw new GoogleOAuthError("Unable to dismiss sent email record.");
  }
}
