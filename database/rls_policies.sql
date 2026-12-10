-- =============================================================================
-- AI Newsroom – Row-Level Security (RLS) Policies
-- Run AFTER database/schema.sql in Supabase SQL Editor.
-- =============================================================================

-- Authoritative role helper resolved server-side from public.profiles
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claim_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extracted_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extracted_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.date_inconsistencies ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. PROFILES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
ON public.profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
);

DROP POLICY IF EXISTS "profiles_update_own_name_only" ON public.profiles;
CREATE POLICY "profiles_update_own_name_only"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
);

DROP POLICY IF EXISTS "profiles_admin_manage" ON public.profiles;
CREATE POLICY "profiles_admin_manage"
ON public.profiles FOR UPDATE
TO authenticated
USING (public.current_user_role() = 'administrator')
WITH CHECK (public.current_user_role() = 'administrator');

-- -----------------------------------------------------------------------------
-- 2. ARTICLES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "articles_select_authenticated" ON public.articles;
CREATE POLICY "articles_select_authenticated"
ON public.articles FOR SELECT
TO authenticated
USING (
  submitted_by = auth.uid()
  OR public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
);

DROP POLICY IF EXISTS "articles_insert_authenticated" ON public.articles;
CREATE POLICY "articles_insert_authenticated"
ON public.articles FOR INSERT
TO authenticated
WITH CHECK (
  submitted_by = auth.uid()
  AND article_status = 'draft_submitted'
);

DROP POLICY IF EXISTS "articles_update_editorial" ON public.articles;
CREATE POLICY "articles_update_editorial"
ON public.articles FOR UPDATE
TO authenticated
USING (
  (submitted_by = auth.uid() AND article_status IN ('draft_submitted', 'revision_requested'))
  OR public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
)
WITH CHECK (
  (
    article_status IN ('draft_submitted', 'extracting', 'in_review')
    AND (
      submitted_by = auth.uid()
      OR public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
    )
  )
  OR (
    article_status IN ('approved', 'rejected', 'revision_requested')
    AND public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  )
);

DROP POLICY IF EXISTS "articles_delete_drafts" ON public.articles;
CREATE POLICY "articles_delete_drafts"
ON public.articles FOR DELETE
TO authenticated
USING (
  article_status IN ('draft_submitted', 'in_review')
  AND (
    submitted_by = auth.uid()
    OR public.current_user_role() IN ('senior_editor', 'administrator')
  )
);

