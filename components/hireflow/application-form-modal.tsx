"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Loader2,
  Mail,
  X,
} from "lucide-react";
import {
  checkDuplicateApplicationAction,
  createApplicationAction,
  getApplicationByIdAction,
  updateApplicationAction,
} from "@/lib/applications/actions";
import type { DuplicateMatch } from "@/lib/applications/dedupe";
import {
  APPLICATION_METHODS,
  APPLICATION_METHOD_LABELS,
  APPLICATION_STATUSES,
  getTodayDateString,
  validateApplicationInput,
  type Application,
  type ApplicationFieldErrors,
  type ApplicationFormValues,
  type ApplicationMethod,
  type ApplicationStatus,
} from "@/lib/applications/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApplicationDetailsModal } from "./application-details-modal";

interface ApplicationFormModalProps {
  open: boolean;
  onClose: () => void;
  application?: Application | null;
  prefill?: Partial<ApplicationFormValues> | null;
  onSuccess: (application: Application, message: string) => void;
  onInspectExistingApplication?: (applicationId: string) => void;
}

function getInitialValues(
  application?: Application | null,
  prefill?: Partial<ApplicationFormValues> | null,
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
      source_name: application.source_name ?? "",
      job_listing_id: application.job_listing_id ?? "",
      application_method: application.application_method ?? "website",
      recipient_email: application.recipient_email ?? "",
      email_subject: application.email_subject ?? "",
      cv_version: application.cv_version ?? "",
      follow_up_date: application.follow_up_date
        ? application.follow_up_date.slice(0, 10)
        : "",
    };
  }

  return {
    company_name: prefill?.company_name ?? "",
    job_title: prefill?.job_title ?? "",
    location: prefill?.location ?? "",
    job_url: prefill?.job_url ?? "",
    salary: prefill?.salary ?? "",
    status: prefill?.status ?? "Applied",
    applied_date: prefill?.applied_date ?? getTodayDateString(),
    notes: prefill?.notes ?? "",
    source_name: prefill?.source_name ?? "",
    job_listing_id: prefill?.job_listing_id ?? "",
    application_method: prefill?.application_method ?? "website",
    recipient_email: prefill?.recipient_email ?? "",
    email_subject: prefill?.email_subject ?? "",
    cv_version: prefill?.cv_version ?? "",
    follow_up_date: prefill?.follow_up_date ?? "",
  };
}

