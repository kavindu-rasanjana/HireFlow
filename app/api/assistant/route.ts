import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  answerQuestion,
  type AssistantAnswer,
  type AssistantApplicationRow,
  type AssistantMatchCard,
  type AssistantSavedJobRow,
} from "@/lib/assistant/engine";
import { findDuplicateCandidates } from "@/lib/applications/dedupe";
import { describeAiError, isAiConfigured } from "@/lib/ai/client";
import { getStoredCv } from "@/lib/ai/cv-store";
import {
  answerFreeFormQuestion,
  matchCvToJob,
  MAX_JOB_TEXT_CHARS,
  parseJobDescription,
} from "@/lib/ai/features";
import type { AssistantJobResult } from "@/lib/ai/types";
import { answerInsightQuestion } from "@/lib/assistant/insights";
import { writeApplicationEmail } from "@/lib/assistant/email-writer";
import { matchCvLocally, parseJobLocally } from "@/lib/assistant/jd-parser";
import { extractSkills } from "@/lib/assistant/skills";

// AI answers (job parsing + CV match) can take a while.
export const maxDuration = 60;

const BASE_COLUMNS =
  "id, company_name, job_title, status, applied_date, location, job_url";
const EXTENDED_COLUMNS = `${BASE_COLUMNS}, recipient_email, application_method`;
const REPLY_COLUMNS = `${EXTENDED_COLUMNS}, last_reply_at, reply_category`;

const JOB_POSTING_HINT_RE =
  /\b(responsibilit|requirement|qualification|we are (?:looking|hiring)|job description|key skills|what you.ll do|who you are|apply (?:now|before|by)|closing date|deadline|vacanc|years? of experience|internship|benefits)/i;

interface AssistantResponse extends AssistantAnswer {
  job?: AssistantJobResult;
  aiUsed?: boolean;
}

type ApplicationRow = AssistantApplicationRow & { application_method?: string | null };

function looksLikeJobPosting(text: string): boolean {
  if (text.length >= 400) return true;
  if (text.length < 120) return false;
  return JOB_POSTING_HINT_RE.test(text) || extractSkills(text).length >= 3;
}

