import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/hireflow/app-shell";
import { DashboardView } from "@/components/hireflow/dashboard-view";
import { WorkspaceSkeleton } from "@/components/hireflow/workspace-skeleton";
import { getDashboardData } from "@/lib/applications/queries";

export const metadata: Metadata = {
  title: "Dashboard | HireFlow",
  description:
    "View your job application statistics, analytics, and recent activity in HireFlow.",
};

async function DashboardContent() {
  const {
    user,
    applications,
    recentActivity,
    upcomingReminders,
    gmailReplyStats,
    error,
    activityError,
  } = await getDashboardData();

  return (
    <AppShell userEmail={user.email} userName={user.fullName}>
      <DashboardView
        userName={user.fullName}
        userEmail={user.email}
        initialApplications={applications}
        initialRecentActivity={recentActivity}
        initialUpcomingReminders={upcomingReminders}
        initialGmailReplyStats={gmailReplyStats}
        initialError={error}
        initialActivityError={activityError}
      />
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
