"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { deleteApplicationAction } from "@/lib/applications/actions";
import type { Application } from "@/lib/applications/types";
import { Button } from "@/components/ui/button";

interface DeleteApplicationDialogProps {
  application: Application | null;
  onClose: () => void;
  onDeleted: (id: string, message: string) => void;
}

export function DeleteApplicationDialog({
  application,
  onClose,
  onDeleted,
}: DeleteApplicationDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!application) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      const result = await deleteApplicationAction(application.id);
      if (!result.ok) {
        setError(result.error ?? "Failed to delete application.");
        return;
      }
      onDeleted(
        application.id,
        `Deleted ${application.job_title} at ${application.company_name}.`,
      );
      onClose();
    } catch {
      setError("Something went wrong while deleting. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={() => !isDeleting && onClose()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3
              id="delete-dialog-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Delete Application
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Are you sure you want to delete your{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {application.job_title}
              </span>{" "}
              application at{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {application.company_name}
              </span>
              ? This action cannot be undone.
            </p>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError(null);
              onClose();
            }}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <span>Delete Application</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
