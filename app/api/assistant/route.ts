import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  answerQuestion,
  type AssistantApplicationRow,
  type AssistantSavedJobRow,
} from "@/lib/assistant/engine";

const MAX_QUESTION_LENGTH = 300;

const BASE_COLUMNS =
  "id, company_name, job_title, status, applied_date, location, job_url";
const EXTENDED_COLUMNS = `${BASE_COLUMNS}, recipient_email`;
const REPLY_COLUMNS = `${EXTENDED_COLUMNS}, last_reply_at, reply_category`;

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
  try {
    const body = (await request.json()) as { message?: unknown };
    question = typeof body.message === "string" ? body.message.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (question.length > MAX_QUESTION_LENGTH) {
    return NextResponse.json(
      { error: `Question must be ${MAX_QUESTION_LENGTH} characters or fewer.` },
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

  const answer = answerQuestion(
    question,
    (applicationsResult.data ?? []) as AssistantApplicationRow[],
    savedResult.error ? [] : ((savedResult.data ?? []) as AssistantSavedJobRow[]),
  );

  return NextResponse.json(answer);
}
