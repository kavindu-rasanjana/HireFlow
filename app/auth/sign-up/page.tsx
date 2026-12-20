import type { Metadata } from "next";
import { HireFlowAuthShowcase } from "@/components/hireflow/auth-brand-panel";
import { SignUpForm } from "@/components/sign-up-form";

export const metadata: Metadata = {
  title: "Create Account | HireFlow",
  description:
    "Create your HireFlow account to discover jobs, track applications, and follow up on replies.",
};

export default function SignUpPage() {
  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-6">
        <HireFlowAuthShowcase />
      </div>
      <div className="mx-auto w-full max-w-md lg:col-span-6 lg:max-w-none">
        <SignUpForm />
      </div>
    </div>
  );
}
