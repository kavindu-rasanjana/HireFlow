"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  Eye,
  Filter,
  Globe,
  Loader2,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import {
  canonicalizeJobUrl,
  normalizeCompanyName,
  normalizeJobTitle,
} from "@/lib/applications/dedupe";
import type { Application, ApplicationFormValues } from "@/lib/applications/types";
import {
  JOB_CATEGORIES,
  JOB_EMPLOYMENT_FILTERS,
  MANUAL_SOURCE_PORTALS,
  type JobCategory,
  type JobDiscoveryListing,
  type JobEmploymentFilter,
} from "@/lib/jobs/types";
import {
  removeSavedJobAction,
  saveJobAction,
  type SavedJob,
} from "@/lib/saved-jobs/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApplicationFormModal } from "./application-form-modal";

interface JobsDiscoveryViewProps {
  initialListings: JobDiscoveryListing[];
  activeSources: string[];
  initialSavedJobs: SavedJob[];
  feedWarning: string | null;
}

type DiscoveryTab = "feed" | "portals";
type SortOption = "newest" | "closing" | "company";
type PostedWindow = "any" | "24h" | "7d" | "30d";
type ClosingWindow = "any" | "has_deadline" | "7d";
type CompFilter = "all" | "paid" | "unpaid";

const PAGE_SIZE = 12;

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "Recently posted";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function JobsDiscoveryView({
  initialListings,
  activeSources,
  initialSavedJobs,
  feedWarning,
}: JobsDiscoveryViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DiscoveryTab>("feed");
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>(initialSavedJobs);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Search & filter state
  const [keyword, setKeyword] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<JobCategory[]>([]);
  const [selectedEmployment, setSelectedEmployment] = useState<
    JobEmploymentFilter[]
  >([]);
  const [compFilter, setCompFilter] = useState<CompFilter>("all");
  const [countryFilter, setCountryFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [salaryFilter, setSalaryFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [postedWindow, setPostedWindow] = useState<PostedWindow>("any");
  const [closingWindow, setClosingWindow] = useState<ClosingWindow>("any");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [page, setPage] = useState(1);

  // Modals
  const [detailsJob, setDetailsJob] = useState<JobDiscoveryListing | null>(null);
  const [trackPrefill, setTrackPrefill] =
    useState<Partial<ApplicationFormValues> | null>(null);
  const [isTrackOpen, setIsTrackOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  // Manual import state
  const [importCompany, setImportCompany] = useState("");
  const [importTitle, setImportTitle] = useState("");
  const [importUrl, setImportUrl] = useState("");
  const [importLocation, setImportLocation] = useState("");
  const [importSalary, setImportSalary] = useState("");
  const [importSource, setImportSource] = useState("LinkedIn Jobs");
  const [importClosing, setImportClosing] = useState("");
  const [importNotes, setImportNotes] = useState("");
  const [isImporting, setIsImporting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const savedLookup = useMemo(() => {
    const byUrl = new Map<string, SavedJob>();
    const byIdentity = new Map<string, SavedJob>();
    for (const sj of savedJobs) {
      const urlKey =
        sj.canonical_url ?? canonicalizeJobUrl(sj.source_url) ?? null;
      if (urlKey) byUrl.set(urlKey, sj);
      byIdentity.set(`${sj.normalized_company}::${sj.normalized_title}`, sj);
    }
    return { byUrl, byIdentity };
  }, [savedJobs]);

  const findSavedJob = (job: JobDiscoveryListing): SavedJob | undefined => {
    if (job.source_slug !== "itpro-lk") {
      const byUrl = savedLookup.byUrl.get(job.canonical_url);
      if (byUrl) return byUrl;
    }
    const idKey = `${normalizeCompanyName(job.company_name)}::${normalizeJobTitle(job.title)}`;
    return savedLookup.byIdentity.get(idKey);
  };

  const toggleCategory = (cat: JobCategory) => {
    setPage(1);
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const toggleEmployment = (emp: JobEmploymentFilter) => {
    setPage(1);
    setSelectedEmployment((prev) =>
      prev.includes(emp) ? prev.filter((e) => e !== emp) : [...prev, emp],
    );
  };

  const filteredListings = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const countryQ = countryFilter.trim().toLowerCase();
    const cityQ = cityFilter.trim().toLowerCase();
    const salaryQ = salaryFilter.trim().toLowerCase();
    const nowMs = Date.now();

    const filtered = initialListings.filter((job) => {
      if (q) {
        const hay = `${job.title} ${job.company_name} ${job.location ?? ""} ${job.description_snippet}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (selectedCategories.length > 0) {
        const hasCat = selectedCategories.some((c) =>
          job.categories.includes(c),
        );
        if (!hasCat) return false;
      }

      if (selectedEmployment.length > 0) {
        const hasEmp = selectedEmployment.every((e) =>
          job.employment_types.includes(e),
        );
        if (!hasEmp) return false;
      }

      if (compFilter !== "all" && job.compensation_type !== compFilter) {
        return false;
      }

      if (countryQ) {
        const hayCountry = `${job.country ?? ""} ${job.location ?? ""}`.toLowerCase();
        if (!hayCountry.includes(countryQ)) return false;
      }

      if (cityQ) {
        const hayCity = `${job.district_city ?? ""} ${job.location ?? ""}`.toLowerCase();
        if (!hayCity.includes(cityQ)) return false;
      }

      if (salaryQ) {
        if (!(job.salary_text ?? "").toLowerCase().includes(salaryQ)) {
          return false;
        }
      }

      if (sourceFilter !== "all" && job.source_name !== sourceFilter) {
        return false;
      }

      if (postedWindow !== "any") {
        if (!job.posted_at) return false;
        const postedMs = new Date(job.posted_at).getTime();
        if (Number.isNaN(postedMs)) return false;
        const days =
          postedWindow === "24h" ? 1 : postedWindow === "7d" ? 7 : 30;
        if (nowMs - postedMs > days * 86400000) return false;
      }

      if (closingWindow !== "any") {
        if (!job.closing_at) return false;
        if (closingWindow === "7d") {
          const closingMs = new Date(job.closing_at).getTime();
          if (
            Number.isNaN(closingMs) ||
            closingMs < nowMs ||
            closingMs - nowMs > 7 * 86400000
          ) {
            return false;
          }
        }
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === "company") {
        return a.company_name.localeCompare(b.company_name);
      }
      if (sortBy === "closing") {
        const ca = a.closing_at
          ? new Date(a.closing_at).getTime()
          : Number.MAX_SAFE_INTEGER;
        const cb = b.closing_at
          ? new Date(b.closing_at).getTime()
          : Number.MAX_SAFE_INTEGER;
        return ca - cb;
      }
      const pa = a.posted_at ? new Date(a.posted_at).getTime() : 0;
      const pb = b.posted_at ? new Date(b.posted_at).getTime() : 0;
      return pb - pa;
    });

    return filtered;
  }, [
    initialListings,
    keyword,
    selectedCategories,
    selectedEmployment,
    compFilter,
    countryFilter,
    cityFilter,
    salaryFilter,
    sourceFilter,
    postedWindow,
    closingWindow,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredListings.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedListings = filteredListings.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const handleToggleSave = async (job: JobDiscoveryListing) => {
    setSavingKey(job.id);
    setFeedback(null);
    const existingSaved = findSavedJob(job);

    try {
      if (existingSaved) {
        const res = await removeSavedJobAction(existingSaved.id);
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: res.error ?? "Failed to unsave job.",
          });
          return;
        }
        setSavedJobs((prev) => prev.filter((item) => item.id !== existingSaved.id));
        setFeedback({
          type: "success",
          text: `Removed ${job.title} from Saved Jobs.`,
        });
      } else {
        const res = await saveJobAction({
          job_listing_id: job.db_listing_id,
          source_name: job.source_name,
          source_url: job.apply_url,
          company_name: job.company_name,
          job_title: job.title,
          location: job.location,
          salary_text: job.salary_text,
          closing_at: job.closing_at,
        });
        if (!res.ok || !res.data) {
          setFeedback({
            type: "error",
            text: res.error ?? "Could not save job.",
          });
          return;
        }
        setSavedJobs((prev) => [res.data!, ...prev]);
        setFeedback({
          type: "success",
          text: res.message ?? `Saved ${job.title}.`,
        });
      }
      router.refresh();
    } finally {
      setSavingKey(null);
    }
  };

  const handleTrackJob = (job: JobDiscoveryListing) => {
    setTrackPrefill({
      company_name: job.company_name,
      job_title: job.title,
      location: job.location ?? "",
      job_url: job.apply_url,
      salary: job.salary_text ?? "",
      source_name: job.source_name,
      job_listing_id: job.db_listing_id ?? "",
    });
    setIsTrackOpen(true);
  };

  const handleManualImportSave = async (trackImmediately: boolean) => {
    if (!importCompany.trim() || !importTitle.trim()) {
      setFeedback({
        type: "error",
        text: "Company name and job title are required to import a job.",
      });
      return;
    }

    if (trackImmediately) {
      setIsImportOpen(false);
      setTrackPrefill({
        company_name: importCompany.trim(),
        job_title: importTitle.trim(),
        location: importLocation.trim(),
        job_url: importUrl.trim(),
        salary: importSalary.trim(),
        source_name: importSource.trim() || "Manual Import",
        notes: importNotes.trim(),
      });
      setIsTrackOpen(true);
      return;
    }

    setIsImporting(true);
    try {
      const res = await saveJobAction({
        source_name: importSource.trim() || "Manual Import",
        source_url: importUrl.trim() || null,
        company_name: importCompany.trim(),
        job_title: importTitle.trim(),
        location: importLocation.trim() || null,
        salary_text: importSalary.trim() || null,
        closing_at: importClosing ? `${importClosing}T17:00:00Z` : null,
        notes: importNotes.trim() || null,
      });

      if (!res.ok || !res.data) {
        setFeedback({
          type: "error",
          text: res.error ?? "Failed to import job.",
        });
        return;
      }

      setSavedJobs((prev) => [res.data!, ...prev]);
      setFeedback({
        type: "success",
        text: res.message ?? "Imported job to Saved Jobs.",
      });
      setIsImportOpen(false);
      setImportCompany("");
      setImportTitle("");
      setImportUrl("");
      setImportLocation("");
      setImportSalary("");
      setImportClosing("");
      setImportNotes("");
      router.refresh();
    } finally {
      setIsImporting(false);
    }
  };

  const clearAllFilters = () => {
    setKeyword("");
    setSelectedCategories([]);
    setSelectedEmployment([]);
    setCompFilter("all");
    setCountryFilter("");
    setCityFilter("");
    setSalaryFilter("");
    setSourceFilter("all");
    setPostedWindow("any");
    setClosingWindow("any");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Job Discovery
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Explore vacancies from permitted public APIs/RSS feeds or launch
            compliant searches across LinkedIn and Sri Lankan portals.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setIsImportOpen(true)}
          className="bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg hover:from-violet-500 hover:to-blue-500"
        >
          <Upload className="h-4 w-4" />
          <span>Import Job Manually</span>
        </Button>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("feed")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
            activeTab === "feed"
              ? "bg-violet-600 text-white shadow-md"
              : "border border-white/[0.08] bg-[#0B1224]/65 text-slate-300 hover:bg-white/[0.06]"
          }`}
        >
          <Compass className="h-4 w-4" />
          <span>Aggregated Public Feed ({filteredListings.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("portals")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
            activeTab === "portals"
              ? "bg-violet-600 text-white shadow-md"
              : "border border-white/[0.08] bg-[#0B1224]/65 text-slate-300 hover:bg-white/[0.06]"
          }`}
        >
          <Globe className="h-4 w-4" />
          <span>
            LinkedIn, Sri Lanka &amp; Gov Portals ({MANUAL_SOURCE_PORTALS.length})
          </span>
        </button>
      </div>

      {feedWarning && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-950/35 p-4 text-sm text-amber-200 backdrop-blur-xl">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <span>{feedWarning}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-xl ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-950/35 text-emerald-200"
              : "border-rose-500/30 bg-rose-950/35 text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "feed" ? (
        <>
          {/* Search & Multi-Category Filters */}
          <section className="space-y-4 rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="search"
                  placeholder="Search title, company, stack, or keywords..."
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Sort job listings"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="h-9 rounded-md border border-input bg-[#080D1B] px-3 text-sm text-slate-100"
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="closing">Sort: Closing Soon</option>
                  <option value="company">Sort: Company A–Z</option>
                </select>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAdvancedFilters((p) => !p)}
                  className="h-9 gap-1.5"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {showAdvancedFilters ? "Hide Filters" : "More Filters"}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearAllFilters}
                  className="h-9 text-xs text-slate-400 hover:text-white"
                >
                  Reset
                </Button>
              </div>
            </div>

            {/* Category Multi-select Pills */}
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Filter className="h-3 w-3" />
                Categories (Multi-select)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {JOB_CATEGORIES.map((category) => {
                  const active = selectedCategories.includes(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => toggleCategory(category)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-violet-600 text-white shadow-sm"
                          : "border border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-violet-400/40 hover:text-white"
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Employment Type Pills */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Role Level &amp; Work Mode
              </p>
              <div className="flex flex-wrap gap-1.5">
                {JOB_EMPLOYMENT_FILTERS.map((emp) => {
                  const active = selectedEmployment.includes(emp);
                  return (
                    <button
                      key={emp}
                      type="button"
                      onClick={() => toggleEmployment(emp)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-blue-600 text-white shadow-sm"
                          : "border border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-blue-400/40 hover:text-white"
                      }`}
                    >
                      {emp}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Collapsible Advanced Filters */}
            {showAdvancedFilters && (
              <div className="grid grid-cols-1 gap-3 border-t border-white/[0.07] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="filter-country" className="text-xs">
                    Country
                  </Label>
                  <Input
                    id="filter-country"
                    placeholder="e.g. Sri Lanka, USA, Remote"
                    value={countryFilter}
                    onChange={(e) => {
                      setCountryFilter(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="filter-city" className="text-xs">
                    District / City
                  </Label>
                  <Input
                    id="filter-city"
                    placeholder="e.g. Colombo, Kandy, London"
                    value={cityFilter}
                    onChange={(e) => {
                      setCityFilter(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="filter-salary" className="text-xs">
                    Salary Keyword
                  </Label>
                  <Input
                    id="filter-salary"
                    placeholder="e.g. 100k, USD, LKR"
                    value={salaryFilter}
                    onChange={(e) => {
                      setSalaryFilter(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="filter-comp" className="text-xs">
                    Compensation
                  </Label>
                  <select
                    id="filter-comp"
                    value={compFilter}
                    onChange={(e) => {
                      setCompFilter(e.target.value as CompFilter);
                      setPage(1);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 text-sm text-slate-100"
                  >
                    <option value="all">All (Paid &amp; Unspecified)</option>
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="filter-source" className="text-xs">
                    Job Source
                  </Label>
                  <select
                    id="filter-source"
                    value={sourceFilter}
                    onChange={(e) => {
                      setSourceFilter(e.target.value);
                      setPage(1);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 text-sm text-slate-100"
                  >
                    <option value="all">All Active Sources</option>
                    {activeSources.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="filter-posted" className="text-xs">
                    Posted Date
                  </Label>
                  <select
                    id="filter-posted"
                    value={postedWindow}
                    onChange={(e) => {
                      setPostedWindow(e.target.value as PostedWindow);
                      setPage(1);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 text-sm text-slate-100"
                  >
                    <option value="any">Any time</option>
                    <option value="24h">Last 24 hours</option>
                    <option value="7d">Last 7 days</option>
                    <option value="30d">Last 30 days</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="filter-closing" className="text-xs">
                    Closing Date
                  </Label>
                  <select
                    id="filter-closing"
                    value={closingWindow}
                    onChange={(e) => {
                      setClosingWindow(e.target.value as ClosingWindow);
                      setPage(1);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-[#080D1B] px-3 text-sm text-slate-100"
                  >
                    <option value="any">Any</option>
                    <option value="has_deadline">Has closing date</option>
                    <option value="7d">Closing within 7 days</option>
                  </select>
                </div>
              </div>
            )}
          </section>

          {/* Feed Grid */}
          {paginatedListings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 px-6 py-16 text-center backdrop-blur-xl">
              <Briefcase className="h-8 w-8 text-slate-500" />
              <h2 className="mt-3 text-base font-semibold text-white">
                No matching jobs in the aggregated feed
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Try clearing filters, or switch to the{" "}
                <button
                  type="button"
                  onClick={() => setActiveTab("portals")}
                  className="font-semibold text-violet-300 underline"
                >
                  LinkedIn, Sri Lanka &amp; Gov Portals
                </button>{" "}
                tab to search closed job boards directly.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearAllFilters}
                className="mt-4"
              >
                Clear All Filters
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {paginatedListings.map((job) => {
                  const isSaved = Boolean(findSavedJob(job));
                  const isSaving = savingKey === job.id;

                  return (
                    <article
                      key={job.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl transition-all hover:border-violet-400/40"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <a
                            href={job.attribution_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-blue-400/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-300 hover:bg-blue-500/20"
                          >
                            <span>{job.source_name}</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>

                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleToggleSave(job)}
                            aria-label={isSaved ? "Unsave job" : "Save job"}
                            className={`rounded-lg p-1.5 transition-colors ${
                              isSaved
                                ? "bg-violet-500/20 text-violet-300"
                                : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
                            }`}
                          >
                            {isSaving ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : isSaved ? (
                              <BookmarkCheck className="h-4 w-4" />
                            ) : (
                              <Bookmark className="h-4 w-4" />
                            )}
                          </button>
                        </div>

                        <div>
                          <h2 className="line-clamp-2 text-base font-semibold text-white">
                            {job.title}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-violet-300">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{job.company_name}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
                          {job.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {job.location}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(job.posted_at)}
                          </span>
                          {job.closing_at && (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Clock className="h-3.5 w-3.5" />
                              Closes {formatDate(job.closing_at)}
                            </span>
                          )}
                        </div>

                        {job.salary_text && (
                          <p className="text-xs font-medium text-emerald-300">
                            {job.salary_text}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          {job.categories.slice(0, 2).map((cat) => (
                            <span
                              key={cat}
                              className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-300"
                            >
                              {cat}
                            </span>
                          ))}
                          {job.employment_types.slice(0, 2).map((emp) => (
                            <span
                              key={emp}
                              className="rounded-md border border-violet-400/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-200"
                            >
                              {emp}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailsJob(job)}
                          className="h-8 px-2.5 text-xs text-slate-300 hover:text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Details</span>
                        </Button>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleTrackJob(job)}
                            className="h-8 bg-violet-600 px-3 text-xs text-white hover:bg-violet-500"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Track</span>
                          </Button>
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                          >
                            <span>Apply</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#0B1224]/65 px-5 py-3 backdrop-blur-xl">
                  <p className="text-xs text-slate-400">
                    Page {currentPage} of {totalPages} ({filteredListings.length}{" "}
                    jobs)
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={currentPage >= totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        /* Compliant Source Search Launcher & Manual Importer */
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 backdrop-blur-xl">
            <p className="text-sm text-slate-300">
              These job portals do not provide open public APIs or permit
              automated scraping. Use the compliant search launchers below to
              open official listings in a new tab, then click{" "}
              <span className="font-semibold text-violet-300">
                Import Job Manually
              </span>{" "}
              to save or track any role in HireFlow with duplicate protection.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {MANUAL_SOURCE_PORTALS.map((portal) => (
              <div
                key={portal.slug}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#0B1224]/65 p-5 shadow-[0_8px_32px_rgba(2,6,23,0.45)] backdrop-blur-xl"
              >
                <div className="space-y-2">
                  <span className="inline-flex rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-300">
                    {portal.region}
                  </span>
                  <h2 className="text-base font-semibold text-white">
                    {portal.name}
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-400">
                    {portal.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.07] pt-3">
                  <a
                    href={portal.buildSearchUrl(keyword, countryFilter || cityFilter)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.12]"
                  >
                    <span>
                      {portal.supportsQuerySearch && keyword.trim()
                        ? `Search "${keyword.trim()}"`
                        : `Open ${portal.name}`}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setImportSource(portal.name);
                      setIsImportOpen(true);
                    }}
                    className="bg-violet-600 text-xs text-white hover:bg-violet-500"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Import</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Job Details Modal */}
      {detailsJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="job-details-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setDetailsJob(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0B1224] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
              <div>
                <a
                  href={detailsJob.attribution_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-300 hover:underline"
                >
                  <span>Source: {detailsJob.source_name}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <h2
                  id="job-details-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {detailsJob.title}
                </h2>
                <p className="text-sm font-medium text-violet-300">
                  {detailsJob.company_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsJob(null)}
                aria-label="Close job details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                {detailsJob.location && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-3 py-1.5">
                    <MapPin className="h-3.5 w-3.5 text-violet-300" />
                    {detailsJob.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-3 py-1.5">
                  <Calendar className="h-3.5 w-3.5 text-blue-300" />
                  Posted: {formatDate(detailsJob.posted_at)}
                </span>
                {detailsJob.salary_text && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-emerald-300">
                    {detailsJob.salary_text}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Summary
                </h3>
                <p className="rounded-xl border border-white/[0.07] bg-[#080D1B]/60 p-4 text-sm leading-relaxed text-slate-300">
                  {detailsJob.description_snippet ||
                    "Open the original job posting for full responsibilities and application instructions."}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {detailsJob.categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-md bg-white/[0.05] px-2.5 py-1 text-xs text-slate-300"
                  >
                    {cat}
                  </span>
                ))}
                {detailsJob.employment_types.map((emp) => (
                  <span
                    key={emp}
                    className="rounded-md border border-violet-400/25 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200"
                  >
                    {emp}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] px-6 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleToggleSave(detailsJob)}
              >
                {findSavedJob(detailsJob) ? (
                  <>
                    <BookmarkCheck className="h-4 w-4 text-violet-300" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    <span>Save Job</span>
                  </>
                )}
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={detailsJob.apply_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.05] px-3.5 text-sm font-medium text-white hover:bg-white/[0.1]"
                >
                  <span>Apply on {detailsJob.source_name}</span>
                  <ExternalLink className="h-4 w-4" />
                </a>

                <Button
                  type="button"
                  onClick={() => {
                    const target = detailsJob;
                    setDetailsJob(null);
                    handleTrackJob(target);
                  }}
                  className="bg-violet-600 text-white hover:bg-violet-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>Track Application</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Job Importer Modal */}
      {isImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-job-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => !isImporting && setIsImportOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0B1224] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <h2
                  id="import-job-title"
                  className="text-lg font-semibold text-white"
                >
                  Import External Job Listing
                </h2>
                <p className="text-xs text-slate-400">
                  Import a job from LinkedIn, TopJobs.lk, XpressJobs, Intern.lk,
                  Careers.lk, or Government Gazette.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                aria-label="Close import modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="imp-company">Company Name *</Label>
                  <Input
                    id="imp-company"
                    value={importCompany}
                    onChange={(e) => setImportCompany(e.target.value)}
                    placeholder="e.g. WSO2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="imp-title">Job Title *</Label>
                  <Input
                    id="imp-title"
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder="e.g. Software Engineer Intern"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="imp-source">Source</Label>
                  <Input
                    id="imp-source"
                    value={importSource}
                    onChange={(e) => setImportSource(e.target.value)}
                    placeholder="e.g. TopJobs Sri Lanka"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="imp-location">Location</Label>
                  <Input
                    id="imp-location"
                    value={importLocation}
                    onChange={(e) => setImportLocation(e.target.value)}
                    placeholder="e.g. Colombo, Sri Lanka"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="imp-salary">Salary (optional)</Label>
                  <Input
                    id="imp-salary"
                    value={importSalary}
                    onChange={(e) => setImportSalary(e.target.value)}
                    placeholder="e.g. LKR 150,000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="imp-closing">Closing Date (optional)</Label>
                  <Input
                    id="imp-closing"
                    type="date"
                    value={importClosing}
                    onChange={(e) => setImportClosing(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-url">Original Job URL</Label>
                <Input
                  id="imp-url"
                  type="url"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imp-notes">Notes (optional)</Label>
                <textarea
                  id="imp-notes"
                  rows={2}
                  value={importNotes}
                  onChange={(e) => setImportNotes(e.target.value)}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
                  placeholder="Requirements, referral notes, or email contact..."
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2.5 border-t border-white/[0.08] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isImporting}
                  onClick={() => handleManualImportSave(false)}
                >
                  <Bookmark className="h-4 w-4" />
                  <span>Save for Later</span>
                </Button>
                <Button
                  type="button"
                  disabled={isImporting}
                  onClick={() => handleManualImportSave(true)}
                  className="bg-violet-600 text-white hover:bg-violet-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>Track Application Now</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ApplicationFormModal
        open={isTrackOpen}
        onClose={() => {
          setIsTrackOpen(false);
          setTrackPrefill(null);
        }}
        prefill={trackPrefill}
        onSuccess={(_app: Application, message: string) => {
          setFeedback({ type: "success", text: message });
          router.refresh();
        }}
      />
    </div>
  );
}
