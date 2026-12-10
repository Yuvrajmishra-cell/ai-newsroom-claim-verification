# Database Schema Document
## AI Newsroom – Intelligent News Content Verification Platform

**Database Engine:** Supabase PostgreSQL 15+ (Free Tier / Local Supabase CLI)  
**Authentication Integration:** Supabase Auth (`auth.users`)  
**Security Model:** Row-Level Security (RLS) + Database `CHECK` Constraints + Immutable Audit Trail

---

## 1. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    PROFILES ||--o{ ARTICLES : submits
    PROFILES ||--o{ ARTICLES : decides
    PROFILES ||--o{ CLAIMS : verifies
    PROFILES ||--o{ CLAIM_SOURCES : attaches
    PROFILES ||--o{ EDITORIAL_AUDIT_LOGS : performs

    ARTICLES ||--o{ CLAIMS : contains
    ARTICLES ||--o{ DATE_INCONSISTENCIES : flags
    ARTICLES ||--o{ EDITORIAL_AUDIT_LOGS : tracks

    CLAIMS ||--o{ CLAIM_SOURCES : supported_by
    CLAIMS ||--o{ EXTRACTED_DATES : mentions_date
    CLAIMS ||--o{ EXTRACTED_NUMBERS : mentions_number
    CLAIMS ||--o{ DATE_INCONSISTENCIES : involves
    CLAIMS ||--o{ EDITORIAL_AUDIT_LOGS : logs

    PROFILES {
        uuid id PK
        text full_name
        text email
        text role
        timestamptz created_at
    }

    ARTICLES {
        uuid id PK
        uuid submitted_by FK
        text title
        text byline_author
        text section_beat
        text submission_method
        text original_filename
        text raw_text
        integer word_count
        date target_publish_date
        text article_status
        text ai_model_used
        timestamptz ai_extracted_at
        uuid decided_by FK
        text decision_notes
        timestamptz decided_at
        timestamptz created_at
        timestamptz updated_at
    }

    CLAIMS {
        uuid id PK
        uuid article_id FK
        integer sequence_number
        text claim_text
        text claim_type
        text exact_quote
        text quote_speaker
        boolean quote_integrity_ok
        integer char_start
        integer char_end
        numeric ai_triage_confidence
        text verification_status
        text verification_notes
        uuid verified_by FK
        timestamptz verified_at
        boolean is_unsupported_flagged
        timestamptz created_at
        timestamptz updated_at
    }

    CLAIM_SOURCES {
        uuid id PK
        uuid claim_id FK
        uuid added_by FK
        text source_url
        text source_title
        text publisher_name
        date source_published_date
        text stance
        text relevant_excerpt
        integer quality_tier
        text source_category
        boolean is_primary_source
        boolean is_independent
        boolean has_conflict_of_interest
        integer rubric_score
        text quality_notes
        timestamptz created_at
    }

    EXTRACTED_DATES {
        uuid id PK
        uuid article_id FK
        uuid claim_id FK
        text raw_text
        date normalized_date
        text precision_level
        text context_label
        timestamptz created_at
    }

    EXTRACTED_NUMBERS {
        uuid id PK
        uuid article_id FK
        uuid claim_id FK
        text raw_text
        numeric numeric_value
        text unit
        text metric_context
        timestamptz created_at
    }

    DATE_INCONSISTENCIES {
        uuid id PK
        uuid article_id FK
        uuid claim_id FK
        text inconsistency_type
        text severity
        text description
        text detection_source
        text resolution_status
        text resolution_notes
        uuid resolved_by FK
        timestamptz resolved_at
        timestamptz created_at
    }

    EDITORIAL_AUDIT_LOGS {
        uuid id PK
        uuid article_id FK
        uuid claim_id FK
        uuid actor_id FK
        text action_type
        text previous_value
        text new_value
        text notes
        jsonb metadata
        timestamptz created_at
    }
```

---

## 2. SQL Schema Definition (Supabase PostgreSQL)

### 2.1 `profiles`
Mirrors `auth.users` with newsroom role assignments. Created automatically via Supabase trigger on user signup (default role: `editor` in single-user/dev setups or `reporter` in multi-user mode).

```sql
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'editor'
    CHECK (role IN ('reporter', 'editor', 'senior_editor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2.2 `articles`
Stores submitted draft prose, submission provenance (`paste` vs `txt_upload`), AI extraction metadata, and final human editorial decision.

```sql
CREATE TABLE public.articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 5 AND 240),
  byline_author TEXT,
  section_beat TEXT DEFAULT 'General',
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

  -- Editorial rule: approved or rejected articles must have human decision metadata
  CONSTRAINT chk_human_decision_required CHECK (
    (article_status NOT IN ('approved', 'rejected', 'revision_requested'))
    OR (decided_by IS NOT NULL AND decided_at IS NOT NULL AND char_length(trim(decision_notes)) >= 5)
  )
);

CREATE INDEX idx_articles_status ON public.articles(article_status);
CREATE INDEX idx_articles_submitted_by ON public.articles(submitted_by);
CREATE INDEX idx_articles_created_at ON public.articles(created_at DESC);
```

### 2.3 `claims`
Stores extracted atomic statements, classification, verbatim quotation text, and human verification state.

```sql
CREATE TABLE public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL CHECK (sequence_number > 0),
  claim_text TEXT NOT NULL CHECK (char_length(claim_text) >= 3),
  claim_type TEXT NOT NULL
    CHECK (claim_type IN ('verifiable_fact', 'opinion', 'quotation')),
  exact_quote TEXT,
  quote_speaker TEXT,
  quote_integrity_ok BOOLEAN DEFAULT TRUE,
  char_start INTEGER CHECK (char_start >= 0),
  char_end INTEGER CHECK (char_end >= char_start),
  -- Triage hint only; NEVER evaluated by publication approval gates
  ai_triage_confidence NUMERIC(3,2) CHECK (ai_triage_confidence BETWEEN 0.00 AND 1.00),
  ai_extraction_rationale TEXT,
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

  -- Quotations must preserve exact_quote text
  CONSTRAINT chk_quotation_has_exact_quote CHECK (
    claim_type <> 'quotation' OR (exact_quote IS NOT NULL AND char_length(exact_quote) > 0)
  ),

  -- Non-Pending status requires human verifier attribution
  CONSTRAINT chk_human_verifier_required CHECK (
    verification_status = 'Pending'
    OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
  )
);

CREATE INDEX idx_claims_article_id ON public.claims(article_id);
CREATE INDEX idx_claims_status ON public.claims(verification_status);
```

### 2.4 `claim_sources`
Stores 1-to-many editor-provided source URLs and source-quality rubric assessments per claim.

```sql
CREATE TABLE public.claim_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  added_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  source_url TEXT NOT NULL CHECK (source_url ~* '^https?://.+'),
  source_title TEXT NOT NULL CHECK (char_length(source_title) >= 2),
  publisher_name TEXT NOT NULL CHECK (char_length(publisher_name) >= 2),
  source_published_date DATE,
  stance TEXT NOT NULL
    CHECK (stance IN ('supports', 'contradicts', 'context')),
  relevant_excerpt TEXT,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_claim_sources_claim_id ON public.claim_sources(claim_id);
```

### 2.5 `extracted_dates`
Stores normalized and raw temporal expressions extracted from claims/articles.

```sql
CREATE TABLE public.extracted_dates (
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

CREATE INDEX idx_extracted_dates_article_id ON public.extracted_dates(article_id);
```

### 2.6 `extracted_numbers`
Stores quantitative claims (currencies, percentages, counts, measurements).

```sql
CREATE TABLE public.extracted_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  claim_id UUID REFERENCES public.claims(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL,
  numeric_value NUMERIC,
  unit TEXT,
  metric_context TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_extracted_numbers_article_id ON public.extracted_numbers(article_id);
```

### 2.7 `date_inconsistencies`
Stores deterministic and AI-flagged chronological anomalies and their human resolution state.

```sql
CREATE TABLE public.date_inconsistencies (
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

CREATE INDEX idx_date_inconsistencies_article_id ON public.date_inconsistencies(article_id);
```

### 2.8 `editorial_audit_logs`
Append-only audit history for compliance and PDF dossier generation.

```sql
CREATE TABLE public.editorial_audit_logs (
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
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_article_id ON public.editorial_audit_logs(article_id, created_at DESC);
```

---

## 3. Database-Level Guardrails & Triggers

### 3.1 Publication Gate Validation Function
Even if an API caller attempts a direct SQL update, a PostgreSQL `BEFORE UPDATE` trigger on `articles` prevents `article_status = 'approved'` unless all editorial invariants hold:

```sql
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
    IF actor_role NOT IN ('editor', 'senior_editor') THEN
      RAISE EXCEPTION 'Only authenticated editors or senior editors may approve articles.';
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
        SELECT 1 FROM public.claim_sources cs
        WHERE cs.claim_id = c.id AND cs.stance = 'supports' AND cs.quality_tier IN (1, 2, 3)
      );
    IF unverified_sources > 0 THEN
      RAISE EXCEPTION 'Every Verified claim requires at least one supporting Tier 1-3 editor-provided source.';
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

CREATE TRIGGER trg_enforce_article_approval_gate
BEFORE UPDATE ON public.articles
FOR EACH ROW EXECUTE FUNCTION public.enforce_article_approval_gate();
```

---

## 4. Row-Level Security (RLS) Policy Summary

- **RLS Enabled** on all 8 tables.
- **`profiles`**: Authenticated users can read all newsroom profiles (for displaying editor attribution); users can update only their own `full_name` (not `role`).
- **`articles`**: Authenticated users can read all newsroom articles in shared queue; `reporter`, `editor`, `senior_editor` can insert drafts; only `editor` / `senior_editor` can update `article_status` to `approved` or `rejected`.
- **`claims`, `claim_sources`, `extracted_dates`, `extracted_numbers`, `date_inconsistencies`**: Readable by authenticated newsroom users; claim verification updates and source attachments restricted to `editor` and `senior_editor` roles.
- **`editorial_audit_logs`**: `SELECT` and `INSERT` only for authenticated users/service backend; `UPDATE` and `DELETE` policies are explicitly omitted so logs remain append-only.
