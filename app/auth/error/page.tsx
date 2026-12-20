import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { HireFlowAuthBrandHeader } from "@/components/hireflow/auth-brand-panel";

export const metadata: Metadata = {
  title: "Authentication Error | HireFlow",
  description: "An authentication error occurred in HireFlow.",
};

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <p className="text-sm leading-relaxed text-slate-300">
      {params?.error
        ? `Authentication error: ${params.error}`
        : "An unspecified authentication error occurred. Please try signing in again."}
    </p>
  );
}

export default function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <HireFlowAuthBrandHeader centered />

      <div className="rounded-2xl border border-white/[0.1] bg-[#0B1224]/75 p-6 shadow-[0_24px_64px_rgba(2,6,23,0.7)] backdrop-blur-xl sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/25">
          <AlertTriangle className="h-5 w-5" />
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
          Authentication issue
        </h1>

        <div className="mt-2">
          <Suspense>
            <ErrorContent searchParams={searchParams} />
          </Suspense>
        </div>

        <div className="mt-6 border-t border-white/[0.07] pt-5">
          <Link
            href="/auth/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] text-sm font-medium text-white transition-colors hover:bg-white/[0.1]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
