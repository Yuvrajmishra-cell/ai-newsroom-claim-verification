-- =============================================================================
-- AI Newsroom – Intelligent News Content Verification Platform
-- Supabase PostgreSQL Schema (Case Study No. 168)
-- Budget Target: ₹0 (Supabase Free Tier Compatible)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. PROFILES
-- Mirrors auth.users with authoritative server-side editorial roles.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'editor'
    CHECK (role IN ('reporter', 'editor', 'senior_editor', 'administrator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically provision a profile row on Supabase Auth signup.
-- Client metadata cannot elevate a user to administrator/senior_editor.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    'editor'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 2. ARTICLES
-- Submitted news drafts (paste or .txt) and binding human publication status.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 5 AND 240),
  byline_author TEXT,
  section_beat TEXT NOT NULL DEFAULT 'General',
  submission_method TEXT NOT NULL
    CHECK (submission_method IN ('paste', 'txt_upload')),
  original_filename TEXT,
  raw_text TEXT NOT NULL CHECK (char_length(raw_text) BETWEEN 50 AND 50000),
  word_count INTEGER NOT NULL CHECK (word_count > 0),
  target_publish_date DATE NOT NULL DEFAULT CURRENT_DATE,
  article_status TEXT NOT NULL DEFAULT 'draft_submitted'
    CHECK (article_status IN (
      'draft_submitted',
      'extracting',
      'in_review',
      'revision_requested',
      'approved',
      'rejected'
    )),
  ai_model_used TEXT,
  ai_extracted_at TIMESTAMPTZ,
  decided_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decision_notes TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_human_decision_required CHECK (
    (article_status NOT IN ('approved', 'rejected', 'revision_requested'))
    OR (
      decided_by IS NOT NULL
      AND decided_at IS NOT NULL
      AND char_length(trim(COALESCE(decision_notes, ''))) >= 5
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_articles_status ON public.articles(article_status);
CREATE INDEX IF NOT EXISTS idx_articles_submitted_by ON public.articles(submitted_by);
CREATE INDEX IF NOT EXISTS idx_articles_created_at ON public.articles(created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. CLAIMS
-- Atomic extracted statements classified into fact, opinion, or quotation.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL CHECK (sequence_number > 0),
  claim_text TEXT NOT NULL CHECK (char_length(trim(claim_text)) >= 3),
  claim_type TEXT NOT NULL
    CHECK (claim_type IN ('verifiable_fact', 'opinion', 'quotation')),
  exact_quote TEXT,
  quote_speaker TEXT,
  quote_integrity_ok BOOLEAN NOT NULL DEFAULT TRUE,
  char_start INTEGER CHECK (char_start >= 0),
  char_end INTEGER CHECK (char_end >= char_start),
  -- Triage hint only; NEVER evaluated by publication approval gates
  ai_triage_confidence NUMERIC(3,2) CHECK (ai_triage_confidence BETWEEN 0.00 AND 1.00),
  ai_extraction_rationale TEXT,
  entities JSONB NOT NULL DEFAULT '[]'::jsonb,
  needs_source BOOLEAN NOT NULL DEFAULT TRUE,
  potential_issues JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (verification_status IN (
      'Pending',
      'Verified',
      'Unsupported',
      'Contradicted',
      'Needs Further Review',
      'Not Applicable'
    )),
  verification_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  verified_at TIMESTAMPTZ,
  is_unsupported_flagged BOOLEAN GENERATED ALWAYS AS (
    verification_status IN ('Unsupported', 'Contradicted')
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (article_id, sequence_number),

  CONSTRAINT chk_quotation_has_exact_quote CHECK (
    claim_type <> 'quotation' OR (exact_quote IS NOT NULL AND char_length(exact_quote) > 0)
  ),
  CONSTRAINT chk_human_verifier_required CHECK (
    verification_status = 'Pending'
    OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_claims_article_id ON public.claims(article_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON public.claims(verification_status);

-- -----------------------------------------------------------------------------
-- 4. SOURCES
-- Reusable catalog of editor-provided external evidence URLs & quality ratings.
-- Supports multiple claims referencing the same authoritative source.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  added_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  source_url TEXT NOT NULL UNIQUE CHECK (source_url ~* '^https?://.+'),
  source_title TEXT NOT NULL CHECK (char_length(trim(source_title)) >= 2),
  publisher_name TEXT NOT NULL CHECK (char_length(trim(publisher_name)) >= 2),
  source_published_date DATE,
  quality_tier INTEGER NOT NULL CHECK (quality_tier BETWEEN 1 AND 4),
  source_category TEXT NOT NULL
    CHECK (source_category IN (
      'official_government_record',
      'court_or_regulatory_filing',
      'peer_reviewed_research',
      'primary_transcript_or_dataset',
      'established_news_wire',
      'institutional_report',
      'corporate_or_org_press_release',
      'expert_interview',
      'social_media_or_blog',
      'unverified_aggregator'
    )),
  is_primary_source BOOLEAN NOT NULL DEFAULT FALSE,
  is_independent BOOLEAN NOT NULL DEFAULT TRUE,
  has_conflict_of_interest BOOLEAN NOT NULL DEFAULT FALSE,
  rubric_score INTEGER NOT NULL CHECK (rubric_score BETWEEN 0 AND 100),
  quality_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sources_quality_tier ON public.sources(quality_tier);

-- -----------------------------------------------------------------------------
-- 5. CLAIM_EVIDENCE
-- Many-to-many link between claims and sources (multiple sources per claim AND
-- multiple claims per source), storing per-claim stance and relevant excerpt.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.claim_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES public.sources(id) ON DELETE RESTRICT,
  added_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  stance TEXT NOT NULL CHECK (stance IN ('supports', 'contradicts', 'context')),
  relevant_excerpt TEXT,
  editor_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (claim_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_claim_evidence_claim_id ON public.claim_evidence(claim_id);
CREATE INDEX IF NOT EXISTS idx_claim_evidence_source_id ON public.claim_evidence(source_id);

-- -----------------------------------------------------------------------------
-- 6. VERIFICATIONS
-- Immutable verification history ledger preserving every manual claim review.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  verified_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  previous_status TEXT NOT NULL
    CHECK (previous_status IN (
      'Pending',
      'Verified',
      'Unsupported',
      'Contradicted',
      'Needs Further Review',
      'Not Applicable'
    )),
  new_status TEXT NOT NULL
    CHECK (new_status IN (
      'Pending',
      'Verified',
      'Unsupported',
      'Contradicted',
      'Needs Further Review',
      'Not Applicable'
    )),
  verification_notes TEXT,
  evidence_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verifications_claim_id ON public.verifications(claim_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verifications_article_id ON public.verifications(article_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. ACTIVITY_LOGS
-- Append-only newsroom audit trail for submissions, claims, evidence, decisions.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  claim_id UUID REFERENCES public.claims(id) ON DELETE SET NULL,
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action_type TEXT NOT NULL
    CHECK (action_type IN (
      'article_submitted',
      'ai_claims_extracted',
      'claim_reclassified',
      'source_added',
      'source_removed',
      'claim_status_changed',
      'date_inconsistency_resolved',
      'article_approved',
      'article_rejected',
      'article_revision_requested',
      'pdf_report_exported'
    )),
  previous_value TEXT,
  new_value TEXT,
  notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_article_id ON public.activity_logs(article_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor_id ON public.activity_logs(actor_id);

-- -----------------------------------------------------------------------------
-- SUPPORTING STRUCTURED EXTRACTION & DATE INCONSISTENCY TABLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.extracted_dates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  claim_id UUID REFERENCES public.claims(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL,
  normalized_date DATE,
  precision_level TEXT NOT NULL
    CHECK (precision_level IN ('day', 'month', 'year', 'quarter', 'relative', 'ambiguous')),
  context_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_extracted_dates_article_id ON public.extracted_dates(article_id);

CREATE TABLE IF NOT EXISTS public.extracted_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  claim_id UUID REFERENCES public.claims(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL,
  numeric_value NUMERIC,
  unit TEXT,
  metric_context TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_extracted_numbers_article_id ON public.extracted_numbers(article_id);

CREATE TABLE IF NOT EXISTS public.date_inconsistencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  claim_id UUID REFERENCES public.claims(id) ON DELETE SET NULL,
  inconsistency_type TEXT NOT NULL
    CHECK (inconsistency_type IN (
      'impossible_calendar_date',
      'weekday_mismatch',
      'chronological_inversion',
      'future_event_past_tense',
      'unanchored_relative_date',
      'conflicting_dates_across_claims'
    )),
  severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
  description TEXT NOT NULL,
  detection_source TEXT NOT NULL CHECK (detection_source IN ('deterministic_rule', 'ai_triage')),
  resolution_status TEXT NOT NULL DEFAULT 'open'
    CHECK (resolution_status IN ('open', 'confirmed_error', 'dismissed_contextual')),
  resolution_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_date_inconsistencies_article_id ON public.date_inconsistencies(article_id);

-- -----------------------------------------------------------------------------
-- UPDATED_AT TRIGGER HELPER
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_articles_updated_at ON public.articles;
CREATE TRIGGER trg_articles_updated_at
BEFORE UPDATE ON public.articles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_claims_updated_at ON public.claims;
CREATE TRIGGER trg_claims_updated_at
BEFORE UPDATE ON public.claims FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sources_updated_at ON public.sources;
CREATE TRIGGER trg_sources_updated_at
BEFORE UPDATE ON public.sources FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_claim_evidence_updated_at ON public.claim_evidence;
CREATE TRIGGER trg_claim_evidence_updated_at
BEFORE UPDATE ON public.claim_evidence FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- EDITORIAL APPROVAL GATE TRIGGER
-- Blocks publication approval unless all claims are resolved, Verified claims
-- have >= 1 Tier 1-3 supporting source via claim_evidence, and zero confirmed
-- date errors remain. Ignores ai_triage_confidence completely.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_article_approval_gate()
RETURNS TRIGGER AS $$
DECLARE
  total_claims INTEGER;
  blocking_claims INTEGER;
  unverified_sources INTEGER;
  confirmed_date_errors INTEGER;
  actor_role TEXT;
BEGIN
  IF NEW.article_status = 'approved' AND OLD.article_status IS DISTINCT FROM 'approved' THEN
    SELECT role INTO actor_role FROM public.profiles WHERE id = NEW.decided_by;
    IF actor_role NOT IN ('editor', 'senior_editor', 'administrator') THEN
      RAISE EXCEPTION 'Only authenticated editors, senior editors, or administrators may approve articles.';
    END IF;

    SELECT COUNT(*) INTO total_claims FROM public.claims WHERE article_id = NEW.id;
    IF total_claims = 0 THEN
      RAISE EXCEPTION 'Cannot approve article with zero extracted claims.';
    END IF;

    SELECT COUNT(*) INTO blocking_claims
    FROM public.claims
    WHERE article_id = NEW.id
      AND verification_status IN ('Pending', 'Unsupported', 'Contradicted', 'Needs Further Review');
    IF blocking_claims > 0 THEN
      RAISE EXCEPTION 'Cannot approve article while % claims remain Pending, Unsupported, Contradicted, or Needs Further Review.', blocking_claims;
    END IF;

    SELECT COUNT(*) INTO unverified_sources
    FROM public.claims c
    WHERE c.article_id = NEW.id
      AND c.verification_status = 'Verified'
      AND NOT EXISTS (
        SELECT 1
        FROM public.claim_evidence ce
        JOIN public.sources s ON s.id = ce.source_id
        WHERE ce.claim_id = c.id
          AND ce.stance = 'supports'
          AND s.quality_tier IN (1, 2, 3)
      );
    IF unverified_sources > 0 THEN
      RAISE EXCEPTION 'Every Verified claim requires at least one supporting Tier 1-3 source in claim_evidence.';
    END IF;

    SELECT COUNT(*) INTO confirmed_date_errors
    FROM public.date_inconsistencies
    WHERE article_id = NEW.id AND resolution_status = 'confirmed_error';
    IF confirmed_date_errors > 0 THEN
      RAISE EXCEPTION 'Cannot approve article with % unresolved confirmed date errors.', confirmed_date_errors;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_article_approval_gate ON public.articles;
CREATE TRIGGER trg_enforce_article_approval_gate
BEFORE UPDATE ON public.articles
FOR EACH ROW EXECUTE FUNCTION public.enforce_article_approval_gate();
