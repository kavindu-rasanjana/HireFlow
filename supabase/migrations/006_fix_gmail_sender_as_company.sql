-- ============================================================================
-- HireFlow: fix Gmail-imported applications whose company name is the
-- applicant's own name.
--
-- Subjects such as "Application for Mobile Developer Intern – Kavindu Rasanjana"
-- used to be parsed as "<title> – <company>", so the sender's name was saved
-- as the company. This replaces such names with the company taken from the
-- recipient address (careers@elzian.com -> "Elzian").
--
-- Safe to run more than once. Run in Supabase Dashboard -> SQL Editor.
-- ============================================================================

WITH candidates AS (
  SELECT
    a.id,
    lower(split_part(split_part(a.recipient_email, '@', 2), '.', 1)) AS domain_label
  FROM public.applications a
  LEFT JOIN auth.users u ON u.id = a.user_id
  WHERE a.source_name = 'Gmail Sync'
    AND a.recipient_email LIKE '%@%'
    AND length(regexp_replace(lower(a.company_name), '[^a-z]', '', 'g')) >= 4
    AND (
      -- company equals the Gmail address the email was sent from
      regexp_replace(lower(a.company_name), '[^a-z]', '', 'g') =
        regexp_replace(lower(split_part(coalesce(a.gmail_account_email, ''), '@', 1)), '[^a-z]', '', 'g')
      -- or the user's profile name
      OR regexp_replace(lower(a.company_name), '[^a-z]', '', 'g') =
        regexp_replace(lower(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), '[^a-z]', '', 'g')
    )
)
UPDATE public.applications a
SET
  company_name = initcap(replace(replace(c.domain_label, '-', ' '), '_', ' ')),
  normalized_company = replace(replace(c.domain_label, '-', ' '), '_', ' ')
FROM candidates c
WHERE a.id = c.id
  AND length(c.domain_label) >= 3
  AND c.domain_label NOT IN (
    'gmail', 'googlemail', 'yahoo', 'hotmail', 'outlook', 'live', 'icloud',
    'proton', 'protonmail', 'aol', 'msn', 'ymail', 'zoho',
    'mail', 'email', 'careers', 'career', 'jobs', 'hr', 'recruit',
    'recruitment', 'talent', 'apply', 'www'
  );
