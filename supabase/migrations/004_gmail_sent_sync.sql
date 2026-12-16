-- ============================================================================
-- HireFlow Phase 3 Migration: Gmail Sent Email & CV Attachment Metadata
-- Review carefully and run manually in Supabase Dashboard -> SQL Editor.
-- Additive only: preserves all existing tables, data, triggers, and RLS.
-- ============================================================================

ALTER TABLE public.gmail_application_messages
  ADD COLUMN IF NOT EXISTS attachment_filenames text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS attachment_mime_types text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS attachment_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sanitized_snippet text;

CREATE INDEX IF NOT EXISTS idx_gmail_messages_user_sent_at
  ON public.gmail_application_messages (user_id, sent_at DESC);

NOTIFY pgrst, 'reload schema';
