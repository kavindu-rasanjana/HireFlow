"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Link2Off,
  Mail,
  RefreshCw,
  Shield,
  Unplug,
} from "lucide-react";
import {
  disconnectGmailAccountAction,
  syncGmailAccountAction,
  syncGmailRepliesAction,
  verifyGmailConnectionAction,
} from "@/lib/gmail/actions";
import {
  GMAIL_SLOT_CONFIGS,
  type GmailAccountsLoadResult,
  type GmailAccountSlot,
  type GmailAccountSummary,
  type GmailConnectionStatus,
  type SentApplicationMessageItem,
  type SentApplicationsLoadResult,
} from "@/lib/gmail/types";
import { GmailSentApplicationsPanel } from "./gmail-sent-applications-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface OAuthCallbackFeedback {
  type: "success" | "error";
  message: string;
}

interface GmailSettingsSectionProps {
  initialData: GmailAccountsLoadResult;
  initialSentData: SentApplicationsLoadResult;
  oauthFeedback: OAuthCallbackFeedback | null;
}

function formatUtcTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

function getStatusBadgeProps(status: GmailConnectionStatus | "unlinked"): {
  label: string;
  className: string;
} {
  switch (status) {
    case "connected":
      return {
        label: "Connected",
        className:
          "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
      };
    case "reconnect_required":
      return {
        label: "Reconnect Required",
        className: "border-amber-500/30 bg-amber-500/15 text-amber-300",
      };
    case "sync_error":
      return {
        label: "Connection Error",
        className: "border-rose-500/30 bg-rose-500/15 text-rose-300",
      };
    case "disconnected":
      return {
        label: "Disconnected",
        className: "border-slate-500/30 bg-slate-500/15 text-slate-300",
      };
    default:
      return {
        label: "Not Connected",
        className: "border-white/10 bg-white/[0.05] text-slate-300",
      };
  }
}

