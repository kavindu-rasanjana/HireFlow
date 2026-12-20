import type { Metadata } from "next";
import { HireFlowAuthShowcase } from "@/components/hireflow/auth-brand-panel";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = {
  title: "Sign In | HireFlow",
  description:
    "Sign in to your HireFlow job application tracking and Gmail sync workspace.",
};

export default function LoginPage() {
  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-6">
        <HireFlowAuthShowcase />
      </div>
      <div className="mx-auto w-full max-w-md lg:col-span-6 lg:max-w-none">
        <LoginForm />
      </div>
    </div>
  );
}
