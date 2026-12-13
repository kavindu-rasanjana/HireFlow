"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import {
  createApplicationAction,
  updateApplicationAction,
} from "@/lib/applications/actions";
import {
  APPLICATION_STATUSES,
  getTodayDateString,
  validateApplicationInput,
  type Application,
  type ApplicationFieldErrors,
  type ApplicationFormValues,
  type ApplicationStatus,
} from "@/lib/applications/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ApplicationFormModalProps {
  open: boolean;
  onClose: () => void;
  application?: Application | null;
  onSuccess: (application: Application, message: string) => void;
}

function getInitialValues(
  application?: Application | null,
): ApplicationFormValues {
  if (application) {
    return {
      company_name: application.company_name,
      job_title: application.job_title,
      location: application.location ?? "",
      job_url: application.job_url ?? "",
      salary: application.salary ?? "",
      status: application.status,
      applied_date: application.applied_date.slice(0, 10),
      notes: application.notes ?? "",
    };
  }

  return {
    company_name: "",
    job_title: "",
    location: "",
    job_url: "",
    salary: "",
    status: "Applied",
    applied_date: getTodayDateString(),
    notes: "",
  };
}

export function ApplicationFormModal({
  open,
  onClose,
  application,
  onSuccess,
}: ApplicationFormModalProps) {
  const isEditing = Boolean(application);
  const [values, setValues] = useState<ApplicationFormValues>(() =>
    getInitialValues(application),
  );
  const [fieldErrors, setFieldErrors] = useState<ApplicationFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(getInitialValues(application));
      setFieldErrors({});
      setFormError(null);
      setIsSubmitting(false);
    }
  }, [open, application]);

  if (!open) return null;

  const updateField = <K extends keyof ApplicationFormValues>(
    field: K,
    value: ApplicationFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const validated = validateApplicationInput(values);
    if (validated.fieldErrors) {
      setFieldErrors(validated.fieldErrors);
      setFormError("Please review the highlighted fields below.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = application
        ? await updateApplicationAction(application.id, values)
        : await createApplicationAction(values);

      if (!result.ok || !result.data) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setFormError(result.error ?? "Unable to save application.");
        return;
      }

      onSuccess(
        result.data,
        result.message ??
          (isEditing ? "Application updated." : "Application created."),
      );
      onClose();
    } catch {
      setFormError("Something went wrong while saving. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="application-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={() => !isSubmitting && onClose()}
        aria-hidden="true"
      />

      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2
              id="application-modal-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              {isEditing ? "Edit Application" : "Add Job Application"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEditing
                ? "Update role details, stage, or notes."
                : "Log a new job application in your HireFlow pipeline."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6">
          {formError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Company Name */}
            <div className="space-y-1.5">
              <Label htmlFor="company_name">
                Company Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="company_name"
                placeholder="e.g. Stripe"
                value={values.company_name}
                onChange={(e) => updateField("company_name", e.target.value)}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.company_name && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.company_name}
                </p>
              )}
            </div>

            {/* Job Title */}
            <div className="space-y-1.5">
              <Label htmlFor="job_title">
                Job Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="job_title"
                placeholder="e.g. Full-Stack Engineer"
                value={values.job_title}
                onChange={(e) => updateField("job_title", e.target.value)}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.job_title && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.job_title}
                </p>
              )}
            </div>

            {/* Location */}
            <div className="space-y-1.5">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                placeholder="e.g. Remote / San Francisco, CA"
                value={values.location}
                onChange={(e) => updateField("location", e.target.value)}
                disabled={isSubmitting}
              />
              {fieldErrors.location && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.location}
                </p>
              )}
            </div>

            {/* Salary */}
            <div className="space-y-1.5">
              <Label htmlFor="salary">Salary / Compensation</Label>
              <Input
                id="salary"
                placeholder="e.g. $120k - $145k"
                value={values.salary}
                onChange={(e) => updateField("salary", e.target.value)}
                disabled={isSubmitting}
              />
              {fieldErrors.salary && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.salary}
                </p>
              )}
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <Label htmlFor="status">Status</Label>
              <select
                id="status"
                value={values.status}
                onChange={(e) =>
                  updateField("status", e.target.value as ApplicationStatus)
                }
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-900"
              >
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.status}
                </p>
              )}
            </div>

            {/* Application Date */}
            <div className="space-y-1.5">
              <Label htmlFor="applied_date">Application Date</Label>
              <Input
                id="applied_date"
                type="date"
                value={values.applied_date}
                onChange={(e) => updateField("applied_date", e.target.value)}
                disabled={isSubmitting}
              />
              {fieldErrors.applied_date && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.applied_date}
                </p>
              )}
            </div>
          </div>

          {/* Job URL */}
          <div className="space-y-1.5">
            <Label htmlFor="job_url">Job URL</Label>
            <Input
              id="job_url"
              type="url"
              placeholder="https://company.com/careers/role"
              value={values.job_url}
              onChange={(e) => updateField("job_url", e.target.value)}
              disabled={isSubmitting}
            />
            {fieldErrors.job_url && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.job_url}
              </p>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <textarea
              id="notes"
              rows={3}
              placeholder="Referral contact, interview prep notes, follow-up dates..."
              value={values.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              disabled={isSubmitting}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
            {fieldErrors.notes && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.notes}
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-indigo-600 text-white hover:bg-indigo-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isEditing ? "Saving..." : "Adding..."}</span>
                </>
              ) : (
                <span>
                  {isEditing ? "Save Changes" : "Save Application"}
                </span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