function line(...parts: (string | null | undefined)[]): string {
  return parts.map((part) => (part ? part.replace(/\s*\|\s*/g, " / ") : "-")).join(" | ");
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }

  let question = "";
  let forceJob = false;
  try {
    const body = (await request.json()) as { message?: unknown; mode?: unknown };
    question = typeof body.message === "string" ? body.message.trim() : "";
    // "Job match" mode in the chat: treat the message as a job description.
    forceJob = body.mode === "job";
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (question.length > MAX_JOB_TEXT_CHARS) {
    return NextResponse.json(
      { error: `Message eka characters ${MAX_JOB_TEXT_CHARS} walata wada adu wenna ona.` },
      { status: 400 },
    );
  }

  // Newer columns exist only once later migrations have run: try the richest
  // column set first and fall back step by step.
  let applicationsResult = await supabase
    .from("applications")
    .select(REPLY_COLUMNS)
    .eq("user_id", user.id)
    .order("applied_date", { ascending: false })
    .order("created_at", { ascending: false });

  for (const columns of [EXTENDED_COLUMNS, BASE_COLUMNS]) {
    if (!applicationsResult.error) break;
    applicationsResult = (await supabase
      .from("applications")
      .select(columns)
      .eq("user_id", user.id)
      .order("applied_date", { ascending: false })
      .order("created_at", { ascending: false })) as typeof applicationsResult;
  }

  if (applicationsResult.error) {
    return NextResponse.json(
      { error: "Could not load your applications right now." },
      { status: 500 },
    );
  }

  const savedResult = await supabase
    .from("saved_jobs")
    .select("id, company_name, job_title, location, source_url, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const applications = (applicationsResult.data ?? []) as ApplicationRow[];
  const savedJobs = savedResult.error
    ? []
    : ((savedResult.data ?? []) as AssistantSavedJobRow[]);
  const aiReady = isAiConfigured();

  // 1. A pasted job description: extract details, check duplicates, match CV.
  //    Uses Claude when an API key is set, otherwise the free rule-based parser.
  if (forceJob || looksLikeJobPosting(question)) {
    try {
      const details = aiReady
        ? await parseJobDescription(question)
        : parseJobLocally(question, { force: forceJob });
      if (details) {
        const cv = await getStoredCv(supabase, user.id);
        const match = cv
          ? aiReady
            ? await matchCvToJob(cv.cv_text, details, question)
            : matchCvLocally(cv.cv_text, details)
          : null;
        const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
        const email = cv
          ? writeApplicationEmail(details, cv.cv_text, match, {
              name: meta.full_name ?? meta.name ?? null,
              email: user.email ?? null,
            })
          : null;

        const duplicates: AssistantMatchCard[] =
          details.company_name && details.job_title
            ? findDuplicateCandidates(
                {
                  company_name: details.company_name,
                  job_title: details.job_title,
                  job_url: details.job_url,
                  location: details.location,
                },
                applications.map((app) => ({ ...app, status: app.status })),
                savedJobs.map((job) => ({
                  ...job,
                  canonical_url: null,
                  source_name: "Saved",
                })),
              ).map((dup) => ({
                kind: dup.kind,
                id: dup.id,
                company_name: dup.company_name,
                job_title: dup.job_title,
                status: dup.status,
                date: dup.applied_date ?? new Date().toISOString(),
                location: dup.location,
                url: null,
              }))
            : [];

        const title = [details.job_title, details.company_name].filter(Boolean).join(" @ ");
        const scoreLine = match
          ? `\n🎯 ${match.ats_score !== undefined ? `ATS score: ${match.ats_score}% · ` : ""}CV match: ${match.score}%. ${match.verdict}`
          : "\nATS / CV match score ekak ganna Profile eke oyage CV eka save karanna.";
        const reply =
          (duplicates.length > 0
            ? `⚠️ ${title || "Me job eka"}: oya meeta kalin apply karala / save karala thiyenawa.`
            : `📄 Job details hoyagaththa: ${title || "role eka"}.`) +
          scoreLine +
          (email
            ? `\n✉️ Application email eka pahala hadala thiyenawa${details.apply_email ? ` (${details.apply_email} ta)` : ""}. Check karala "Open in Gmail" click karanna.`
            : "");

        const response: AssistantResponse = {
          reply,
          matches: duplicates,
          handled: true,
          job: { details, match, hasCv: Boolean(cv), email },
          aiUsed: aiReady,
        };
        return NextResponse.json(response);
      }
      if (forceJob) {
        return NextResponse.json({
          reply:
            "Me text eken job eka hoyaganna bari una. Sampurna job description eka (role eka, requirements / skills ekka) paste karanna.",
          matches: [],
          handled: true,
        } satisfies AssistantResponse);
      }
      // Not a job posting: answer it as a normal question below.
    } catch (error) {
      return NextResponse.json({ error: describeAiError(error) }, { status: 502 });
    }
  }

  // 2. Fast lookups (company / status / counts / recent): no AI needed.
  const answer = answerQuestion(question, applications, savedJobs);
  if (answer.handled) {
    return NextResponse.json(answer satisfies AssistantResponse);
  }

  // 3. Anything else: free statistics from the user's own data, or Claude
  //    when an API key is set.
  if (!aiReady) {
    return NextResponse.json(
      answerInsightQuestion(question, applications, savedJobs) satisfies AssistantResponse,
    );
  }
  try {
    const cv = await getStoredCv(supabase, user.id);
    const reply = await answerFreeFormQuestion(question, {
      today: new Date().toISOString().slice(0, 10),
      hasCv: Boolean(cv),
      applicationLines: applications.slice(0, 400).map((app) =>
        line(
          app.company_name,
          app.job_title,
          app.status,
          app.applied_date,
          app.application_method,
          app.recipient_email,
          app.last_reply_at ? `${app.last_reply_at.slice(0, 10)} (${app.reply_category ?? "reply"})` : null,
        ),
      ),
      savedJobLines: savedJobs
        .slice(0, 200)
        .map((job) => line(job.company_name, job.job_title, job.created_at.slice(0, 10))),
    });
    const response: AssistantResponse = { reply, matches: [], handled: true, aiUsed: true };
    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json({ error: describeAiError(error) }, { status: 502 });
  }
}
