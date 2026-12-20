"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, Sparkles, Trash2, Upload } from "lucide-react";

interface CvStatus {
  aiConfigured: boolean;
  cv: {
    fileName: string | null;
    updatedAt: string;
    characters: number;
    preview: string;
  } | null;
}

export function CvSection() {
  const [status, setStatus] = useState<CvStatus | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"upload" | "text" | "delete" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/ai/cv");
    if (response.ok) setStatus((await response.json()) as CvStatus);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (form: FormData, kind: "upload" | "text") => {
    setBusy(kind);
    setMessage(null);
    try {
      const response = await fetch("/api/ai/cv", { method: "POST", body: form });
      const data = (await response.json()) as { error?: string };
      if (response.ok) {
        setMessage({ ok: true, text: "CV eka save una ✓ Dan Ask HireFlow eke job description ekak paste karanna." });
        setText("");
        await load();
      } else {
        setMessage({ ok: false, text: data.error ?? "Save karanna bari una." });
      }
    } catch {
      setMessage({ ok: false, text: "Network error. Aye try karanna." });
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    void submit(form, "upload");
  };

  const onSaveText = () => {
    const form = new FormData();
    form.append("text", text);
    void submit(form, "text");
  };

  const onDelete = async () => {
    setBusy("delete");
    await fetch("/api/ai/cv", { method: "DELETE" });
    setBusy(null);
    setMessage(null);
    await load();
  };

  return (
    <section
      id="cv"
      className="rounded-2xl border border-white/[0.08] bg-[#0B1226]/80 p-5 backdrop-blur-xl sm:p-6"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/30 to-blue-500/30 ring-1 ring-violet-400/30">
          <Sparkles className="h-5 w-5 text-violet-200" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white">CV for AI job match</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Oyage CV eka save kalama, Ask HireFlow eke job description ekak paste karaddi
            match % ekak, missing skills saha CV tips denawa. CV eka penne oyata witharai.
          </p>
        </div>
      </div>

      {status && !status.aiConfigured && (
        <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          AI features thama on karala na: server eke <code>ANTHROPIC_API_KEY</code> eka
          danna ona. CV text eka danata save karanna puluwan.
        </p>
      )}

      {status?.cv ? (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                {status.cv.fileName ?? "Pasted CV text"}
              </p>
              <p className="text-xs text-slate-400">
                Saved {new Date(status.cv.updatedAt).toLocaleDateString("en-GB")} ·{" "}
                {status.cv.characters.toLocaleString()} characters
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-500">{status.cv.preview}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onDelete()}
            disabled={busy !== null}
            aria-label="Delete saved CV"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
          >
            {busy === "delete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        </div>
      ) : (
        status && <p className="mt-4 text-sm text-slate-400">Thama CV ekak save karala na.</p>
      )}

      <div className="mt-4 space-y-3">
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy !== null || (status !== null && !status.aiConfigured)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40"
        >
          {busy === "upload" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {busy === "upload" ? "CV eka kiyawanawa…" : status?.cv ? "Aluth CV PDF ekak upload karanna" : "CV PDF eka upload karanna"}
        </button>

        <details className="group">
          <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-200">
            Nathnam CV text eka paste karanna
          </summary>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={6}
            maxLength={20000}
            placeholder="CV eke text eka methana paste karanna…"
            className="mt-2 w-full rounded-xl border border-white/[0.08] bg-[#070B19] p-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-500/50 focus:outline-none"
          />
          <button
            type="button"
            onClick={onSaveText}
            disabled={busy !== null || text.trim().length < 100}
            className="mt-2 rounded-lg border border-white/[0.12] px-3 py-1.5 text-sm text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
          >
            {busy === "text" ? "Saving…" : "Save CV text"}
          </button>
        </details>

        {message && (
          <p className={message.ok ? "text-sm text-emerald-300" : "text-sm text-rose-300"}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
