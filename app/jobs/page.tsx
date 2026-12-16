import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/hireflow/app-shell";
import { JobsDiscoveryView } from "@/components/hireflow/jobs-discovery-view";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getAuthenticatedWorkspaceUser } from "@/lib/applications/queries";
import { getJobDiscoveryFeed } from "@/lib/jobs/fetchers";
import { getSavedJobsForUser } from "@/lib/saved-jobs/actions";

export const metadata: Metadata = {
  title: "Job Discovery | HireFlow",
  description:
    "Discover vacancies across approved remote APIs, official company career boards, and Sri Lankan job portals.",
};

async function JobsDiscoveryContent() {
  const { supabase, user } = await getAuthenticatedWorkspaceUser();

  const [feed, saved] = await Promise.all([
    getJobDiscoveryFeed(),
    getSavedJobsForUser(supabase, user.id),
  ]);

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <JobsDiscoveryView
        initialListings={feed.listings}
        activeSources={feed.activeSources}
        initialSavedJobs={saved.savedJobs}
        feedWarning={feed.feedWarning}
      />
    </AppShell>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <JobsDiscoveryContent />
    </Suspense>
  );
}
