"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Bookmark,
  Bot,
  Briefcase,
  ExternalLink,
  FileSearch,
  Loader2,
  MessageCircle,
  Send,
  X,
} from "lucide-react";
import { AssistantJobCard } from "@/components/hireflow/assistant-job-card";
import { StatusBadge } from "@/components/hireflow/status-badge";
import { isApplicationStatus } from "@/lib/applications/types";
import type { AssistantAnswer, AssistantMatchCard } from "@/lib/assistant/engine";
import type { AssistantJobResult } from "@/lib/ai/types";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  matches?: AssistantMatchCard[];
  job?: AssistantJobResult;
  isError?: boolean;
}

const SUGGESTIONS = [
  "WSO2 ekata apply karalada?",
  "Mama wadiyenma apply karala thiyenne mona wage roles walatada?",
  "Interview stage eke thiyena ewa",
];

const WELCOME: ChatMessage = {
  id: 0,
  role: "assistant",
  text:
    "Ayubowan! 👋 Mama Ask HireFlow.\n• Company name ekak type karanna: kalin apply karalada kiyala kiyannam.\n• Job description ekak paste karanna: details hoyala, oyage CV ekata kochchara match da kiyannam.\n• Oyage job search eka gana ona prashnayak ahanna.",
};

function formatCardDate(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function MatchCard({ match }: { match: AssistantMatchCard }) {
  const isApplication = match.kind === "application";
  const Icon = isApplication ? Briefcase : Bookmark;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0B1226]/90 p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-300" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-white">{match.job_title}</p>
            <p className="truncate text-slate-400">
              {match.company_name}
              {match.location ? ` · ${match.location}` : ""}
            </p>
          </div>
        </div>
        {isApplication && match.status && isApplicationStatus(match.status) ? (
          <StatusBadge status={match.status} />
        ) : (
          <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
            Saved
          </span>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span>
          {isApplication ? "Applied" : "Saved"} {formatCardDate(match.date)}
          {match.last_reply_at ? ` · Reply ${formatCardDate(match.last_reply_at)}` : ""}
        </span>
        <span className="flex items-center gap-2">
          <Link
            href={isApplication ? "/applications" : "/saved-jobs"}
            className="text-violet-300 hover:text-violet-200"
          >
            Open
          </Link>
          {match.url && (
            <a
              href={match.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open job posting"
              className="text-slate-400 hover:text-white"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </span>
      </div>
    </div>
  );
}

export function AssistantChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [jobMode, setJobMode] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const nextId = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || isSending) return;

    setMessages((prev) => [
      ...prev,
      { id: nextId.current++, role: "user", text: question },
    ]);
    setInput("");
    setIsSending(true);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, mode: jobMode ? "job" : undefined }),
      });
      const data = (await response.json()) as Partial<AssistantAnswer> & {
        error?: string;
        job?: AssistantJobResult;
      };

      setMessages((prev) => [
        ...prev,
        response.ok
          ? {
              id: nextId.current++,
              role: "assistant",
              text: data.reply ?? "",
              matches: data.matches ?? [],
              job: data.job,
            }
          : {
              id: nextId.current++,
              role: "assistant",
              text: data.error ?? "Something went wrong. Please try again.",
              isError: true,
            },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "assistant",
          text: "Network error. Please check your connection and try again.",
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
      setJobMode(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Ask HireFlow assistant"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 via-purple-600 to-blue-500 text-white shadow-lg shadow-violet-950/60 ring-1 ring-white/20 transition-transform hover:scale-105"
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label="Ask HireFlow assistant"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[min(640px,calc(100vh-1.5rem))] flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#070B19]/95 text-slate-100 shadow-2xl shadow-black/60 backdrop-blur-xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[420px]"
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-blue-500">
                <Bot className="h-4 w-4 text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">Ask HireFlow</p>
                <p className="text-[11px] text-slate-400">
                  Searches your applications &amp; saved jobs
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
            aria-live="polite"
          >
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "flex flex-col gap-2",
                  message.role === "user" ? "items-end" : "items-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                    message.role === "user"
                      ? "rounded-br-md bg-gradient-to-r from-violet-600 to-blue-600 text-white"
                      : message.isError
                        ? "rounded-bl-md border border-rose-500/30 bg-rose-500/10 text-rose-200"
                        : "rounded-bl-md bg-white/[0.06] text-slate-100",
                  )}
                >
                  {message.text}
                </div>
                {message.job && (
                  <div className="w-full max-w-[92%]">
                    <AssistantJobCard job={message.job} />
                  </div>
                )}
                {message.matches && message.matches.length > 0 && (
                  <div className="w-full max-w-[88%] space-y-2">
                    {message.matches.map((match) => (
                      <MatchCard key={`${match.kind}-${match.id}`} match={match} />
                    ))}
                  </div>
                )}
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Balanawa… (job description ekak nam thappara 10-30k yai)
              </div>
            )}

            {messages.length === 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void send(suggestion)}
                    className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-200 hover:bg-violet-500/20"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-white/[0.07] px-3 pt-2.5">
            <button
              type="button"
              onClick={() => {
                setJobMode((value) => !value);
                inputRef.current?.focus();
              }}
              aria-pressed={jobMode}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                jobMode
                  ? "border-violet-400 bg-violet-500/25 text-white"
                  : "border-white/[0.12] text-slate-300 hover:bg-white/[0.06]",
              )}
            >
              <FileSearch className="h-3.5 w-3.5" />
              Job match / ATS score
            </button>
            {jobMode && (
              <span className="text-[11px] text-violet-200">Job description eka paste karala Enter karanna</span>
            )}
          </div>
          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 p-3 pt-2"
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(input);
                }
              }}
              rows={input.length > 80 || input.includes("\n") ? 4 : 1}
              maxLength={15000}
              placeholder={
                jobMode
                  ? "Job description eka methana paste karanna…"
                  : "Company name ekak, prashnayak, nathnam job description ekak…"
              }
              aria-label="Ask about a company"
              className="max-h-40 min-h-10 flex-1 resize-none rounded-xl border border-white/[0.08] bg-[#0B1226] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-500/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
