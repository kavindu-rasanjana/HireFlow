"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpDown,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { updateApplicationStatusAction } from "@/lib/applications/actions";
import {
  APPLICATION_METHODS,
  APPLICATION_METHOD_LABELS,
  APPLICATION_STATUSES,
  type Application,
  type ApplicationMethod,
  type ApplicationStatus,
} from "@/lib/applications/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ApplicationDetailsModal } from "./application-details-modal";
import { ApplicationFormModal } from "./application-form-modal";
import { DeleteApplicationDialog } from "./delete-application-dialog";
import { StatusBadge } from "./status-badge";

interface ApplicationsManagerProps {
  initialApplications: Application[];
  initialError: string | null;
}

type StatusFilter = "All" | ApplicationStatus;
type MethodFilter = "All" | ApplicationMethod;
type DateSortOrder = "desc" | "asc";

function formatAppliedDate(dateStr: string): string {
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ApplicationsManager({
  initialApplications,
  initialError,
}: ApplicationsManagerProps) {
  const router = useRouter();
  const [applications, setApplications] =
    useState<Application[]>(initialApplications);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("All");
  const [sortOrder, setSortOrder] = useState<DateSortOrder>("desc");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [viewingApp, setViewingApp] = useState<Application | null>(null);
  const [editingApp, setEditingApp] = useState<Application | null>(null);
  const [deletingApp, setDeletingApp] = useState<Application | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filteredApplications = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return applications
      .filter((app) => {
        if (statusFilter !== "All" && app.status !== statusFilter) {
          return false;
        }
        if (methodFilter !== "All") {
          const method = app.application_method ?? "website";
          if (method !== methodFilter) {
            return false;
          }
        }
        if (query) {
          const companyMatch = app.company_name.toLowerCase().includes(query);
          const titleMatch = app.job_title.toLowerCase().includes(query);
          return companyMatch || titleMatch;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = a.applied_date.localeCompare(b.applied_date);
        if (cmp !== 0) {
          return sortOrder === "desc" ? -cmp : cmp;
        }
        const createdCmp = a.created_at.localeCompare(b.created_at);
        return sortOrder === "desc" ? -createdCmp : createdCmp;
      });
  }, [applications, searchQuery, statusFilter, methodFilter, sortOrder]);

  const handleOpenAdd = () => {
    setEditingApp(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (app: Application) => {
    setEditingApp(app);
    setIsFormOpen(true);
  };

  const handleFormSuccess = (saved: Application, message: string) => {
    setApplications((prev) => {
      const exists = prev.some((item) => item.id === saved.id);
      if (exists) {
        return prev.map((item) => (item.id === saved.id ? saved : item));
      }
      return [saved, ...prev];
    });
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const handleDeleted = (deletedId: string, message: string) => {
    setApplications((prev) => prev.filter((item) => item.id !== deletedId));
    setFeedback({ type: "success", text: message });
    router.refresh();
  };

  const handleQuickStatusChange = async (
    app: Application,
    nextStatus: ApplicationStatus,
  ) => {
    if (app.status === nextStatus) return;

    setUpdatingStatusId(app.id);
    setFeedback(null);
    try {
      const result = await updateApplicationStatusAction(app.id, nextStatus);
      if (!result.ok || !result.data) {
        setFeedback({
          type: "error",
          text: result.error ?? "Failed to update application status.",
        });
        return;
      }

      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? result.data! : item)),
      );
      setFeedback({
        type: "success",
        text: `${app.company_name} status updated to ${nextStatus}.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Failed to update status. Please try again.",
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "All" ||
    methodFilter !== "All";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Applications
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Search, filter, and manage every role in your job pipeline.
          </p>
        </div>

        <Button
          type="button"
          onClick={handleOpenAdd}
          className="bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          <span>Add Application</span>
        </Button>
      </div>

      {/* Error / feedback banners */}
      {initialError && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Could not load applications from Supabase
            </p>
            <p className="mt-0.5 text-xs opacity-90">{initialError}</p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline underline-offset-2 hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search, filter & sort controls */}
      <Card className="border-slate-200 bg-white shadow-sm dark:border-white/[0.09] dark:bg-[#0B1224]/65 dark:shadow-[0_8px_32px_rgba(2,6,23,0.45)] dark:backdrop-blur-xl">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label="Search applications by company name or job title"
                placeholder="Search by company name or job title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Filter & Sort */}
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by application status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring dark:bg-[#080D1B]"
              >
                <option value="All">All Statuses</option>
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by application method"
                value={methodFilter}
                onChange={(e) =>
                  setMethodFilter(e.target.value as MethodFilter)
                }
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring dark:bg-[#080D1B]"
              >
                <option value="All">All Methods</option>
                {APPLICATION_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {APPLICATION_METHOD_LABELS[method]}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
                }
                className="h-9 gap-1.5"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span>
                  Date: {sortOrder === "desc" ? "Newest" : "Oldest"}
                </span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Applications content */}
      {applications.length === 0 ? (
        <Card className="border-slate-200 bg-white shadow-sm dark:border-white/[0.09] dark:bg-[#0B1224]/65 dark:shadow-[0_8px_32px_rgba(2,6,23,0.45)] dark:backdrop-blur-xl">
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Briefcase className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
              No job applications yet
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
              Add your first application to keep track of companies, roles,
              interview stages, and notes in one place.
            </p>
            <Button
              type="button"
              onClick={handleOpenAdd}
              className="mt-6 bg-indigo-600 text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Add Application</span>
            </Button>
          </CardContent>
        </Card>
      ) : filteredApplications.length === 0 ? (
        <Card className="border-slate-200 bg-white shadow-sm dark:border-white/[0.09] dark:bg-[#0B1224]/65 dark:shadow-[0_8px_32px_rgba(2,6,23,0.45)] dark:backdrop-blur-xl">
          <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Search className="h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
              No matching applications
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try adjusting your search term or status filter.
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("All");
                  setMethodFilter("All");
                }}
                className="mt-4"
              >
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden border-slate-200 bg-white shadow-sm dark:border-white/[0.09] dark:bg-[#0B1224]/65 dark:shadow-[0_8px_32px_rgba(2,6,23,0.45)] dark:backdrop-blur-xl md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <th className="px-6 py-3.5">Company</th>
                    <th className="px-6 py-3.5">Job Title</th>
                    <th className="px-6 py-3.5">Location</th>
                    <th className="px-6 py-3.5">Application Date</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredApplications.map((app) => (
                    <tr
                      key={app.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <span>{app.company_name}</span>
                          {app.job_url && (
                            <a
                              href={app.job_url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open job posting for ${app.company_name}`}
                              className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                          <span>{app.job_title}</span>
                          {app.application_method === "email" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                              <Mail className="h-2.5 w-2.5" />
                              Email
                            </span>
                          )}
                        </div>
                        {app.salary && (
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {app.salary}
                          </div>
                        )}
                      </td>

                      <td className="px-6 py-4 text-slate-600 dark:text-slate-300">
                        {app.location || (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-slate-600 dark:text-slate-300">
                        {formatAppliedDate(app.applied_date)}
                      </td>

                      <td className="px-6 py-4">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              disabled={updatingStatusId === app.id}
                              aria-label={`Change status for ${app.company_name}`}
                              className="inline-flex items-center gap-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
                            >
                              <StatusBadge status={app.status} />
                              {updatingStatusId === app.id ? (
                                <Loader2 className="h-3 w-3 animate-spin text-slate-400" />
                              ) : (
                                <ChevronDown className="h-3 w-3 text-slate-400" />
                              )}
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            {APPLICATION_STATUSES.map((status) => (
                              <DropdownMenuItem
                                key={status}
                                onClick={() =>
                                  handleQuickStatusChange(app, status)
                                }
                              >
                                <StatusBadge status={status} />
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="View details & status history"
                            aria-label={`View details for ${app.job_title} at ${app.company_name}`}
                            onClick={() => setViewingApp(app)}
                          >
                            <Eye className="h-4 w-4 text-slate-500 hover:text-indigo-600" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Edit application"
                            aria-label={`Edit ${app.job_title} at ${app.company_name}`}
                            onClick={() => handleOpenEdit(app)}
                          >
                            <Pencil className="h-4 w-4 text-slate-500 hover:text-indigo-600" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${app.job_title} at ${app.company_name}`}
                            onClick={() => setDeletingApp(app)}
                          >
                            <Trash2 className="h-4 w-4 text-slate-500 hover:text-rose-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {filteredApplications.map((app) => (
              <Card
                key={app.id}
                className="border-slate-200 bg-white shadow-sm dark:border-white/[0.09] dark:bg-[#0B1224]/65 dark:shadow-[0_8px_32px_rgba(2,6,23,0.45)] dark:backdrop-blur-xl"
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate font-semibold text-slate-900 dark:text-white">
                          {app.company_name}
                        </h3>
                        {app.job_url && (
                          <a
                            href={app.job_url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open job posting for ${app.company_name}`}
                            className="text-slate-400 hover:text-indigo-600"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
                          {app.job_title}
                        </p>
                        {app.application_method === "email" && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                            <Mail className="h-2.5 w-2.5" />
                            Email
                          </span>
                        )}
                      </div>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          disabled={updatingStatusId === app.id}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full"
                        >
                          <StatusBadge status={app.status} />
                          <ChevronDown className="h-3 w-3 text-slate-400" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {APPLICATION_STATUSES.map((status) => (
                          <DropdownMenuItem
                            key={status}
                            onClick={() => handleQuickStatusChange(app, status)}
                          >
                            <StatusBadge status={status} />
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {app.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {app.location}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatAppliedDate(app.applied_date)}
                    </span>
                    {app.salary && <span>{app.salary}</span>}
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setViewingApp(app)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Details</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEdit(app)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeletingApp(app)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <ApplicationDetailsModal
        application={viewingApp}
        onClose={() => setViewingApp(null)}
        onEdit={handleOpenEdit}
      />

      <ApplicationFormModal
        open={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingApp(null);
        }}
        application={editingApp}
        onSuccess={handleFormSuccess}
        onInspectExistingApplication={(existingId) => {
          const match = applications.find((item) => item.id === existingId);
          if (match) {
            setIsFormOpen(false);
            setEditingApp(null);
            setViewingApp(match);
          }
        }}
      />

      <DeleteApplicationDialog
        application={deletingApp}
        onClose={() => setDeletingApp(null)}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
