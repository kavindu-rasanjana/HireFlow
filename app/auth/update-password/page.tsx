import type { Metadata } from "next";
import { UpdatePasswordForm } from "@/components/update-password-form";

export const metadata: Metadata = {
  title: "Update Password | HireFlow",
  description: "Set a new password for your HireFlow account.",
};

export default function UpdatePasswordPage() {
  return (
    <div className="mx-auto w-full max-w-md">
      <UpdatePasswordForm />
    </div>
  );
}
