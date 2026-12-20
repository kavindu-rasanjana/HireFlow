import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Reset Password | HireFlow",
  description: "Request a password reset email for your HireFlow account.",
};

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto w-full max-w-md">
      <ForgotPasswordForm />
    </div>
  );
}
