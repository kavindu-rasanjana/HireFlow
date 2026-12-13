"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  Briefcase,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  GripVertical,
  Loader2,
  MapPin,
  Plus,
} from "lucide-react";
import { updateApplicationStatusAction } from "@/lib/applications/actions";
import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from "@/lib/applications/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ApplicationDetailsModal } from "./application-details-modal";
import { ApplicationFormModal } from "./application-form-modal";
import { StatusBadge } from "./status-badge";

interface KanbanBoardProps {
  initialApplications: Application[];
  initialError: string | null;
}

const COLUMN_TOP_ACCENTS: Record<ApplicationStatus, string> = {
  Applied: "border-t-indigo-500",
  Screening: "border-t-amber-500",
  Interview: "border-t-violet-500",
  Offer: "border-t-emerald-500",
  Rejected: "border-t-rose-500",
};

const COLUMN_DROP_HIGHLIGHT: Record<ApplicationStatus, string> = {
  Applied: "ring-2 ring-indigo-500/70 bg-indigo-50/40 dark:bg-indigo-950/20",
  Screening: "ring-2 ring-amber-500/70 bg-amber-50/40 dark:bg-amber-950/20",
  Interview: "ring-2 ring-violet-500/70 bg-violet-50/40 dark:bg-violet-950/20",
  Offer: "ring-2 ring-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-950/20",
  Rejected: "ring-2 ring-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20",
};

function getColumnDroppableId(status: ApplicationStatus): string {
  return `column-${status}`;
}

function parseColumnDroppableId(id: string): ApplicationStatus | null {
  if (!id.startsWith("column-")) return null;
  const candidate = id.slice("column-".length);
  return (APPLICATION_STATUSES as readonly string[]).includes(candidate)
    ? (candidate as ApplicationStatus)
    : null;
}

