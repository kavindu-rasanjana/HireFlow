import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/hireflow/app-shell";
import { KanbanBoard } from "@/components/hireflow/kanban-board";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getWorkspaceApplications } from "@/lib/applications/queries";

export const metadata: Metadata = {
  title: "Kanban Board | HireFlow",
  description:
    "Drag and drop job applications across pipeline stages in HireFlow.",
};

async function KanbanContent() {
  const { user, applications, error } = await getWorkspaceApplications();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <KanbanBoard
        initialApplications={applications}
        initialError={error}
      />
    </AppShell>
  );
}

export default function KanbanPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <KanbanContent />
    </Suspense>
  );
}
