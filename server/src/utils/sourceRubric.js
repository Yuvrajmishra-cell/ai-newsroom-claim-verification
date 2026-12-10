/**
 * Evaluates a source across the 5 editorial rubric criteria:
 * 1. Reliability
 * 2. Authority
 * 3. Relevance
 * 4. Publication Date
 * 5. Supporting Evidence
 *
 * CRITICAL RULE: Never automatically label a source "Trustworthy" without
 * adequate supporting metadata and explicit human assessment.
 */
export const assessSourceQuality = ({
  source_title,
  publisher_name,
  source_published_date,
  relevant_excerpt,
  quality_notes,
  quality_tier,
  rubric_score,
  rubric_breakdown = null,
}) => {
  const missingInfo = [];
  if (!publisher_name || publisher_name.trim().length < 2) missingInfo.push('publisher');
  if (!source_title || source_title.trim().length < 2) missingInfo.push('source_title');
  if (!source_published_date) missingInfo.push('publication_date');
  if (!relevant_excerpt || relevant_excerpt.trim().length < 10) {
    missingInfo.push('supporting_excerpt');
  }
  if (!quality_notes || quality_notes.trim().length < 5) {
    missingInfo.push('editor_notes');
  }

  let computedScore = Number(rubric_score ?? 0);
  if (rubric_breakdown && typeof rubric_breakdown === 'object') {
    const dims = ['reliability', 'authority', 'relevance', 'publication_date', 'supporting_evidence'];
    const total = dims.reduce((sum, key) => sum + Number(rubric_breakdown[key] || 0), 0);
    computedScore = Math.max(0, Math.min(100, total));
  }

  // Adequate information check: cannot label high trust if required metadata is missing
  if (missingInfo.length > 0) {
    return {
      assessment_label: 'Insufficient Information — Human Review Required',
      trust_status: 'insufficient_info',
      adequate_information: false,
      missing_fields: missingInfo,
      computed_score: computedScore,
    };
  }

  if (Number(quality_tier) === 4 || computedScore < 35) {
    return {
      assessment_label: 'Low Reliability / Disqualified from Verifying',
      trust_status: 'unreliable',
      adequate_information: true,
      missing_fields: [],
      computed_score: computedScore,
    };
  }

  if (Number(quality_tier) === 3 || computedScore < 60) {
    return {
      assessment_label: 'Contextual / Interested — Corroboration Needed',
      trust_status: 'contextual',
      adequate_information: true,
      missing_fields: [],
      computed_score: computedScore,
    };
  }

  return {
    assessment_label:
      Number(quality_tier) === 1
        ? 'Editor-Assessed Primary Record (Tier 1)'
        : 'Editor-Assessed Independent Secondary (Tier 2)',
    trust_status: 'documented_support',
    adequate_information: true,
    missing_fields: [],
    computed_score: computedScore,
  };
};
