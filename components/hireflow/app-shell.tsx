"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Bookmark,
  Briefcase,
  Columns3,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { AssistantChat } from "@/components/hireflow/assistant-chat";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AppShellProps {
  userEmail: string;
  userName?: string | null;
  children: React.ReactNode;
}

const WORKSPACE_NAV = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/jobs",
    label: "Job Discovery",
    icon: Compass,
  },
  {
    href: "/saved-jobs",
    label: "Saved Jobs",
    icon: Bookmark,
  },
  {
    href: "/applications",
    label: "Applications",
    icon: Briefcase,
  },
  {
    href: "/kanban",
    label: "Kanban Board",
    icon: Columns3,
  },
  {
    href: "/reminders",
    label: "Reminders",
    icon: Bell,
  },
  {
    href: "/analytics",
    label: "Analytics",
    icon: BarChart3,
  },
] as const;

const ACCOUNT_NAV = [
  {
    href: "/profile",
    label: "Profile",
    icon: User,
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
  },
] as const;

export function AppShell({ userEmail, userName, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const displayName = userName || userEmail.split("@")[0] || "User";
  const userInitial = (displayName.trim()[0] ?? "U").toUpperCase();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push("/auth/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const renderNavLink = (
    item: { href: string; label: string; icon: React.ComponentType<{ className?: string }> },
    collapsed: boolean,
    onNavigate?: () => void,
  ) => {
    const isActive =
      pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        className={cn(
          "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
          collapsed && "justify-center px-2",
          isActive
            ? "bg-gradient-to-r from-violet-600/90 to-blue-600/80 text-white shadow-md shadow-violet-950/50 ring-1 ring-white/15"
            : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4 shrink-0 transition-transform duration-200",
            isActive
              ? "text-white"
              : "text-slate-400 group-hover:scale-105 group-hover:text-violet-300",
          )}
        />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  const renderSidebarContent = (
    collapsed: boolean,
    onNavigate?: () => void,
  ) => (
    <div className="flex h-full flex-col bg-[#070B19]/82 text-slate-100 backdrop-blur-xl">
      {/* Brand header */}
      <div
        className={cn(
          "flex h-16 items-center border-b border-white/[0.07] px-4",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-3 focus:outline-none"
          title="HireFlow Dashboard"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-purple-600 to-blue-500 shadow-md shadow-violet-950/70 ring-1 ring-white/15">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          {!collapsed && (
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-white">
                HireFlow
              </span>
              <span className="text-[11px] font-medium text-violet-300/80">
                Career OS
              </span>
            </div>
          )}
        </Link>

        {!onNavigate && !collapsed && (
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}

        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {!onNavigate && collapsed && (
        <div className="hidden justify-center border-b border-white/[0.06] py-2.5 lg:flex">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation links */}
      <nav
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
        aria-label="Primary"
      >
        <div className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Workspace
            </p>
          )}
          {WORKSPACE_NAV.map((item) =>
            renderNavLink(item, collapsed, onNavigate),
          )}
        </div>

        <div className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Account
            </p>
          )}
          {ACCOUNT_NAV.map((item) =>
            renderNavLink(item, collapsed, onNavigate),
          )}
        </div>
      </nav>

      {/* User profile & logout */}
      <div className="border-t border-white/[0.07] p-3">
        <Link
          href="/profile"
          onClick={onNavigate}
          title={collapsed ? `${displayName} (${userEmail})` : undefined}
          className={cn(
            "mb-2 flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#10182B]/90 p-2.5 transition-colors hover:border-violet-500/30 hover:bg-[#10182B]",
            collapsed && "justify-center p-2",
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500/30 to-blue-500/30 text-xs font-semibold text-violet-200 ring-1 ring-violet-400/40">
            {userInitial}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-400">{userEmail}</p>
            </div>
          )}
        </Link>

        <Button
          type="button"
          variant="ghost"
          onClick={handleLogout}
          disabled={isLoggingOut}
          title={collapsed ? "Logout" : undefined}
          className={cn(
            "w-full gap-2.5 rounded-xl text-slate-400 hover:bg-rose-500/10 hover:text-rose-300",
            collapsed ? "justify-center px-2" : "justify-start",
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && (
            <span>{isLoggingOut ? "Signing out..." : "Logout"}</span>
          )}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="dark relative min-h-screen bg-[#050817] text-slate-100">
      {/* Full-viewport fixed futuristic AI background */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        <div
          style={{ backgroundImage: "url('/images/hireflow-background.svg')" }}
          className="h-full w-full bg-cover bg-center bg-no-repeat"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050817]/40 via-[#050817]/25 to-[#050817]/55" />
      </div>

      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden border-r border-white/[0.07] transition-all duration-300 lg:block",
          isCollapsed ? "w-[76px]" : "w-64",
        )}
      >
        {renderSidebarContent(isCollapsed)}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#070B19]/85 px-4 text-white backdrop-blur-xl lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-blue-500">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <span className="text-base font-bold tracking-tight">HireFlow</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-300 hover:bg-white/[0.06] hover:text-white"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#040711]/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] border-r border-white/[0.08] shadow-2xl">
            {renderSidebarContent(false, () => setMobileMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Main content */}
      <div
        className={cn(
          "relative z-10 transition-all duration-300",
          isCollapsed ? "lg:pl-[76px]" : "lg:pl-64",
        )}
      >
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      {/* "Ask HireFlow" assistant, available on every workspace page */}
      <AssistantChat />
    </div>
  );
}
