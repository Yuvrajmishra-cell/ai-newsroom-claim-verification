export const formatDateTime = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

export const formatDateOnly = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const countWords = (text = '') => {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
};

/**
 * Evaluates whether an article satisfies the human editorial approval gate.
 * Strictly ignores ai_triage_confidence per Editorial Rule #7.
 */
export const evaluateApprovalReadiness = (article) => {
  if (!article) {
    return { canApprove: false, blockers: ['No article selected'] };
  }

  const claims = article.claims || [];
  const blockers = [];

  if (claims.length === 0) {
    blockers.push('No extracted claims present.');
  }

  const pendingCount = claims.filter((c) => c.verification_status === 'Pending').length;
  const unsupportedCount = claims.filter((c) => c.verification_status === 'Unsupported').length;
  const contradictedCount = claims.filter((c) => c.verification_status === 'Contradicted').length;
  const furtherReviewCount = claims.filter(
    (c) => c.verification_status === 'Needs Further Review'
  ).length;

  if (pendingCount > 0) blockers.push(`${pendingCount} claim(s) still Pending.`);
  if (unsupportedCount > 0) blockers.push(`${unsupportedCount} claim(s) marked Unsupported.`);
  if (contradictedCount > 0) blockers.push(`${contradictedCount} claim(s) marked Contradicted.`);
  if (furtherReviewCount > 0) {
    blockers.push(`${furtherReviewCount} claim(s) require Further Review.`);
  }

  const verifiedMissingSource = claims.filter(
    (c) =>
      c.verification_status === 'Verified' &&
      !(c.sources || []).some((s) => s.stance === 'supports' && s.quality_tier <= 3)
  ).length;
  if (verifiedMissingSource > 0) {
    blockers.push(`${verifiedMissingSource} Verified claim(s) lack a supporting Tier 1–3 source.`);
  }

  const confirmedDateErrors = (article.date_inconsistencies || []).filter(
    (d) => d.resolution_status === 'confirmed_error'
  ).length;
  if (confirmedDateErrors > 0) {
    blockers.push(`${confirmedDateErrors} confirmed date inconsistency error(s) require copy fix.`);
  }

  return {
    canApprove: blockers.length === 0,
    blockers,
    stats: {
      total: claims.length,
      verified: claims.filter((c) => c.verification_status === 'Verified').length,
      pending: pendingCount,
      unsupported: unsupportedCount,
      contradicted: contradictedCount,
      needsFurtherReview: furtherReviewCount,
      notApplicable: claims.filter((c) => c.verification_status === 'Not Applicable').length,
    },
  };
};

export const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};
