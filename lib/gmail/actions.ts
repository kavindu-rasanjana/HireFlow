"use server";

import { revalidatePath } from "next/cache";
import {
  disconnectGmailAccountById,
  verifyGmailConnection,
} from "./accounts";
import { GoogleOAuthError } from "./oauth";
import { syncGmailAccountReplies } from "./replies";
import {
  confirmSentMessageAsApplication,
  dismissSentMessage,
  getSentApplicationMessagesForUser,
  syncGmailAccountSentEmails,
} from "./sync";
import type {
  GmailAccountSummary,
  GmailReplySyncStats,
  GmailSyncStats,
  SentApplicationMessageItem,
} from "./types";

export interface GmailActionResult {
  success: boolean;
  message: string;
  account?: GmailAccountSummary;
}

export interface GmailSyncActionResult extends GmailActionResult {
  stats?: GmailSyncStats;
  sentMessages?: SentApplicationMessageItem[];
}

export interface GmailReplySyncActionResult extends GmailActionResult {
  replyStats?: GmailReplySyncStats;
  sentMessages?: SentApplicationMessageItem[];
}

export interface SentMessageReviewResult {
  success: boolean;
  message: string;
  duplicateWarning?: boolean;
  sentMessages?: SentApplicationMessageItem[];
}

function revalidateGmailAndApplicationPaths() {
  revalidatePath("/settings");
  revalidatePath("/applications");
  revalidatePath("/dashboard");
  revalidatePath("/kanban");
  revalidatePath("/analytics");
}

export async function verifyGmailConnectionAction(
  accountId: string,
): Promise<GmailActionResult> {
  if (!accountId?.trim()) {
    return {
      success: false,
      message: "Missing Gmail account identifier.",
    };
  }

  try {
    const account = await verifyGmailConnection(accountId.trim());
    revalidatePath("/settings");
    return {
      success: true,
      message: `Verified read-only connection for ${account.gmail_address}.`,
      account,
    };
  } catch (err) {
    revalidatePath("/settings");
    return {
      success: false,
      message:
        err instanceof GoogleOAuthError
          ? err.message
          : "Unable to verify Gmail connection right now.",
    };
  }
}

export async function syncGmailAccountAction(
  accountId: string,
  pageToken?: string | null,
): Promise<GmailSyncActionResult> {
  if (!accountId?.trim()) {
    return {
      success: false,
      message: "Missing Gmail account identifier.",
    };
  }

  try {
    const { account, stats } = await syncGmailAccountSentEmails(
      accountId.trim(),
      { pageToken },
    );
    const updatedMessages = await getSentApplicationMessagesForUser();
    revalidateGmailAndApplicationPaths();

    const parts: string[] = [
      `Scanned ${stats.scannedMessages} sent email${stats.scannedMessages === 1 ? "" : "s"}`,
      `${stats.importedCount} imported`,
    ];
    if (stats.needsReviewCount > 0) {
      parts.push(`${stats.needsReviewCount} needs review`);
    }
    if (stats.duplicateBlockedCount > 0) {
      parts.push(`${stats.duplicateBlockedCount} possible duplicate${stats.duplicateBlockedCount === 1 ? "" : "s"} blocked`);
    }
    if (stats.hasMorePages) {
      parts.push("more older emails available");
    }

    return {
      success: true,
      message: `Synced ${account.gmail_address}: ${parts.join(", ")}.`,
      account,
      stats,
      sentMessages: updatedMessages.messages,
    };
  } catch (err) {
    revalidatePath("/settings");
    return {
      success: false,
      message:
        err instanceof GoogleOAuthError
          ? err.message
          : "Unable to sync sent emails right now.",
    };
  }
}

export async function syncGmailRepliesAction(
  accountId: string,
  threadOffset?: number,
): Promise<GmailReplySyncActionResult> {
  if (!accountId?.trim()) {
    return {
      success: false,
      message: "Missing Gmail account identifier.",
    };
  }

  try {
    const { account, stats } = await syncGmailAccountReplies(accountId.trim(), {
      threadOffset,
    });
    const updatedMessages = await getSentApplicationMessagesForUser();
    revalidateGmailAndApplicationPaths();

    const summaryParts: string[] = [
      `Checked ${stats.threadsChecked} application thread${stats.threadsChecked === 1 ? "" : "s"}`,
      `${stats.newRepliesSaved} new repl${stats.newRepliesSaved === 1 ? "y" : "ies"} detected`,
    ];

    if (stats.interviewsDetected > 0) {
      summaryParts.push(`${stats.interviewsDetected} interview`);
    }
    if (stats.rejectionsDetected > 0) {
      summaryParts.push(`${stats.rejectionsDetected} rejection`);
    }
    if (stats.assessmentsDetected > 0) {
      summaryParts.push(`${stats.assessmentsDetected} assessment`);
    }
    if (stats.hasMoreThreads) {
      summaryParts.push("more older threads available");
    }

    return {
      success: true,
      message: `Checked replies for ${account.gmail_address}: ${summaryParts.join(", ")}.`,
      account,
      replyStats: stats,
      sentMessages: updatedMessages.messages,
    };
  } catch (err) {
    revalidatePath("/settings");
    return {
      success: false,
      message:
        err instanceof GoogleOAuthError
          ? err.message
          : "Unable to sync Gmail replies right now.",
    };
  }
}

export async function confirmSentMessageAction(input: {
  messageId: string;
  companyName: string;
  jobTitle: string;
  allowDuplicate?: boolean;
}): Promise<SentMessageReviewResult> {
  if (!input.messageId?.trim()) {
    return {
      success: false,
      message: "Missing sent message identifier.",
    };
  }

  try {
    const outcome = await confirmSentMessageAsApplication(input);
    const updatedMessages = await getSentApplicationMessagesForUser();
    revalidateGmailAndApplicationPaths();

    if (outcome.status === "duplicate_warning") {
      return {
        success: false,
        duplicateWarning: true,
        message:
          outcome.duplicateReason ??
          "A matching application already exists in your workspace.",
        sentMessages: updatedMessages.messages,
      };
    }

    return {
      success: true,
      message: `Saved ${input.companyName.trim()} — ${input.jobTitle.trim()} to your tracked applications.`,
      sentMessages: updatedMessages.messages,
    };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof GoogleOAuthError
          ? err.message
          : "Unable to confirm sent email application.",
    };
  }
}

export async function dismissSentMessageAction(
  messageId: string,
): Promise<SentMessageReviewResult> {
  if (!messageId?.trim()) {
    return {
      success: false,
      message: "Missing sent message identifier.",
    };
  }

  try {
    await dismissSentMessage(messageId.trim());
    const updatedMessages = await getSentApplicationMessagesForUser();
    revalidatePath("/settings");
    return {
      success: true,
      message: "Dismissed sent email from review queue.",
      sentMessages: updatedMessages.messages,
    };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof GoogleOAuthError
          ? err.message
          : "Unable to dismiss sent email.",
    };
  }
}

export async function disconnectGmailAccountAction(
  accountId: string,
): Promise<GmailActionResult> {
  if (!accountId?.trim()) {
    return {
      success: false,
      message: "Missing Gmail account identifier.",
    };
  }

  try {
    const account = await disconnectGmailAccountById(accountId.trim());
    revalidatePath("/settings");
    return {
      success: true,
      message: `Disconnected ${account.gmail_address}. Your existing application records and reply history remain preserved.`,
      account,
    };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof GoogleOAuthError
          ? err.message
          : "Unable to disconnect Gmail account.",
    };
  }
}
