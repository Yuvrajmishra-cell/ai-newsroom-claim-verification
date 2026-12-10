/**
 * Client-side 5-criterion source quality assessment helper.
 * Mirrors server/src/utils/sourceRubric.js.
 * Never automatically labels a source trustworthy without adequate information.
 */
export const RUBRIC_CRITERIA = [
  {
    key: 'reliability',
    label: '1. Reliability',
    hint: 'Track record for factual accuracy and transparent corrections',
  },
  {
    key: 'authority',
    label: '2. Authority',
    hint: 'Primary institutional, statutory, or subject-matter standing',
  },
  {
    key: 'relevance',
    label: '3. Relevance',
    hint: 'Directly addresses the exact claim, geography, and metrics',
  },
  {
    key: 'publication_date',
    label: '4. Publication Date',
    hint: 'Timely and matches the event timeframe in the article',
  },
  {
    key: 'supporting_evidence',
    label: '5. Supporting Evidence',
    hint: 'Cites primary documents, datasets, or verifiable transcripts',
  },
];

export const evaluateSourceAssessment = ({
  source_title,
  publisher_name,
  source_published_date,
  relevant_excerpt,
  quality_notes,
  quality_tier,
  rubric_breakdown,
  rubric_score,
}) => {
  const missing = [];
  if (!publisher_name || publisher_name.trim().length < 2) missing.push('Publisher');
  if (!source_title || source_title.trim().length < 2) missing.push('Source Title');
  if (!source_published_date) missing.push('Publication Date');
  if (!relevant_excerpt || relevant_excerpt.trim().length < 10) {
    missing.push('Supporting Excerpt');
  }
  if (!quality_notes || quality_notes.trim().length < 5) missing.push('Editor Notes');

  const computedScore = rubric_breakdown
    ? RUBRIC_CRITERIA.reduce((sum, c) => sum + Number(rubric_breakdown[c.key] || 0), 0)
    : Number(rubric_score || 0);

  if (missing.length > 0) {
    return {
      adequate: false,
      missing,
      computedScore,
      label: 'Insufficient Information — Cannot Label Trustworthy',
      tone: 'amber',
    };
  }

  if (Number(quality_tier) === 4 || computedScore < 35) {
    return {
      adequate: true,
      missing: [],
      computedScore,
      label: 'Low Reliability / Disqualified from Verifying',
      tone: 'rose',
    };
  }

  if (Number(quality_tier) === 3 || computedScore < 60) {
    return {
      adequate: true,
      missing: [],
      computedScore,
      label: 'Contextual / Interested — Corroboration Required',
      tone: 'amber',
    };
  }

  return {
    adequate: true,
    missing: [],
    computedScore,
    label:
      Number(quality_tier) === 1
        ? 'Editor-Assessed Primary Record (Tier 1)'
        : 'Editor-Assessed Independent Secondary (Tier 2)',
    tone: 'emerald',
  };
};