export function ApplicationFormModal({
  open,
  onClose,
  application,
  prefill,
  onSuccess,
  onInspectExistingApplication,
}: ApplicationFormModalProps) {
  const isEditing = Boolean(application);
  const [values, setValues] = useState<ApplicationFormValues>(() =>
    getInitialValues(application, prefill),
  );
  const [fieldErrors, setFieldErrors] = useState<ApplicationFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>(
    [],
  );
  const [inspectingExistingApp, setInspectingExistingApp] =
    useState<Application | null>(null);
  const [loadingExistingId, setLoadingExistingId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (open) {
      setValues(getInitialValues(application, prefill));
      setFieldErrors({});
      setFormError(null);
      setIsSubmitting(false);
      setDuplicateMatches([]);
      setInspectingExistingApp(null);
      setLoadingExistingId(null);
    }
  }, [open, application, prefill]);

  if (!open) return null;

  const updateField = <K extends keyof ApplicationFormValues>(
    field: K,
    value: ApplicationFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (
      duplicateMatches.length > 0 &&
      (field === "company_name" ||
        field === "job_title" ||
        field === "job_url" ||
        field === "location")
    ) {
      setDuplicateMatches([]);
    }
  };

  const performSave = async () => {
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const validated = validateApplicationInput(values);
    if (validated.fieldErrors) {
      setFieldErrors(validated.fieldErrors);
      setFormError("Please review the highlighted fields below.");
      return;
    }

    if (!isEditing && duplicateMatches.length === 0) {
      setIsSubmitting(true);
      try {
        const dedupeRes = await checkDuplicateApplicationAction({
          company_name: values.company_name,
          job_title: values.job_title,
          job_url: values.job_url,
          location: values.location,
        });

        if (dedupeRes.ok && dedupeRes.data && dedupeRes.data.length > 0) {
          setDuplicateMatches(dedupeRes.data);
          setIsSubmitting(false);
          return;
        }
      } catch {
        // Proceed cleanly if pre-check fails unexpectedly
      }
      setIsSubmitting(false);
    }

    await performSave();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="application-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={() => !isSubmitting && onClose()}
        aria-hidden="true"
      />

      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#0B1224]">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 dark:border-white/[0.08] dark:bg-[#0B1224]">
          <div>
            <h2
              id="application-modal-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              {isEditing ? "Edit Application" : "Add Job Application"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEditing
                ? "Update role details, application method, stage, or notes."
                : "Log a website or email application with duplicate protection."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6">
          {formError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Duplicate Protection Warning */}
          {duplicateMatches.length > 0 && (
            <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Possible duplicate application detected
                  </p>
                  <p className="text-xs opacity-90">
                    You already have a matching record. Review it below before
                    deciding to proceed.
                  </p>
                </div>
              </div>

              <ul className="space-y-2">
                {duplicateMatches.map((match) => (
                  <li
                    key={`${match.kind}-${match.id}`}
                    className="flex flex-col gap-2 rounded-lg border border-amber-200/80 bg-white/80 p-3 text-xs dark:border-amber-500/20 dark:bg-[#080D1B]/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {match.job_title} at {match.company_name}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {match.matchReason}
                        {match.status ? ` • Status: ${match.status}` : ""}
                        {match.applied_date
                          ? ` • Applied: ${match.applied_date.slice(0, 10)}`
                          : ""}
                      </p>
                    </div>
                    {match.kind === "application" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loadingExistingId === match.id}
                        onClick={async () => {
                          if (onInspectExistingApplication) {
                            onInspectExistingApplication(match.id);
                            return;
                          }
                          setLoadingExistingId(match.id);
                          try {
                            const res = await getApplicationByIdAction(match.id);
                            if (res.ok && res.data) {
                              setInspectingExistingApp(res.data);
                            } else {
                              setFormError(
                                res.error ??
                                  "Could not load existing application details.",
                              );
                            }
                          } finally {
                            setLoadingExistingId(null);
                          }
                        }}
                        className="shrink-0 text-xs"
                      >
                        {loadingExistingId === match.id
                          ? "Loading..."
                          : "Review Existing"}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDuplicateMatches([])}
                >
                  Edit Details
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={performSave}
                  className="bg-amber-600 text-white hover:bg-amber-700"
                >
                  Proceed &amp; Save Anyway
                </Button>
              </div>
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
                placeholder="e.g. Remote / Colombo, Sri Lanka"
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
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#080D1B]"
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

            {/* Application Method */}
            <div className="space-y-1.5">
              <Label htmlFor="application_method">Application Method</Label>
              <select
                id="application_method"
                value={values.application_method}
                onChange={(e) =>
                  updateField(
                    "application_method",
                    e.target.value as ApplicationMethod,
                  )
                }
                disabled={isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#080D1B]"
              >
                {APPLICATION_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {APPLICATION_METHOD_LABELS[method]}
                  </option>
                ))}
              </select>
            </div>

            {/* Source Name */}
            <div className="space-y-1.5">
              <Label htmlFor="source_name">Job Source (optional)</Label>
              <Input
                id="source_name"
                placeholder="e.g. LinkedIn, TopJobs, Remotive, Email"
                value={values.source_name}
                onChange={(e) => updateField("source_name", e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Email Application Tracker Section */}
          {values.application_method === "email" && (
            <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-violet-500/30 dark:bg-violet-950/20">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-900 dark:text-violet-200">
                <Mail className="h-4 w-4" />
                <span>Email Application Details</span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="recipient_email">
                    Recipient Email <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="recipient_email"
                    type="email"
                    placeholder="careers@company.com"
                    value={values.recipient_email}
                    onChange={(e) =>
                      updateField("recipient_email", e.target.value)
                    }
                    disabled={isSubmitting}
                  />
                  {fieldErrors.recipient_email && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.recipient_email}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cv_version">CV / Resume Version</Label>
                  <Input
                    id="cv_version"
                    placeholder="e.g. Kavindu_FullStack_v3.pdf"
                    value={values.cv_version}
                    onChange={(e) => updateField("cv_version", e.target.value)}
                    disabled={isSubmitting}
                  />
                  {fieldErrors.cv_version && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.cv_version}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email_subject">Email Subject</Label>
                  <Input
                    id="email_subject"
                    placeholder="Application for Full-Stack Engineer"
                    value={values.email_subject}
                    onChange={(e) =>
                      updateField("email_subject", e.target.value)
                    }
                    disabled={isSubmitting}
                  />
                  {fieldErrors.email_subject && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.email_subject}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="follow_up_date">Follow-up Date</Label>
                  <Input
                    id="follow_up_date"
                    type="date"
                    value={values.follow_up_date}
                    onChange={(e) =>
                      updateField("follow_up_date", e.target.value)
                    }
                    disabled={isSubmitting}
                  />
                  {fieldErrors.follow_up_date && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.follow_up_date}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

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
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/[0.08]">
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
                  <span>{isEditing ? "Saving..." : "Checking & Saving..."}</span>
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

      <ApplicationDetailsModal
        application={inspectingExistingApp}
        onClose={() => setInspectingExistingApp(null)}
      />
    </div>
  );
}