-- -----------------------------------------------------------------------------
-- 3. CLAIMS
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "claims_select_authenticated" ON public.claims;
CREATE POLICY "claims_select_authenticated"
ON public.claims FOR SELECT
TO authenticated
USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (
    SELECT 1 FROM public.articles a
    WHERE a.id = article_id AND a.submitted_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "claims_insert_editors" ON public.claims;
CREATE POLICY "claims_insert_editors"
ON public.claims FOR INSERT
TO authenticated
WITH CHECK (
  verification_status = 'Pending'
  AND public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
);

DROP POLICY IF EXISTS "claims_update_editors" ON public.claims;
CREATE POLICY "claims_update_editors"
ON public.claims FOR UPDATE
TO authenticated
USING (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'))
WITH CHECK (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'));

-- -----------------------------------------------------------------------------
-- 4. SOURCES & 5. CLAIM_EVIDENCE
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "sources_select_authenticated" ON public.sources;
CREATE POLICY "sources_select_authenticated"
ON public.sources FOR SELECT
TO authenticated
USING (
  added_by = auth.uid()
  OR public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (
    SELECT 1
    FROM public.claim_evidence ce
    JOIN public.claims c ON c.id = ce.claim_id
    JOIN public.articles a ON a.id = c.article_id
    WHERE ce.source_id = sources.id AND a.submitted_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "sources_insert_editors" ON public.sources;
CREATE POLICY "sources_insert_editors"
ON public.sources FOR INSERT
TO authenticated
WITH CHECK (
  added_by = auth.uid()
  AND public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
);

DROP POLICY IF EXISTS "sources_update_editors" ON public.sources;
CREATE POLICY "sources_update_editors"
ON public.sources FOR UPDATE
TO authenticated
USING (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'))
WITH CHECK (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'));

DROP POLICY IF EXISTS "claim_evidence_select_authenticated" ON public.claim_evidence;
CREATE POLICY "claim_evidence_select_authenticated"
ON public.claim_evidence FOR SELECT
TO authenticated
USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (
    SELECT 1
    FROM public.claims c
    JOIN public.articles a ON a.id = c.article_id
    WHERE c.id = claim_id AND a.submitted_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "claim_evidence_insert_editors" ON public.claim_evidence;
CREATE POLICY "claim_evidence_insert_editors"
ON public.claim_evidence FOR INSERT
TO authenticated
WITH CHECK (
  added_by = auth.uid()
  AND public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
);

DROP POLICY IF EXISTS "claim_evidence_delete_editors" ON public.claim_evidence;
CREATE POLICY "claim_evidence_delete_editors"
ON public.claim_evidence FOR DELETE
TO authenticated
USING (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'));

-- -----------------------------------------------------------------------------
-- 6. VERIFICATIONS & 7. ACTIVITY_LOGS (Immutable Append-Only)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "verifications_select_authenticated" ON public.verifications;
CREATE POLICY "verifications_select_authenticated"
ON public.verifications FOR SELECT
TO authenticated
USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (
    SELECT 1 FROM public.articles a
    WHERE a.id = article_id AND a.submitted_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "verifications_insert_editors" ON public.verifications;
CREATE POLICY "verifications_insert_editors"
ON public.verifications FOR INSERT
TO authenticated
WITH CHECK (
  verified_by = auth.uid()
  AND public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
);

DROP POLICY IF EXISTS "activity_logs_select_authenticated" ON public.activity_logs;
CREATE POLICY "activity_logs_select_authenticated"
ON public.activity_logs FOR SELECT
TO authenticated
USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (
    SELECT 1 FROM public.articles a
    WHERE a.id = article_id AND a.submitted_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "activity_logs_insert_actor" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_actor"
ON public.activity_logs FOR INSERT
TO authenticated
WITH CHECK (actor_id = auth.uid());

-- -----------------------------------------------------------------------------
-- SUPPORTING EXTRACTION TABLES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "extracted_dates_select_auth" ON public.extracted_dates;
CREATE POLICY "extracted_dates_select_auth"
ON public.extracted_dates FOR SELECT TO authenticated USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (SELECT 1 FROM public.articles a WHERE a.id = article_id AND a.submitted_by = auth.uid())
);

DROP POLICY IF EXISTS "extracted_numbers_select_auth" ON public.extracted_numbers;
CREATE POLICY "extracted_numbers_select_auth"
ON public.extracted_numbers FOR SELECT TO authenticated USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (SELECT 1 FROM public.articles a WHERE a.id = article_id AND a.submitted_by = auth.uid())
);

DROP POLICY IF EXISTS "date_inconsistencies_select_auth" ON public.date_inconsistencies;
CREATE POLICY "date_inconsistencies_select_auth"
ON public.date_inconsistencies FOR SELECT TO authenticated USING (
  public.current_user_role() IN ('editor', 'senior_editor', 'administrator')
  OR EXISTS (SELECT 1 FROM public.articles a WHERE a.id = article_id AND a.submitted_by = auth.uid())
);

DROP POLICY IF EXISTS "date_inconsistencies_update_editors" ON public.date_inconsistencies;
CREATE POLICY "date_inconsistencies_update_editors"
ON public.date_inconsistencies FOR UPDATE
TO authenticated
USING (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'))
WITH CHECK (public.current_user_role() IN ('editor', 'senior_editor', 'administrator'));
