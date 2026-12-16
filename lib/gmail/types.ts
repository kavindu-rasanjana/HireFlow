export const GMAIL_ACCOUNT_SLOTS = ["primary", "secondary"] as const;

export type GmailAccountSlot = (typeof GMAIL_ACCOUNT_SLOTS)[number];

export interface GmailSlotConfig {
  slot: GmailAccountSlot;
  title: string;
  targetEmail: string;
  description: string;
}

export const GMAIL_SLOT_CONFIGS: readonly GmailSlotConfig[] = [
  {
    slot: "primary",
    title: "Primary Gmail Account",
    targetEmail: "kavindu20rasanjana@gmail.com",
    description:
      "Connect your primary Gmail inbox using read-only Google OAuth 2.0 access.",
  },
  {
    slot: "secondary",
    title: "Secondary Gmail Account",
    targetEmail: "kavindu2001rasanjana@gmail.com",
    description:
      "Connect your secondary Gmail inbox independently for cross-account tracking.",
  },
] as const;

export const GMAIL_CONNECTION_STATUSES = [
  "connected",
  "disconnected",
  "reconnect_required",
  "sync_error",
] as const;

export type GmailConnectionStatus = (typeof GMAIL_CONNECTION_STATUSES)[number];

export interface GmailSyncStats {
  scannedMessages: number;
  cvEmailsDetected: number;
  jobApplicationsDetected: number;
  importedCount: number;
  needsReviewCount: number;
  duplicateBlockedCount: number;
  skippedExistingCount: number;
  skippedNonJobCount: number;
  pagesProcessed: number;
  hasMorePages: boolean;
  nextPageToken: string | null;
}

export type SentApplicationConfidence = "high" | "medium" | "low";

export type SentApplicationImportStatus =
  | "imported"
  | "needs_review"
  | "duplicate_blocked"
  | "dismissed";

export const REPLY_CATEGORIES = [
  "interview_invitation",
  "rejection",
  "assessment_invitation",
  "additional_info_requested",
  "application_received",
  "general_response",
  "automatic_reply",
  "needs_review",
] as const;

export type ReplyCategory = (typeof REPLY_CATEGORIES)[number];

export const REPLY_CATEGORY_LABELS: Record<ReplyCategory, string> = {
  interview_invitation: "Interview Invitation",
  rejection: "Rejection",
  assessment_invitation: "Assessment / Technical Test",
  additional_info_requested: "Additional Information Requested",
  application_received: "Application Received / Acknowledgement",
  general_response: "General Response",
  automatic_reply: "Automatic Reply",
  needs_review: "Needs Review",
};

export const EMAIL_RESPONSE_STATUSES = [
  "awaiting_reply",
  "reply_received",
  "interview",
  "rejected",
  "assessment",
  "needs_review",
] as const;

export type EmailResponseStatus = (typeof EMAIL_RESPONSE_STATUSES)[number];

export const EMAIL_RESPONSE_STATUS_LABELS: Record<
  EmailResponseStatus,
  string
> = {
  awaiting_reply: "Awaiting Reply",
  reply_received: "Reply Received",
  interview: "Interview",
  rejected: "Rejected",
  assessment: "Assessment",
  needs_review: "Needs Review",
};

export interface GmailReplySyncStats {
  threadsChecked: number;
  incomingMessagesScanned: number;
  newRepliesSaved: number;
  skippedExistingReplies: number;
  threadsWithReplies: number;
  interviewsDetected: number;
  rejectionsDetected: number;
  assessmentsDetected: number;
  hasMoreThreads: boolean;
  nextThreadOffset: number;
}

export interface GmailReplyDashboardStats {
  trackedGmailApplications: number;
  totalReplies: number;
  awaitingReplies: number;
  interviews: number;
  rejections: number;
  assessments: number;
  needsReview: number;
  migrationReady: boolean;
}

export interface SentApplicationMessageItem {
  id: string;
  gmail_account_id: string | null;
  gmail_address_snapshot: string;
  application_id: string | null;
  gmail_message_id: string;
  gmail_thread_id: string;
  recipient_email: string | null;
  email_subject: string | null;
  sent_at: string | null;
  extracted_company: string | null;
  extracted_title: string | null;
  extracted_job_url: string | null;
  confidence: SentApplicationConfidence;
  import_status: SentApplicationImportStatus;
  duplicate_of_application_id: string | null;
  duplicate_reason: string | null;
  attachment_filenames: string[];
  attachment_mime_types: string[];
  attachment_count: number;
  sanitized_snippet: string | null;
  response_status: EmailResponseStatus;
  latest_reply_category: ReplyCategory | null;
  latest_reply_at: string | null;
  latest_reply_sender: string | null;
  latest_reply_subject: string | null;
  latest_reply_snippet: string | null;
  reply_count: number;
  created_at: string;
}

export interface SentApplicationsLoadResult {
  messages: SentApplicationMessageItem[];
  migration004Ready: boolean;
  migration005Ready: boolean;
  errorMessage: string | null;
}

export interface GmailAccountSummary {
  id: string;
  account_slot: GmailAccountSlot;
  gmail_address: string;
  connection_status: GmailConnectionStatus;
  granted_scope: string;
  token_expires_at: string | null;
  has_refresh_token: boolean;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  last_sync_stats: GmailSyncStats | null;
  last_replies_checked_at: string | null;
  last_reply_sync_status: string | null;
  last_reply_sync_error: string | null;
  last_reply_sync_stats: GmailReplySyncStats | null;
  connected_at: string | null;
  disconnected_at: string | null;
  updated_at: string;
}

export interface GmailOAuthConfigStatus {
  isConfigured: boolean;
  missingEnvVars: string[];
  redirectUri: string;
}

export interface GmailAccountsLoadResult {
  accounts: GmailAccountSummary[];
  migrationReady: boolean;
  errorMessage: string | null;
  configStatus: GmailOAuthConfigStatus;
}

export function isGmailAccountSlot(value: string): value is GmailAccountSlot {
  return value === "primary" || value === "secondary";
}

export function getSlotDefaultEmail(slot: GmailAccountSlot): string {
  return (
    GMAIL_SLOT_CONFIGS.find((config) => config.slot === slot)?.targetEmail ?? ""
  );
}