function formatAppliedDate(dateStr: string): string {
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function KanbanCardContent({
  application,
  isSaving,
  isOverlay,
  onViewDetails,
  dragHandleProps,
}: {
  application: Application;
  isSaving: boolean;
  isOverlay?: boolean;
  onViewDetails?: (application: Application) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}) {
  return (
    <div
      className={cn(
        "group rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all dark:border-white/[0.09] dark:bg-[#10182B]/75 dark:backdrop-blur-lg",
        isOverlay
          ? "rotate-1 shadow-xl ring-2 ring-indigo-500/70"
          : "hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-700/70",
        isSaving && "opacity-75",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
              {application.company_name}
            </p>
            {application.job_url && (
              <a
                href={application.job_url}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                aria-label={`Open job posting for ${application.company_name}`}
                className="shrink-0 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
              >
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white">
            {application.job_title}
          </h3>
        </div>

        <button
          type="button"
          aria-label={`Drag ${application.job_title} at ${application.company_name}`}
          disabled={isSaving}
          className="mt-0.5 shrink-0 cursor-grab rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          {...dragHandleProps}
        >
          <GripVertical className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
        {application.location && (
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{application.location}</span>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{formatAppliedDate(application.applied_date)}</span>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        {isSaving ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Saving...</span>
          </span>
        ) : (
          <StatusBadge status={application.status} />
        )}

        {onViewDetails && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSaving}
            onClick={() => onViewDetails(application)}
            className="h-7 px-2 text-xs text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>View Details</span>
          </Button>
        )}
      </div>
    </div>
  );
}

function SortableApplicationCard({
  application,
  isSaving,
  onViewDetails,
}: {
  application: Application;
  isSaving: boolean;
  onViewDetails: (application: Application) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: application.id,
    disabled: isSaving,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(isDragging && "opacity-35")}
    >
      <KanbanCardContent
        application={application}
        isSaving={isSaving}
        onViewDetails={onViewDetails}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function KanbanColumn({
  status,
  applications,
  savingIds,
  isDropTarget,
  onViewDetails,
}: {
  status: ApplicationStatus;
  applications: Application[];
  savingIds: Set<string>;
  isDropTarget: boolean;
  onViewDetails: (application: Application) => void;
}) {
  const { setNodeRef } = useDroppable({
    id: getColumnDroppableId(status),
  });

  return (
    <section
      aria-label={`${status} column`}
      className={cn(
        "flex min-h-[420px] flex-col rounded-2xl border border-t-4 border-slate-200 bg-slate-100/75 transition-colors dark:border-white/[0.09] dark:bg-[#0B1224]/55 dark:shadow-[0_8px_32px_rgba(2,6,23,0.4)] dark:backdrop-blur-xl",
        COLUMN_TOP_ACCENTS[status],
        isDropTarget && COLUMN_DROP_HIGHLIGHT[status],
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5 dark:border-slate-800">
        <StatusBadge status={status} />
        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-white px-2 text-xs font-semibold text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200">
          {applications.length}
        </span>
      </div>

      {/* Column Drop Zone */}
      <div ref={setNodeRef} className="flex flex-1 flex-col gap-3 p-3">
        <SortableContext
          items={applications.map((app) => app.id)}
          strategy={verticalListSortingStrategy}
        >
          {applications.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/90 bg-white/50 px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-950/30">
              <Briefcase className="h-5 w-5 text-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                No {status} applications
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Drag a card here to update its status
              </p>
            </div>
          ) : (
            applications.map((app) => (
              <SortableApplicationCard
                key={app.id}
                application={app}
                isSaving={savingIds.has(app.id)}
                onViewDetails={onViewDetails}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}

export function KanbanBoard({
  initialApplications,
  initialError,
}: KanbanBoardProps) {
  const router = useRouter();
  const dndContextId = useId();

  const [applications, setApplications] =
    useState<Application[]>(initialApplications);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<ApplicationStatus | null>(null);
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());

  const [viewingApp, setViewingApp] = useState<Application | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<Application | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const dragSnapshotRef = useRef<Application[] | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const applicationsByStatus = useMemo(() => {
    const grouped: Record<ApplicationStatus, Application[]> = {
      Applied: [],
      Screening: [],
      Interview: [],
      Offer: [],
      Rejected: [],
    };
    for (const app of applications) {
      if (grouped[app.status]) {
        grouped[app.status].push(app);
      }
    }
    return grouped;
  }, [applications]);

  const activeApplication = useMemo(
    () => applications.find((app) => app.id === activeId) ?? null,
    [applications, activeId],
  );

  const resolveStatusFromOverId = (
    overId: string,
    sourceList: Application[],
  ): ApplicationStatus | null => {
    const columnStatus = parseColumnDroppableId(overId);
    if (columnStatus) return columnStatus;
    const overApp = sourceList.find((item) => item.id === overId);
    return overApp?.status ?? null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    if (savingIds.has(id)) return;
    dragSnapshotRef.current = applications;
    setActiveId(id);
    setFeedback(null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setOverStatus(null);
      return;
    }

    const activeCardId = String(active.id);
    const overItemId = String(over.id);

    const targetStatus = resolveStatusFromOverId(overItemId, applications);
    setOverStatus(targetStatus);

    if (!targetStatus) return;

    setApplications((prev) => {
      const currentCard = prev.find((item) => item.id === activeCardId);
      if (!currentCard || currentCard.status === targetStatus) {
        return prev;
      }
      return prev.map((item) =>
        item.id === activeCardId ? { ...item, status: targetStatus } : item,
      );
    });
  };

  const handleDragCancel = () => {
    if (dragSnapshotRef.current) {
      setApplications(dragSnapshotRef.current);
      dragSnapshotRef.current = null;
    }
    setActiveId(null);
    setOverStatus(null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const snapshot = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    setActiveId(null);
    setOverStatus(null);

    const cardId = String(active.id);

    if (!over || !snapshot) {
      if (snapshot) setApplications(snapshot);
      return;
    }

    const originalCard = snapshot.find((item) => item.id === cardId);
    if (!originalCard) return;

    const targetStatus =
      parseColumnDroppableId(String(over.id)) ??
      applications.find((item) => item.id === String(over.id))?.status ??
      overStatus;

    if (!targetStatus || targetStatus === originalCard.status) {
      setApplications(snapshot);
      return;
    }

    if (savingIds.has(cardId)) {
      setApplications(snapshot);
      return;
    }

    setSavingIds((prev) => {
      const next = new Set(prev);
      next.add(cardId);
      return next;
    });

    // Ensure optimistic status stays set while saving
    setApplications((prev) =>
      prev.map((item) =>
        item.id === cardId ? { ...item, status: targetStatus } : item,
      ),
    );

    try {
      const result = await updateApplicationStatusAction(cardId, targetStatus);

      if (!result.ok || !result.data) {
        setApplications(snapshot);
        setFeedback({
          type: "error",
          text:
            result.error ??
            "Could not update application status. Card restored to its original column.",
        });
        return;
      }

      setApplications((prev) =>
        prev.map((item) => (item.id === cardId ? result.data! : item)),
      );
      setFeedback({
        type: "success",
        text: `Moved ${originalCard.job_title} at ${originalCard.company_name} to ${targetStatus}.`,
      });
      router.refresh();
    } catch {
      setApplications(snapshot);
      setFeedback({
        type: "error",
        text: "Failed to save status change. Card restored to its original column.",
      });
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
    }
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Kanban Board
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Drag and drop job applications across stages to update their status
            and record history automatically.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setEditingApp(null);
            setIsFormOpen(true);
          }}
          className="bg-indigo-600 text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          <span>Add Application</span>
        </Button>
      </div>

      {/* Error / Feedback banners */}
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
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200",
          )}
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

      {/* Board */}
      <DndContext
        id={dndContextId}
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {APPLICATION_STATUSES.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              applications={applicationsByStatus[status]}
              savingIds={savingIds}
              isDropTarget={overStatus === status}
              onViewDetails={setViewingApp}
            />
          ))}
        </div>

        <DragOverlay>
          {activeApplication ? (
            <KanbanCardContent
              application={activeApplication}
              isSaving={savingIds.has(activeApplication.id)}
              isOverlay
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <ApplicationDetailsModal
        application={viewingApp}
        onClose={() => setViewingApp(null)}
        onEdit={(app) => {
          setEditingApp(app);
          setIsFormOpen(true);
        }}
      />

      <ApplicationFormModal
        open={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingApp(null);
        }}
        application={editingApp}
        onSuccess={handleFormSuccess}
      />
    </div>
  );
}
