import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/hireflow/app-shell";
import { RemindersView } from "@/components/hireflow/reminders-view";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getRemindersWorkspace } from "@/lib/reminders/actions";

export const metadata: Metadata = {
  title: "Reminders | HireFlow",
  description:
    "Manage application deadlines, follow-up reminders, interviews, and notification preferences.",
};

async function RemindersContent() {
  const {
    user,
    reminders,
    preferences,
    applications,
    savedJobs,
    error,
  } = await getRemindersWorkspace();

  const initialNowIso = new Date().toISOString();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <RemindersView
        initialReminders={reminders}
        initialPreferences={preferences}
        initialNowIso={initialNowIso}
        applications={applications}
        savedJobs={savedJobs}
        initialError={error}
      />
    </AppShell>
  );
}

export default function RemindersPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <RemindersContent />
    </Suspense>
  );
}
