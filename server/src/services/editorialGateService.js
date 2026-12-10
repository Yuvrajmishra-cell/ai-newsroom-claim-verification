import { AppError } from '../utils/appError.js';

/**
 * Enforces manual claim verification rules per docs/API_SPECIFICATIONS.md and docs/SOURCE_QUALITY_RUBRIC.md.
 */
export const validateManualClaimVerification = ({ claim, verificationStatus, verificationNotes }) => {
  const notes = (verificationNotes || '').trim();
  const sources = claim.sources || claim.claim_sources || [];

  if (verificationStatus === 'Verified') {
    const hasValidSupport = sources.some(
      (s) => s.stance === 'supports' && Number(s.quality_tier) >= 1 && Number(s.quality_tier) <= 3
    );
    if (!hasValidSupport) {
      throw new AppError({
        statusCode: 400,
        code: 'VERIFICATION_SOURCE_REQUIRED',
        message:
          'Marking a claim Verified requires at least one attached editor-provided supporting source with Quality Tier 1–3.',
      });
    }
    if (notes.length < 5) {
      throw new AppError({
        statusCode: 400,
        code: 'VERIFICATION_NOTES_REQUIRED',
        message: 'Verification rationale notes (at least 5 characters) are required.',
      });
    }
  }

  if (verificationStatus === 'Contradicted') {
    const hasContradictingSource = sources.some((s) => s.stance === 'contradicts');
    if (!hasContradictingSource && notes.length < 10) {
      throw new AppError({
        statusCode: 400,
        code: 'CONTRADICTION_EVIDENCE_REQUIRED',
        message:
          'Marking a claim Contradicted requires a contradicting source URL or detailed explanation (>= 10 chars).',
      });
    }
  }

  if (
    (verificationStatus === 'Unsupported' || verificationStatus === 'Needs Further Review') &&
    notes.length < 5
  ) {
    throw new AppError({
      statusCode: 400,
      code: 'VERIFICATION_NOTES_REQUIRED',
      message: `Setting status to ${verificationStatus} requires editor notes (>= 5 characters).`,
    });
  }

  if (verificationStatus === 'Not Applicable' && claim.claim_type !== 'opinion') {
    throw new AppError({
      statusCode: 400,
      code: 'INVALID_STATUS_FOR_CLAIM_TYPE',
      message: 'Status "Not Applicable" is permitted only for claims classified as Opinion.',
    });
  }
};

/**
 * Enforces the Human Publication Approval Gate.
 * Explicitly NEVER evaluates ai_triage_confidence (Editorial Rule #7).
 */
export const evaluateArticleApprovalGate = ({ claims, dateInconsistencies }) => {
  const totalClaims = claims.length;
  const pendingCount = claims.filter((c) => c.verification_status === 'Pending').length;
  const unsupportedCount = claims.filter((c) => c.verification_status === 'Unsupported').length;
  const contradictedCount = claims.filter((c) => c.verification_status === 'Contradicted').length;
  const needsReviewCount = claims.filter(
    (c) => c.verification_status === 'Needs Further Review'
  ).length;

  const verifiedMissingSource = claims.filter((c) => {
    if (c.verification_status !== 'Verified') return false;
    const sources = c.sources || c.claim_sources || [];
    return !sources.some((s) => s.stance === 'supports' && Number(s.quality_tier) <= 3);
  }).length;

  const confirmedDateErrors = (dateInconsistencies || []).filter(
    (d) => d.resolution_status === 'confirmed_error'
  ).length;

  const blockingReasons = [];
  if (totalClaims === 0) blockingReasons.push('Article has zero extracted claims.');
  if (pendingCount > 0) blockingReasons.push(`${pendingCount} claim(s) remain Pending.`);
  if (unsupportedCount > 0) blockingReasons.push(`${unsupportedCount} claim(s) are Unsupported.`);
  if (contradictedCount > 0) blockingReasons.push(`${contradictedCount} claim(s) are Contradicted.`);
  if (needsReviewCount > 0) {
    blockingReasons.push(`${needsReviewCount} claim(s) require Further Review.`);
  }
  if (verifiedMissingSource > 0) {
    blockingReasons.push(
      `${verifiedMissingSource} Verified claim(s) lack a supporting Tier 1–3 source.`
    );
  }
  if (confirmedDateErrors > 0) {
    blockingReasons.push(`${confirmedDateErrors} confirmed date error(s) remain unresolved.`);
  }

  if (blockingReasons.length > 0) {
    throw new AppError({
      statusCode: 409,
      code: 'APPROVAL_GATE_BLOCKED',
      message: `Cannot approve article: ${blockingReasons.join(' ')}`,
      details: {
        total_claims: totalClaims,
        pending_count: pendingCount,
        unsupported_count: unsupportedCount,
        contradicted_count: contradictedCount,
        needs_review_count: needsReviewCount,
        verified_missing_source_count: verifiedMissingSource,
        confirmed_date_errors: confirmedDateErrors,
      },
    });
  }
};
