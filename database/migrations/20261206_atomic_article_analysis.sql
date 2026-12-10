-- Persist a complete Gemini analysis in one PostgreSQL transaction.
-- Apply this once to an existing Supabase project before using article analysis.
CREATE OR REPLACE FUNCTION public.replace_article_analysis(
  p_article_id UUID,
  p_claims JSONB,
  p_date_inconsistencies JSONB,
  p_ai_model_used TEXT,
  p_replace_existing BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_claim JSONB;
  v_date JSONB;
  v_number JSONB;
  v_flag JSONB;
  v_claim_row public.claims%ROWTYPE;
  v_claims JSONB := '[]'::JSONB;
  v_flags JSONB := '[]'::JSONB;
BEGIN
  PERFORM 1 FROM public.articles WHERE id = p_article_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Article not found';
  END IF;

  IF jsonb_typeof(p_claims) <> 'array' OR jsonb_array_length(p_claims) = 0 THEN
    RAISE EXCEPTION 'At least one validated claim is required';
  END IF;
  IF jsonb_typeof(p_date_inconsistencies) <> 'array' THEN
    RAISE EXCEPTION 'Date inconsistencies must be an array';
  END IF;

  IF NOT COALESCE(p_replace_existing, FALSE)
     AND EXISTS (SELECT 1 FROM public.claims WHERE article_id = p_article_id) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'CLAIMS_ALREADY_EXTRACTED';
  END IF;

  DELETE FROM public.claims WHERE article_id = p_article_id;
  DELETE FROM public.date_inconsistencies WHERE article_id = p_article_id;

  FOR v_claim IN SELECT value FROM jsonb_array_elements(p_claims)
  LOOP
    INSERT INTO public.claims (
      article_id, sequence_number, claim_text, claim_type, exact_quote,
      quote_speaker, quote_integrity_ok, char_start, char_end,
      ai_triage_confidence, ai_extraction_rationale, entities, needs_source,
      potential_issues, verification_status
    ) VALUES (
      p_article_id,
      (v_claim->>'sequence_number')::INTEGER,
      v_claim->>'claim_text',
      v_claim->>'claim_type',
      v_claim->>'exact_quote',
      v_claim->>'quote_speaker',
      COALESCE((v_claim->>'quote_integrity_ok')::BOOLEAN, TRUE),
      NULLIF(v_claim->>'char_start', '')::INTEGER,
      NULLIF(v_claim->>'char_end', '')::INTEGER,
      NULLIF(v_claim->>'ai_triage_confidence', '')::NUMERIC,
      v_claim->>'ai_extraction_rationale',
      COALESCE(v_claim->'entities', '[]'::JSONB),
      COALESCE((v_claim->>'needs_source')::BOOLEAN, TRUE),
      COALESCE(v_claim->'potential_issues', '[]'::JSONB),
      'Pending'
    ) RETURNING * INTO v_claim_row;

    v_claims := v_claims || jsonb_build_array(to_jsonb(v_claim_row));

    FOR v_date IN SELECT value FROM jsonb_array_elements(COALESCE(v_claim->'dates', '[]'::JSONB))
    LOOP
      INSERT INTO public.extracted_dates (
        article_id, claim_id, raw_text, normalized_date, precision_level, context_label
      ) VALUES (
        p_article_id,
        v_claim_row.id,
        v_date->>'raw_text',
        NULLIF(v_date->>'normalized_date', '')::DATE,
        COALESCE(v_date->>'precision_level', 'ambiguous'),
        COALESCE(v_date->>'context_label', 'Extracted date mention')
      );
    END LOOP;

    FOR v_number IN SELECT value FROM jsonb_array_elements(COALESCE(v_claim->'numbers', '[]'::JSONB))
    LOOP
      INSERT INTO public.extracted_numbers (
        article_id, claim_id, raw_text, numeric_value, unit, metric_context
      ) VALUES (
        p_article_id,
        v_claim_row.id,
        v_number->>'raw_text',
        NULLIF(v_number->>'numeric_value', '')::NUMERIC,
        v_number->>'unit',
        COALESCE(v_number->>'metric_context', 'Extracted quantitative figure')
      );
    END LOOP;
  END LOOP;

  FOR v_flag IN SELECT value FROM jsonb_array_elements(p_date_inconsistencies)
  LOOP
    INSERT INTO public.date_inconsistencies AS inserted_flag (
      article_id, inconsistency_type, severity, description,
      detection_source, resolution_status
    ) VALUES (
      p_article_id,
      v_flag->>'inconsistency_type',
      COALESCE(v_flag->>'severity', 'medium'),
      v_flag->>'description',
      COALESCE(v_flag->>'detection_source', 'ai_triage'),
      COALESCE(v_flag->>'resolution_status', 'open')
    ) RETURNING to_jsonb(inserted_flag) INTO v_claim;
    v_flags := v_flags || jsonb_build_array(v_claim);
  END LOOP;

  UPDATE public.articles
  SET article_status = 'in_review',
      ai_model_used = p_ai_model_used,
      ai_extracted_at = NOW()
  WHERE id = p_article_id;

  RETURN jsonb_build_object('claims', v_claims, 'date_inconsistencies', v_flags);
END;
$$;

REVOKE ALL ON FUNCTION public.replace_article_analysis(UUID, JSONB, JSONB, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_article_analysis(UUID, JSONB, JSONB, TEXT, BOOLEAN) TO service_role;
