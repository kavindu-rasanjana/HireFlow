-- ============================================================================
-- HireFlow Phase 2 Migration (Security Hardened):
-- Gmail OAuth Integration, Server-Only Token Vault & Foundation Tables
--
-- Review carefully and run manually in Supabase Dashboard -> SQL Editor.
-- Preserves all existing HireFlow tables, data, triggers, and RLS policies.
-- ============================================================================

-- 1. Connected Gmail Account Metadata (Non-sensitive, READ-ONLY for owners via PostgREST)
CREATE TABLE IF NOT EXISTS public.gmail_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_slot text NOT NULL CHECK (account_slot IN ('primary', 'secondary')),
  gmail_address text NOT NULL,
  connection_status text NOT NULL DEFAULT 'connected'
    CHECK (connection_status IN ('connected', 'disconnected', 'reconnect_required', 'sync_error')),
  granted_scope text NOT NULL DEFAULT 'https://www.googleapis.com/auth/gmail.readonly',
  token_expires_at timestamptz,
  has_refresh_token boolean NOT NULL DEFAULT false,
  gmail_history_id text,
  last_synced_at timestamptz,
  last_sync_status text,
  last_sync_error text,
  last_sync_stats jsonb,
  connected_at timestamptz,
  disconnected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, account_slot),
  UNIQUE (user_id, gmail_address),
  UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_gmail_accounts_user_status
  ON public.gmail_accounts (user_id, connection_status);

ALTER TABLE public.gmail_accounts ENABLE ROW LEVEL SECURITY;

-- Revoke all direct client privileges, then grant SELECT only to authenticated owners.
-- Account creation, connection status changes, and disconnects happen strictly on the server.
REVOKE ALL ON TABLE public.gmail_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gmail_accounts TO authenticated;
GRANT ALL ON TABLE public.gmail_accounts TO service_role;

DROP POLICY IF EXISTS "Users can view their own gmail accounts" ON public.gmail_accounts;
DROP POLICY IF EXISTS "Users can insert their own gmail accounts" ON public.gmail_accounts;
DROP POLICY IF EXISTS "Users can update their own gmail accounts" ON public.gmail_accounts;
DROP POLICY IF EXISTS "Users can delete their own gmail accounts" ON public.gmail_accounts;

CREATE POLICY "Users can view their own gmail accounts"
  ON public.gmail_accounts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 2. Strictly Server-Only Encrypted Gmail Token Vault
-- Unreachable from browser/PostgREST (zero privileges granted to PUBLIC, anon, authenticated).
-- Accessed exclusively by verified Next.js server routes/actions using service_role.
CREATE TABLE IF NOT EXISTS public.gmail_account_tokens (
  gmail_account_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_access_token text NOT NULL,
  encrypted_refresh_token text NOT NULL,
  token_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_gmail_account_tokens_owner
    FOREIGN KEY (gmail_account_id, user_id)
    REFERENCES public.gmail_accounts (id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gmail_account_tokens_user
  ON public.gmail_account_tokens (user_id);

ALTER TABLE public.gmail_account_tokens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.gmail_account_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.gmail_account_tokens TO service_role;

-- 3. Imported / Reviewed / Blocked Sent Gmail Message References
-- Note: ON DELETE SET NULL on gmail_account_id guarantees disconnecting or removing
-- an account never deletes tracked applications or message references.
CREATE TABLE IF NOT EXISTS public.gmail_application_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  gmail_account_id uuid REFERENCES public.gmail_accounts(id) ON DELETE SET NULL,
  gmail_address_snapshot text NOT NULL,
  application_id uuid REFERENCES public.applications(id) ON DELETE SET NULL,
  gmail_message_id text NOT NULL,
  gmail_thread_id text NOT NULL,
  recipient_email text,
  email_subject text,
  sent_at timestamptz,
  extracted_company text,
  extracted_title text,
  extracted_job_url text,
  confidence text NOT NULL DEFAULT 'low'
    CHECK (confidence IN ('high', 'medium', 'low')),
  import_status text NOT NULL DEFAULT 'needs_review'
    CHECK (import_status IN ('imported', 'needs_review', 'duplicate_blocked', 'dismissed')),
  duplicate_of_application_id uuid REFERENCES public.applications(id) ON DELETE SET NULL,
  duplicate_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, gmail_address_snapshot, gmail_message_id)
);

CREATE INDEX IF NOT EXISTS idx_gmail_messages_user_thread
  ON public.gmail_application_messages (user_id, gmail_thread_id);

