"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HireFlowAuthBrandHeader } from "./hireflow/auth-brand-panel";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showRepeatPassword, setShowRepeatPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== repeatPassword) {
      setError("Passwords do not match.");
      return;
    }

    const supabase = createClient();
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (signUpError) throw signUpError;

      if (data.session) {
        setSuccessMessage("Account created! Redirecting to your dashboard...");
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setSuccessMessage(
        "Account created! Check your inbox to confirm your email.",
      );
      router.push("/auth/sign-up-success");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create account right now.",
      );
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("w-full", className)} {...props}>
      <div className="mb-6 flex justify-center lg:hidden">
        <HireFlowAuthBrandHeader centered />
      </div>

      <div className="rounded-2xl border border-white/[0.1] bg-[#0B1224]/75 p-6 shadow-[0_24px_64px_rgba(2,6,23,0.7)] backdrop-blur-xl sm:p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Create your account
          </h1>
          <p className="text-sm text-slate-400">
            Start tracking applications in HireFlow
          </p>
        </div>

        <form onSubmit={handleSignUp} className="mt-6 space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="signup-email" className="text-xs font-medium text-slate-200">
              Email Address
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                disabled={isLoading}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 rounded-xl border-white/10 bg-[#070C1A]/80 pl-10 text-sm text-white placeholder:text-slate-500 focus-visible:border-violet-400/60 focus-visible:ring-violet-500/40"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="signup-password"
              className="text-xs font-medium text-slate-200"
            >
              Password
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 6 characters"
                required
                minLength={6}
                disabled={isLoading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 rounded-xl border-white/10 bg-[#070C1A]/80 pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus-visible:border-violet-400/60 focus-visible:ring-violet-500/40"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                disabled={isLoading}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-violet-400"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="signup-repeat-password"
              className="text-xs font-medium text-slate-200"
            >
              Confirm Password
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="signup-repeat-password"
                type={showRepeatPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                required
                minLength={6}
                disabled={isLoading}
                value={repeatPassword}
                onChange={(e) => setRepeatPassword(e.target.value)}
                className="h-11 rounded-xl border-white/10 bg-[#070C1A]/80 pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus-visible:border-violet-400/60 focus-visible:ring-violet-500/40"
              />
              <button
                type="button"
                onClick={() => setShowRepeatPassword((prev) => !prev)}
                aria-label={
                  showRepeatPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                aria-pressed={showRepeatPassword}
                disabled={isLoading}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-violet-400"
              >
                {showRepeatPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span className="leading-relaxed">{successMessage}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={isLoading}
            className="h-11 w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-all hover:from-violet-500 hover:to-blue-500"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </form>

        <div className="mt-6 border-t border-white/[0.07] pt-5 text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link
            href="/auth/login"
            className="font-semibold text-violet-300 transition-colors hover:text-violet-200"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
