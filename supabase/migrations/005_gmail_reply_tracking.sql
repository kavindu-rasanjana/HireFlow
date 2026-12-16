-- ============================================================================
-- HireFlow Phase 4 Migration: Gmail Reply Detection & Response Tracking
-- Review carefully and run manually in Supabase Dashboard -> SQL Editor.
-- Additive only: preserves all existing tables, data, triggers, and RLS.
-- ============================================================================

-- 1. Track reply-check timestamps & summary stats independently on gmail_accounts
ALTER TABLE public.gmail_accounts
  ADD COLUMN IF NOT EXISTS last_replies_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_reply_sync_status text,
  ADD COLUMN IF NOT EXISTS last_reply_sync_error text,
  ADD COLUMN IF NOT EXISTS last_reply_sync_stats jsonb;

-- 2. Allow reply rows to link to gmail_application_messages even before an
--    application_id is confirmed (e.g. needs_review threads).
ALTER TABLE public.gmail_application_replies
  ALTER COLUMN application_id DROP NOT NULL;

-- Expand reply_category CHECK constraint on public.gmail_application_replies
-- to include application_received and needs_review.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.gmail_application_replies'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%reply_category%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.gmail_application_replies DROP CONSTRAINT IF EXISTS %I',
      r.conname
    );
  END LOOP;

  ALTER TABLE public.gmail_application_replies
    ADD CONSTRAINT gmail_application_replies_reply_category_check
    CHECK (
      reply_category IN (
        'interview_invitation',
        'rejection',
        'assessment_invitation',
        'additional_info_requested',
        'application_received',
        'general_response',
        'automatic_reply',
        'needs_review'
      )
    );
END
$$;

-- 3. Store latest reply summary & response status on public.gmail_application_messages
ALTER TABLE public.gmail_application_messages
  ADD COLUMN IF NOT EXISTS response_status text NOT NULL DEFAULT 'awaiting_reply',
  ADD COLUMN IF NOT EXISTS latest_reply_category text,
  ADD COLUMN IF NOT EXISTS latest_reply_at timestamptz,
  ADD COLUMN IF NOT EXISTS latest_reply_sender text,
  ADD COLUMN IF NOT EXISTS latest_reply_subject text,
  ADD COLUMN IF NOT EXISTS latest_reply_snippet text,
  ADD COLUMN IF NOT EXISTS reply_count integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  ALTER TABLE public.gmail_application_messages
    DROP CONSTRAINT IF EXISTS gmail_application_messages_response_status_check;

  ALTER TABLE public.gmail_application_messages
    ADD CONSTRAINT gmail_application_messages_response_status_check
    CHECK (
      response_status IN (
        'awaiting_reply',
        'reply_received',
        'interview',
        'rejected',
        'assessment',
        'needs_review'
      )
    );

  ALTER TABLE public.gmail_application_messages
    DROP CONSTRAINT IF EXISTS gmail_application_messages_latest_reply_category_check;

  ALTER TABLE public.gmail_application_messages
    ADD CONSTRAINT gmail_application_messages_latest_reply_category_check
    CHECK (
      latest_reply_category IS NULL
      OR latest_reply_category IN (
        'interview_invitation',
        'rejection',
        'assessment_invitation',
        'additional_info_requested',
        'application_received',
        'general_response',
        'automatic_reply',
        'needs_review'
      )
    );
END
$$;

CREATE INDEX IF NOT EXISTS idx_gmail_messages_user_response_status
  ON public.gmail_application_messages (user_id, response_status, latest_reply_at DESC);

-- 4. Expand email_response_status and reply_category constraints on public.applications
DO $$
BEGIN
  ALTER TABLE public.applications
    DROP CONSTRAINT IF EXISTS applications_email_response_status_check;

  ALTER TABLE public.applications
    ADD CONSTRAINT applications_email_response_status_check
    CHECK (
      email_response_status IS NULL
      OR email_response_status IN (
        'awaiting_reply',
        'reply_received',
        'interview',
        'rejected',
        'assessment',
        'needs_review'
      )
    );

  ALTER TABLE public.applications
    DROP CONSTRAINT IF EXISTS applications_reply_category_check;

  ALTER TABLE public.applications
    ADD CONSTRAINT applications_reply_category_check
    CHECK (
      reply_category IS NULL
      OR reply_category IN (
        'interview_invitation',
        'rejection',
        'assessment_invitation',
        'additional_info_requested',
        'application_received',
        'general_response',
        'automatic_reply',
        'needs_review'
      )
    );
END
$$;

NOTIFY pgrst, 'reload schema';
