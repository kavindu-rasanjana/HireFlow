import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractText, getDocumentProxy } from "unpdf";
import { isAiConfigured } from "@/lib/ai/client";
import { deleteCv, getStoredCv, saveCv } from "@/lib/ai/cv-store";
import { MAX_CV_TEXT_CHARS } from "@/lib/ai/features";

const MAX_PDF_BYTES = 5 * 1024 * 1024;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Whether a CV is saved (the text itself stays on the server). */
export async function GET() {
  const { supabase, user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const cv = await getStoredCv(supabase, user.id);
  return NextResponse.json({
    aiConfigured: isAiConfigured(),
    cv: cv
      ? {
          fileName: cv.file_name,
          updatedAt: cv.updated_at,
          characters: cv.cv_text.length,
          preview: cv.cv_text.slice(0, 280),
        }
      : null,
  });
}

/** Save a CV from pasted text or an uploaded PDF. */
export async function POST(request: NextRequest) {
  const { supabase, user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const file = form.get("file");
  const pastedText = form.get("text");
  let cvText = "";
  let fileName: string | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.type !== "application/pdf") {
      return NextResponse.json({ error: "PDF file ekak witharak upload karanna." }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: "PDF eka 5 MB walata wada adu wenna ona." }, { status: 400 });
    }
    // Read the PDF on the server: free, no AI needed.
    try {
      const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
      const { text } = await extractText(pdf, { mergePages: true });
      cvText = text
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, MAX_CV_TEXT_CHARS);
      fileName = file.name.slice(0, 200);
    } catch {
      return NextResponse.json(
        { error: "Me PDF eka kiyawanna bari una. CV text eka paste karanna." },
        { status: 422 },
      );
    }
    if (cvText.length < 100) {
      return NextResponse.json(
        {
          error:
            "Me PDF eken text hoyaganna bari una (scan karapu PDF ekak wenna puluwan). CV text eka paste karanna.",
        },
        { status: 422 },
      );
    }
  } else if (typeof pastedText === "string") {
    cvText = pastedText.trim();
  }

  if (cvText.length < 100) {
    return NextResponse.json(
      { error: "CV text eka godak keti. Sampurna CV eka paste karanna." },
      { status: 400 },
    );
  }
  if (cvText.length > MAX_CV_TEXT_CHARS) {
    return NextResponse.json(
      { error: `CV text eka characters ${MAX_CV_TEXT_CHARS} walata wada adu wenna ona.` },
      { status: 400 },
    );
  }

  const saveError = await saveCv(supabase, user.id, cvText, fileName);
  if (saveError) return NextResponse.json({ error: saveError }, { status: 500 });

  return NextResponse.json({ ok: true, characters: cvText.length, fileName });
}

export async function DELETE() {
  const { supabase, user } = await requireUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  await deleteCv(supabase, user.id);
  return NextResponse.json({ ok: true });
}