CREATE INDEX IF NOT EXISTS idx_gmail_messages_user_status
  ON public.gmail_application_messages (user_id, import_status, sent_at DESC);

ALTER TABLE public.gmail_application_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.gmail_application_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gmail_application_messages TO authenticated;
GRANT ALL ON TABLE public.gmail_application_messages TO service_role;

DROP POLICY IF EXISTS "Users can view their own gmail application messages"
  ON public.gmail_application_messages;
DROP POLICY IF EXISTS "Users can insert their own gmail application messages"
  ON public.gmail_application_messages;
DROP POLICY IF EXISTS "Users can update their own gmail application messages"
  ON public.gmail_application_messages;
DROP POLICY IF EXISTS "Users can delete their own gmail application messages"
  ON public.gmail_application_messages;

CREATE POLICY "Users can view their own gmail application messages"
  ON public.gmail_application_messages
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 4. Detected Thread Replies (No full personal email bodies stored)
CREATE TABLE IF NOT EXISTS public.gmail_application_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  gmail_message_record_id uuid REFERENCES public.gmail_application_messages(id) ON DELETE SET NULL,
  gmail_account_id uuid REFERENCES public.gmail_accounts(id) ON DELETE SET NULL,
  gmail_reply_message_id text NOT NULL,
  gmail_thread_id text NOT NULL,
  sender_email text NOT NULL,
  sender_name text,
  reply_subject text,
  reply_snippet text,
  reply_category text NOT NULL
    CHECK (
      reply_category IN (
        'interview_invitation',
        'rejection',
        'assessment_invitation',
        'additional_info_requested',
        'general_response',
        'automatic_reply'
      )
    ),
  is_automated boolean NOT NULL DEFAULT false,
  received_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, gmail_reply_message_id)
);

CREATE INDEX IF NOT EXISTS idx_gmail_replies_application_received
  ON public.gmail_application_replies (application_id, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_gmail_replies_user_thread
  ON public.gmail_application_replies (user_id, gmail_thread_id);

ALTER TABLE public.gmail_application_replies ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.gmail_application_replies FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gmail_application_replies TO authenticated;
GRANT ALL ON TABLE public.gmail_application_replies TO service_role;

DROP POLICY IF EXISTS "Users can view their own gmail application replies"
  ON public.gmail_application_replies;
DROP POLICY IF EXISTS "Users can insert their own gmail application replies"
  ON public.gmail_application_replies;
DROP POLICY IF EXISTS "Users can update their own gmail application replies"
  ON public.gmail_application_replies;
DROP POLICY IF EXISTS "Users can delete their own gmail application replies"
  ON public.gmail_application_replies;

CREATE POLICY "Users can view their own gmail application replies"
  ON public.gmail_application_replies
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 5. Additive, Non-Breaking Gmail & Reply Metadata on public.applications
-- Intentionally avoids restrictive unique indexes on (normalized_company, normalized_title)
-- so different job vacancies at the same company and manual overrides are never blocked.
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS gmail_account_id uuid REFERENCES public.gmail_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS gmail_account_email text,
  ADD COLUMN IF NOT EXISTS gmail_message_id text,
  ADD COLUMN IF NOT EXISTS gmail_thread_id text,
  ADD COLUMN IF NOT EXISTS email_response_status text,
  ADD COLUMN IF NOT EXISTS reply_category text,
  ADD COLUMN IF NOT EXISTS last_reply_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_reply_sender text,
  ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status_confirmed_by_user boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'applications_email_response_status_check'
  ) THEN
    ALTER TABLE public.applications
      ADD CONSTRAINT applications_email_response_status_check
      CHECK (
        email_response_status IS NULL
        OR email_response_status IN ('awaiting_reply', 'reply_received', 'needs_review')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'applications_reply_category_check'
  ) THEN
    ALTER TABLE public.applications
      ADD CONSTRAINT applications_reply_category_check
      CHECK (
        reply_category IS NULL
        OR reply_category IN (
          'interview_invitation',
          'rejection',
          'assessment_invitation',
          'additional_info_requested',
          'general_response',
          'automatic_reply'
        )
      );
  END IF;
END
$$;

-- Guarantee an exact Gmail message can never create duplicate application rows,
-- while keeping distinct vacancies and manual entries unrestricted.
CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_user_gmail_message
  ON public.applications (user_id, gmail_message_id)
  WHERE gmail_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_applications_user_gmail_thread
  ON public.applications (user_id, gmail_thread_id)
  WHERE gmail_thread_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_applications_user_canonical_url
  ON public.applications (user_id, canonical_job_url)
  WHERE canonical_job_url IS NOT NULL;
