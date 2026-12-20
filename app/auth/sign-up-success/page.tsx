import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MailCheck } from "lucide-react";
import { HireFlowAuthBrandHeader } from "@/components/hireflow/auth-brand-panel";

export const metadata: Metadata = {
  title: "Confirm Email | HireFlow",
  description: "Check your email inbox to confirm your HireFlow account.",
};

export default function SignUpSuccessPage() {
  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <HireFlowAuthBrandHeader centered />

      <div className="rounded-2xl border border-white/[0.1] bg-[#0B1224]/75 p-6 shadow-[0_24px_64px_rgba(2,6,23,0.7)] backdrop-blur-xl sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
          <MailCheck className="h-5 w-5" />
        </div>

        <div className="mt-4 space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Check your email
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Your HireFlow account has been created. Please open the confirmation
            link in your inbox to activate your account and continue to your
            dashboard.
          </p>
        </div>

        <div className="mt-6 border-t border-white/[0.07] pt-5">
          <Link
            href="/auth/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-all hover:from-violet-500 hover:to-blue-500"
          >
            <span>Go to Sign In</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