export function GmailSettingsSection({
  initialData,
  initialSentData,
  oauthFeedback,
}: GmailSettingsSectionProps) {
  const [accounts, setAccounts] = useState<GmailAccountSummary[]>(
    initialData.accounts,
  );
  const [sentMessages, setSentMessages] = useState<
    SentApplicationMessageItem[]
  >(initialSentData.messages);
  const [banner, setBanner] = useState<OAuthCallbackFeedback | null>(
    oauthFeedback,
  );
  const [confirmDisconnectSlot, setConfirmDisconnectSlot] =
    useState<GmailAccountSlot | null>(null);
  const [activeAction, setActiveAction] = useState<{
    accountId: string;
    kind: "sync" | "sync_replies" | "verify" | "disconnect";
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const { migrationReady, configStatus, errorMessage } = initialData;
  const canLaunchOAuth = migrationReady && configStatus.isConfigured;

  function updateAccountInState(updated: GmailAccountSummary) {
    setAccounts((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      if (!exists) return [...prev, updated];
      return prev.map((item) => (item.id === updated.id ? updated : item));
    });
  }

  function handleSync(account: GmailAccountSummary, pageToken?: string | null) {
    setBanner(null);
    setActiveAction({ accountId: account.id, kind: "sync" });
    startTransition(async () => {
      const result = await syncGmailAccountAction(account.id, pageToken);
      if (result.account) {
        updateAccountInState(result.account);
      }
      if (result.sentMessages) {
        setSentMessages(result.sentMessages);
      }
      setBanner({
        type: result.success ? "success" : "error",
        message: result.message,
      });
      setActiveAction(null);
    });
  }

  function handleSyncReplies(
    account: GmailAccountSummary,
    threadOffset?: number,
  ) {
    setBanner(null);
    setActiveAction({ accountId: account.id, kind: "sync_replies" });
    startTransition(async () => {
      const result = await syncGmailRepliesAction(account.id, threadOffset);
      if (result.account) {
        updateAccountInState(result.account);
      }
      if (result.sentMessages) {
        setSentMessages(result.sentMessages);
      }
      setBanner({
        type: result.success ? "success" : "error",
        message: result.message,
      });
      setActiveAction(null);
    });
  }

  function handleVerify(account: GmailAccountSummary) {
    setBanner(null);
    setActiveAction({ accountId: account.id, kind: "verify" });
    startTransition(async () => {
      const result = await verifyGmailConnectionAction(account.id);
      if (result.account) {
        updateAccountInState(result.account);
      }
      setBanner({
        type: result.success ? "success" : "error",
        message: result.message,
      });
      setActiveAction(null);
    });
  }

  function handleDisconnect(account: GmailAccountSummary) {
    setBanner(null);
    setActiveAction({ accountId: account.id, kind: "disconnect" });
    startTransition(async () => {
      const result = await disconnectGmailAccountAction(account.id);
      if (result.account) {
        updateAccountInState(result.account);
      }
      setBanner({
        type: result.success ? "success" : "error",
        message: result.message,
      });
      setConfirmDisconnectSlot(null);
      setActiveAction(null);
    });
  }

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 p-6 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25">
              <Mail className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-white">
                  Gmail Integration
                </h2>
                <Badge
                  variant="outline"
                  className="border-blue-400/30 bg-blue-500/10 text-[11px] font-medium text-blue-200"
                >
                  Read-Only (gmail.readonly)
                </Badge>
              </div>
              <p className="max-w-2xl text-xs leading-relaxed text-slate-400">
                Connect both of your Gmail accounts independently via Google
                OAuth 2.0 with PKCE. Tokens are encrypted at rest on the server
                with AES-256-GCM and are never exposed to browser code.
                Disconnecting an account never deletes existing applications or
                reply history.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <Shield className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>Zero passwords stored · Read-only scope</span>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            className={`mt-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-xs ${
              banner.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : "border-rose-500/30 bg-rose-500/10 text-rose-200"
            }`}
          >
            {banner.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            )}
            <span className="leading-relaxed">{banner.message}</span>
          </div>
        )}

        {errorMessage && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{errorMessage}</span>
          </div>
        )}

        {!migrationReady && (
          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
            <p className="font-semibold text-amber-200">
              Database Migration Required
            </p>
            <p className="mt-1 leading-relaxed text-amber-100/85">
              Review and execute{" "}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-amber-200">
                supabase/migrations/003_gmail_integration.sql
              </code>{" "}
              in your Supabase SQL Editor before connecting Gmail accounts.
            </p>
          </div>
        )}

        {!configStatus.isConfigured && (
          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
            <p className="font-semibold text-amber-200">
              Google OAuth Server Configuration Pending
            </p>
            <p className="mt-1 leading-relaxed text-amber-100/85">
              Add the following environment variables to{" "}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-amber-200">
                .env.local
              </code>{" "}
              (and Vercel environment settings) to enable Gmail OAuth:
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {configStatus.missingEnvVars.map((envName) => (
                <code
                  key={envName}
                  className="rounded-md border border-amber-400/25 bg-black/30 px-2 py-1 font-mono text-[11px] text-amber-200"
                >
                  {envName}
                </code>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] text-amber-100/80">
              Authorized Redirect URI for Google Cloud Console:{" "}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-amber-200">
                {configStatus.redirectUri}
              </code>
            </p>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {GMAIL_SLOT_CONFIGS.map((slotConfig) => {
            const account = accounts.find(
              (item) => item.account_slot === slotConfig.slot,
            );
            const status = account?.connection_status ?? "unlinked";
            const badge = getStatusBadgeProps(status);
            const isConnected = status === "connected";
            const needsReconnect =
              status === "reconnect_required" || status === "sync_error";
            const isWorking =
              isPending && activeAction?.accountId === account?.id;
            const isSyncing = isWorking && activeAction?.kind === "sync";
            const isSyncingReplies =
              isWorking && activeAction?.kind === "sync_replies";
            const isVerifying = isWorking && activeAction?.kind === "verify";
            const connectedAtText = formatUtcTimestamp(
              account?.connected_at ?? null,
            );
            const disconnectedAtText = formatUtcTimestamp(
              account?.disconnected_at ?? null,
            );
            const lastSyncedText = formatUtcTimestamp(
              account?.last_synced_at ?? null,
            );
            const lastRepliesCheckedText = formatUtcTimestamp(
              account?.last_replies_checked_at ?? null,
            );
            const lastUpdatedText = formatUtcTimestamp(
              account?.updated_at ?? null,
            );
            const accountImportedCount = sentMessages.filter(
              (msg) =>
                msg.gmail_address_snapshot.toLowerCase() ===
                  (account?.gmail_address ?? slotConfig.targetEmail).toLowerCase() &&
                msg.import_status === "imported",
            ).length;
            const accountNeedsReviewCount = sentMessages.filter(
              (msg) =>
                msg.gmail_address_snapshot.toLowerCase() ===
                  (account?.gmail_address ?? slotConfig.targetEmail).toLowerCase() &&
                msg.import_status === "needs_review",
            ).length;

            return (
              <div
                key={slotConfig.slot}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 transition-colors hover:border-white/[0.14]"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                        {slotConfig.title}
                      </p>
                      <h3 className="break-all text-sm font-semibold text-white">
                        {account?.gmail_address ?? slotConfig.targetEmail}
                      </h3>
                    </div>
                    <Badge
                      variant="outline"
                      className={`shrink-0 text-[11px] font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </Badge>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-400">
                    {slotConfig.description}
                  </p>

                  {account ? (
                    <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-black/25 p-3 text-[11px] text-slate-300">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Scope</span>
                        <span className="font-mono text-slate-200">
                          gmail.readonly
                        </span>
                      </div>
                      {connectedAtText && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Connected</span>
                          <span>{connectedAtText}</span>
                        </div>
                      )}
                      {status === "disconnected" && disconnectedAtText && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Disconnected</span>
                          <span>{disconnectedAtText}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Sync Status</span>
                        <span className="capitalize text-slate-200">
                          {account.last_sync_status
                            ? account.last_sync_status.replace(/_/g, " ")
                            : "Ready"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Last Synced</span>
                        <span>{lastSyncedText ?? "Not synced yet"}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">
                          Last Replies Checked
                        </span>
                        <span>
                          {lastRepliesCheckedText ?? "Not checked yet"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">
                          Imported Applications
                        </span>
                        <span className="font-medium text-emerald-300">
                          {accountImportedCount} imported
                          {accountNeedsReviewCount > 0
                            ? ` · ${accountNeedsReviewCount} review`
                            : ""}
                        </span>
                      </div>
                      {account.last_sync_stats && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Last Scan</span>
                          <span className="text-slate-200">
                            {account.last_sync_stats.scannedMessages} sent ·{" "}
                            {account.last_sync_stats.cvEmailsDetected} CV match
                            {account.last_sync_stats.duplicateBlockedCount > 0
                              ? ` · ${account.last_sync_stats.duplicateBlockedCount} dup blocked`
                              : ""}
                          </span>
                        </div>
                      )}
                      {account.last_reply_sync_stats && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Reply Check</span>
                          <span className="text-slate-200">
                            {account.last_reply_sync_stats.threadsChecked}{" "}
                            threads ·{" "}
                            {account.last_reply_sync_stats.threadsWithReplies}{" "}
                            with replies
                            {account.last_reply_sync_stats.interviewsDetected >
                            0
                              ? ` · ${account.last_reply_sync_stats.interviewsDetected} interview`
                              : ""}
                          </span>
                        </div>
                      )}
                      {lastUpdatedText && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Last Checked</span>
                          <span>{lastUpdatedText}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-white/[0.08] bg-white/[0.015] p-3 text-[11px] text-slate-400">
                      Ready to connect{" "}
                      <span className="font-medium text-slate-200">
                        {slotConfig.targetEmail}
                      </span>{" "}
                      independently.
                    </div>
                  )}

                  {(account?.last_sync_error || account?.last_reply_sync_error) && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {account.last_reply_sync_error ?? account.last_sync_error}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-3 border-t border-white/[0.06] pt-4">
                  {confirmDisconnectSlot === slotConfig.slot && account ? (
                    <div className="space-y-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
                      <p className="text-[11px] leading-relaxed text-rose-100">
                        Disconnect{" "}
                        <span className="font-semibold">
                          {account.gmail_address}
                        </span>
                        ? OAuth tokens will be revoked and removed, while all
                        existing applications and reply history stay safe.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isWorking}
                          onClick={() => handleDisconnect(account)}
                          className="h-8 rounded-lg bg-rose-600 px-3 text-xs text-white hover:bg-rose-500"
                        >
                          {isWorking ? "Disconnecting..." : "Confirm Disconnect"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isWorking}
                          onClick={() => setConfirmDisconnectSlot(null)}
                          className="h-8 rounded-lg px-3 text-xs text-slate-300 hover:bg-white/[0.08] hover:text-white"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {!isConnected && (
                        canLaunchOAuth ? (
                          <Button
                            asChild
                            size="sm"
                            className="h-9 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 text-xs font-medium text-white shadow-md hover:from-violet-500 hover:to-blue-500"
                          >
                            <a href={`/api/gmail/connect?slot=${slotConfig.slot}`}>
                              <Link2 className="mr-1.5 h-3.5 w-3.5" />
                              {needsReconnect || status === "disconnected"
                                ? "Reconnect Gmail"
                                : "Connect Gmail"}
                            </a>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled
                            className="h-9 rounded-xl bg-white/10 px-4 text-xs text-slate-400"
                          >
                            <Link2 className="mr-1.5 h-3.5 w-3.5" />
                            Connect Gmail
                          </Button>
                        )
                      )}

                      {isConnected && account && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isWorking}
                            onClick={() => handleSync(account)}
                            className="h-9 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 text-xs font-medium text-white shadow-md hover:from-violet-500 hover:to-blue-500"
                          >
                            <RefreshCw
                              className={`mr-1.5 h-3.5 w-3.5 ${
                                isSyncing ? "animate-spin" : ""
                              }`}
                            />
                            {isSyncing ? "Syncing..." : "Sync Sent Emails"}
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isWorking}
                            onClick={() => handleSyncReplies(account)}
                            className="h-9 rounded-xl border-emerald-400/25 bg-emerald-500/10 px-3.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 hover:text-white"
                          >
                            <RefreshCw
                              className={`mr-1.5 h-3.5 w-3.5 ${
                                isSyncingReplies ? "animate-spin" : ""
                              }`}
                            />
                            {isSyncingReplies ? "Checking Replies..." : "Sync Replies"}
                          </Button>

                          {account.last_reply_sync_stats?.hasMoreThreads && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isWorking}
                              onClick={() =>
                                handleSyncReplies(
                                  account,
                                  account.last_reply_sync_stats?.nextThreadOffset,
                                )
                              }
                              className="h-9 rounded-xl border-emerald-400/20 bg-emerald-500/5 px-3 text-xs text-emerald-200 hover:bg-emerald-500/15"
                            >
                              Check Older Threads
                            </Button>
                          )}

                          {account.last_sync_stats?.hasMorePages &&
                            account.last_sync_stats.nextPageToken && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isWorking}
                                onClick={() =>
                                  handleSync(
                                    account,
                                    account.last_sync_stats?.nextPageToken,
                                  )
                                }
                                className="h-9 rounded-xl border-blue-400/25 bg-blue-500/10 px-3.5 text-xs text-blue-200 hover:bg-blue-500/20"
                              >
                                Sync Older Emails
                              </Button>
                            )}

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isWorking}
                            onClick={() => handleVerify(account)}
                            className="h-9 rounded-xl border-white/15 bg-white/[0.04] px-3.5 text-xs text-slate-200 hover:bg-white/[0.09] hover:text-white"
                          >
                            <RefreshCw
                              className={`mr-1.5 h-3.5 w-3.5 ${
                                isVerifying ? "animate-spin" : ""
                              }`}
                            />
                            {isVerifying ? "Checking..." : "Verify Connection"}
                          </Button>

                          {canLaunchOAuth && (
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-9 rounded-xl border-white/15 bg-white/[0.04] px-3.5 text-xs text-slate-200 hover:bg-white/[0.09] hover:text-white"
                            >
                              <a
                                href={`/api/gmail/connect?slot=${slotConfig.slot}`}
                              >
                                <Unplug className="mr-1.5 h-3.5 w-3.5" />
                                Reconnect
                              </a>
                            </Button>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isWorking}
                            onClick={() =>
                              setConfirmDisconnectSlot(slotConfig.slot)
                            }
                            className="h-9 rounded-xl px-3 text-xs text-rose-300 hover:bg-rose-500/15 hover:text-rose-200"
                          >
                            <Link2Off className="mr-1.5 h-3.5 w-3.5" />
                            Disconnect
                          </Button>
                        </>
                      )}

                      {needsReconnect && account && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isWorking}
                          onClick={() =>
                            setConfirmDisconnectSlot(slotConfig.slot)
                          }
                          className="h-9 rounded-xl px-3 text-xs text-rose-300 hover:bg-rose-500/15 hover:text-rose-200"
                        >
                          <Link2Off className="mr-1.5 h-3.5 w-3.5" />
                          Disconnect
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <GmailSentApplicationsPanel
        messages={sentMessages}
        onMessagesChange={setSentMessages}
        migration004Ready={initialSentData.migration004Ready}
        migration005Ready={initialSentData.migration005Ready}
      />
    </section>
  );
}
