import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/hireflow/app-shell";
import { SavedJobsView } from "@/components/hireflow/saved-jobs-view";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getSavedJobsWorkspace } from "@/lib/saved-jobs/actions";

export const metadata: Metadata = {
  title: "Saved Jobs | HireFlow",
  description:
    "Review saved job opportunities, set deadline reminders, and track applications.",
};

async function SavedJobsContent() {
  const { user, savedJobs, error } = await getSavedJobsWorkspace();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <SavedJobsView initialSavedJobs={savedJobs} initialError={error} />
    </AppShell>
  );
}

export default function SavedJobsPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <SavedJobsContent />
    </Suspense>
  );
}
