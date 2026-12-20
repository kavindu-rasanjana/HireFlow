-- ============================================================================
-- HireFlow: CV text for Ask HireFlow's CV <-> job match score.
-- One row per user; only the owner can read or change it.
-- Run in Supabase Dashboard -> SQL Editor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_cvs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cv_text text NOT NULL CHECK (char_length(cv_text) <= 20000),
  file_name text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_cvs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_cvs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_cvs TO authenticated;

DROP POLICY IF EXISTS "Users can view their own CV" ON public.user_cvs;
CREATE POLICY "Users can view their own CV"
  ON public.user_cvs FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own CV" ON public.user_cvs;
CREATE POLICY "Users can insert their own CV"
  ON public.user_cvs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own CV" ON public.user_cvs;
CREATE POLICY "Users can update their own CV"
  ON public.user_cvs FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own CV" ON public.user_cvs;
CREATE POLICY "Users can delete their own CV"
  ON public.user_cvs FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
