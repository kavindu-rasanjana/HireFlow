import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/hireflow/app-shell";
import { ApplicationsManager } from "@/components/hireflow/applications-manager";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getWorkspaceApplications } from "@/lib/applications/queries";

export const metadata: Metadata = {
  title: "Applications | HireFlow",
  description:
    "Search, filter, add, edit, and manage your job applications in HireFlow.",
};

async function ApplicationsContent() {
  const { user, applications, error } = await getWorkspaceApplications();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <ApplicationsManager
        initialApplications={applications}
        initialError={error}
      />
    </AppShell>
  );
}

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <ApplicationsContent />
    </Suspense>
  );
}
