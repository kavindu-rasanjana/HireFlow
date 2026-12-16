-- ============================================================================
-- HireFlow v2 Migration: Job Discovery, Saved Jobs, Duplicate Protection,
-- Email Application Tracking, and Reminders
-- Run this script in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Shared Job Catalog: Job Sources (read-only for authenticated users)
CREATE TABLE IF NOT EXISTS public.job_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('api', 'rss', 'ats', 'manual_link')),
  base_url text NOT NULL,
  feed_url text,
  supports_auto_sync boolean NOT NULL DEFAULT false,
  attribution_text text NOT NULL,
  attribution_url text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  last_sync_status text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Shared Job Catalog: Job Listings (read-only for authenticated users)
CREATE TABLE IF NOT EXISTS public.job_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.job_sources(id) ON DELETE CASCADE,
  external_id text NOT NULL,
  canonical_url text NOT NULL,
  apply_url text NOT NULL,
  title text NOT NULL,
  normalized_title text NOT NULL,
  company_name text NOT NULL,
  normalized_company text NOT NULL,
  location text,
  country text,
  district_city text,
  is_remote boolean NOT NULL DEFAULT false,
  categories text[] NOT NULL DEFAULT '{}',
  employment_types text[] NOT NULL DEFAULT '{}',
  compensation_type text NOT NULL DEFAULT 'unknown'
    CHECK (compensation_type IN ('paid', 'unpaid', 'unknown')),
  salary_text text,
  salary_min numeric,
  salary_max numeric,
  description_snippet text,
  posted_at timestamptz,
  closing_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_job_listings_active_posted
  ON public.job_listings (is_active, posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_listings_closing
  ON public.job_listings (closing_at)
  WHERE closing_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_job_listings_categories
  ON public.job_listings USING GIN (categories);
CREATE INDEX IF NOT EXISTS idx_job_listings_employment_types
  ON public.job_listings USING GIN (employment_types);
CREATE INDEX IF NOT EXISTS idx_job_listings_canonical_url
  ON public.job_listings (canonical_url);

ALTER TABLE public.job_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_listings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.job_sources FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.job_listings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.job_sources TO authenticated;
GRANT SELECT ON TABLE public.job_listings TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can read active job sources"
  ON public.job_sources;
CREATE POLICY "Authenticated users can read active job sources"
  ON public.job_sources
  FOR SELECT
  TO authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Authenticated users can read active job listings"
  ON public.job_listings;
CREATE POLICY "Authenticated users can read active job listings"
  ON public.job_listings
  FOR SELECT
  TO authenticated
  USING (is_active = true);

-- 3. Private User Table: Saved Jobs
CREATE TABLE IF NOT EXISTS public.saved_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_listing_id uuid REFERENCES public.job_listings(id) ON DELETE SET NULL,
  source_name text NOT NULL,
  source_url text,
  canonical_url text,
  company_name text NOT NULL,
  normalized_company text NOT NULL,
  job_title text NOT NULL,
  normalized_title text NOT NULL,
  location text,
  salary_text text,
  closing_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_jobs_user_listing
  ON public.saved_jobs (user_id, job_listing_id)
  WHERE job_listing_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_saved_jobs_user_created
  ON public.saved_jobs (user_id, created_at DESC);

ALTER TABLE public.saved_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own saved jobs" ON public.saved_jobs;
CREATE POLICY "Users can view their own saved jobs"
  ON public.saved_jobs FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own saved jobs" ON public.saved_jobs;
CREATE POLICY "Users can insert their own saved jobs"
  ON public.saved_jobs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own saved jobs" ON public.saved_jobs;
CREATE POLICY "Users can update their own saved jobs"
  ON public.saved_jobs FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own saved jobs" ON public.saved_jobs;
CREATE POLICY "Users can delete their own saved jobs"
  ON public.saved_jobs FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 4. Additive, Non-Breaking Extensions to public.applications
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS job_listing_id uuid REFERENCES public.job_listings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_name text,
  ADD COLUMN IF NOT EXISTS canonical_job_url text,
  ADD COLUMN IF NOT EXISTS normalized_company text,
  ADD COLUMN IF NOT EXISTS normalized_title text,
  ADD COLUMN IF NOT EXISTS application_method text NOT NULL DEFAULT 'website',
  ADD COLUMN IF NOT EXISTS recipient_email text,
  ADD COLUMN IF NOT EXISTS email_subject text,
  ADD COLUMN IF NOT EXISTS cv_version text,
  ADD COLUMN IF NOT EXISTS follow_up_date date;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'applications_application_method_check'
  ) THEN
    ALTER TABLE public.applications
      ADD CONSTRAINT applications_application_method_check
      CHECK (application_method IN ('website', 'email', 'referral', 'recruiter', 'other'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_applications_user_dedupe
  ON public.applications (user_id, normalized_company, normalized_title);

-- 5. Private User Table: Reminders
CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid REFERENCES public.applications(id) ON DELETE CASCADE,
  saved_job_id uuid REFERENCES public.saved_jobs(id) ON DELETE CASCADE,
  reminder_type text NOT NULL CHECK (reminder_type IN ('deadline', 'follow_up', 'interview', 'assessment')),
  title text NOT NULL,
  due_at timestamptz NOT NULL,
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reminders_user_due
  ON public.reminders (user_id, is_completed, due_at ASC);

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own reminders" ON public.reminders;
CREATE POLICY "Users can view their own reminders"
  ON public.reminders FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own reminders" ON public.reminders;
CREATE POLICY "Users can insert their own reminders"
  ON public.reminders FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own reminders" ON public.reminders;
CREATE POLICY "Users can update their own reminders"
  ON public.reminders FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own reminders" ON public.reminders;
CREATE POLICY "Users can delete their own reminders"
  ON public.reminders FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 6. Private User Table: Notification Preferences
CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  in_app_enabled boolean NOT NULL DEFAULT true,
  email_digest_enabled boolean NOT NULL DEFAULT false,
  deadline_lead_hours integer NOT NULL DEFAULT 48 CHECK (deadline_lead_hours >= 1 AND deadline_lead_hours <= 336),
  follow_up_default_days integer NOT NULL DEFAULT 7 CHECK (follow_up_default_days >= 1 AND follow_up_default_days <= 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own notification preferences"
  ON public.user_notification_preferences;
CREATE POLICY "Users can view their own notification preferences"
  ON public.user_notification_preferences FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own notification preferences"
  ON public.user_notification_preferences;
CREATE POLICY "Users can insert their own notification preferences"
  ON public.user_notification_preferences FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own notification preferences"
  ON public.user_notification_preferences;
CREATE POLICY "Users can update their own notification preferences"
  ON public.user_notification_preferences FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 7. Seed Permitted Sources & Compliant Manual Directory
INSERT INTO public.job_sources (
  slug, name, source_type, base_url, feed_url, supports_auto_sync, attribution_text, attribution_url
)
VALUES
  ('remotive', 'Remotive', 'api', 'https://remotive.com', 'https://remotive.com/api/remote-jobs', true, 'Jobs sourced from Remotive', 'https://remotive.com'),
  ('arbeitnow', 'Arbeitnow', 'api', 'https://www.arbeitnow.com', 'https://www.arbeitnow.com/api/job-board-api', true, 'Jobs sourced from Arbeitnow', 'https://www.arbeitnow.com'),
  ('himalayas', 'Himalayas', 'api', 'https://himalayas.app', 'https://himalayas.app/jobs/api', true, 'Jobs sourced from Himalayas', 'https://himalayas.app'),
  ('remoteok', 'Remote OK', 'api', 'https://remoteok.com', 'https://remoteok.com/api', true, 'Jobs sourced from Remote OK', 'https://remoteok.com'),
  ('weworkremotely', 'We Work Remotely', 'rss', 'https://weworkremotely.com', 'https://weworkremotely.com/remote-jobs.rss', true, 'Jobs sourced from We Work Remotely', 'https://weworkremotely.com'),
  ('itpro-lk', 'ITPro.lk', 'api', 'https://itpro.lk', 'https://itpro.lk/api/v1/jobs', true, 'Sri Lanka tech jobs from ITPro.lk', 'https://itpro.lk'),
  ('greenhouse', 'Greenhouse Career Boards', 'ats', 'https://boards.greenhouse.io', NULL, true, 'Official Company Career Pages (Greenhouse)', 'https://boards.greenhouse.io'),
  ('lever', 'Lever Career Boards', 'ats', 'https://jobs.lever.co', NULL, true, 'Official Company Career Pages (Lever)', 'https://jobs.lever.co'),
  ('ashby', 'Ashby Career Boards', 'ats', 'https://jobs.ashbyhq.com', NULL, true, 'Official Company Career Pages (Ashby)', 'https://jobs.ashbyhq.com'),
  ('linkedin-manual', 'LinkedIn Jobs', 'manual_link', 'https://www.linkedin.com/jobs', NULL, false, 'Search externally on LinkedIn Jobs & import manually', 'https://www.linkedin.com/jobs'),
  ('topjobs-manual', 'TopJobs Sri Lanka', 'manual_link', 'https://www.topjobs.lk', NULL, false, 'Search externally on TopJobs.lk & import manually', 'https://www.topjobs.lk'),
  ('xpressjobs-manual', 'XpressJobs', 'manual_link', 'https://xpress.jobs', NULL, false, 'Search externally on XpressJobs & import manually', 'https://xpress.jobs'),
  ('intern-lk-manual', 'Intern.lk', 'manual_link', 'https://intern.lk', NULL, false, 'Search externally on Intern.lk & import manually', 'https://intern.lk'),
  ('careers-lk-manual', 'Careers.lk', 'manual_link', 'https://careers.lk', NULL, false, 'Search externally on Careers.lk & import manually', 'https://careers.lk'),
  ('srilanka-gov-manual', 'Sri Lanka Government Portals', 'manual_link', 'https://www.documents.gov.lk', NULL, false, 'Official Gazette, PSC (psc.gov.lk) & Public Admin (pubad.gov.lk)', 'https://www.documents.gov.lk')
ON CONFLICT (slug) DO NOTHING;
