import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVerificationPdfDocument,
  formatPdfUrl,
} from '../src/utils/pdfReportGenerator.js';

test('formatPdfUrl wraps long URLs without clipping', () => {
  const longUrl =
    'https://very-long-government-portal.example.gov.in/departments/infrastructure/reports/2026/december/metro-phase-3-verification-appendix?section=ridership&year=2026';
  const wrapped = formatPdfUrl(longUrl, 36);
  const lines = wrapped.split('\n');
  assert.ok(lines.length >= 3);
  assert.equal(lines.join(''), longUrl);
  for (const line of lines) {
    assert.ok(line.length <= 37);
  }
});

test('PDF preserves a short source path and includes extracted numbers and evidence excerpts', () => {
  const sourceUrl = 'https://www.kmcgov.in/svg';
  assert.equal(formatPdfUrl(sourceUrl), sourceUrl);

  const doc = buildVerificationPdfDocument({
    report_metadata: { epistemic_disclaimer: 'AI output is preliminary and is not evidence.' },
    article: {
      id: 'kmc-url-regression',
      title: 'City Council Announces New Public Library',
      byline_author: 'Reporter',
      article_status: 'in_review',
    },
    summary_metrics: {
      total_claims: 1,
      by_status: { Pending: 1 },
      total_sources_attached: 1,
      claims_missing_evidence: 0,
    },
    claims: [{
      sequence_number: 1,
      claim_text: 'The proposed library will contain 25,000 books.',
      claim_type: 'verifiable_fact',
      verification_status: 'Pending',
      dates: [{ raw_text: '15 November 2026' }],
      numbers: [{ raw_text: '25,000 books' }],
      sources: [{
        source_url: sourceUrl,
        source_title: 'Council Notice',
        publisher_name: 'Kalyan City Council',
        stance: 'supports',
        quality_tier: 1,
        rubric_score: 95,
        relevant_excerpt: 'The proposed library will have 25,000 books.',
      }],
    }],
    date_inconsistencies: [],
    editorial_decision: { status: 'in_review' },
  });

  const pdfContent = doc.output();
  assert.ok(pdfContent.includes(sourceUrl));
  assert.ok(pdfContent.includes('25,000 books'));
  assert.ok(pdfContent.includes('Evidence excerpt:'));
  // jsPDF emits wrapped table text as separate text commands in its content stream.
  assert.ok(pdfContent.includes('The proposed library will have 25,000'));
  assert.ok(pdfContent.includes('books.'));
});

test('buildVerificationPdfDocument generates multi-page PDF for long multi-claim, multi-source dossiers', () => {
  const manyClaims = Array.from({ length: 16 }, (_, idx) => ({
    id: `clm-${idx + 1}`,
    sequence_number: idx + 1,
    claim_text: `Extracted claim #${idx + 1}: Regional infrastructure spending reached ₹${(idx + 1) * 150} crore in FY2026 across multiple urban transit corridors.`,
    claim_type: idx % 3 === 0 ? 'quotation' : idx % 3 === 1 ? 'verifiable_fact' : 'opinion',
    exact_quote:
      idx % 3 === 0
        ? `Spending reached ₹${(idx + 1) * 150} crore across corridors,`
        : null,
    quote_speaker: idx % 3 === 0 ? 'Transit Commissioner' : null,
    quote_integrity_ok: true,
    verification_status:
      idx % 4 === 0 ? 'Verified' : idx % 4 === 1 ? 'Unsupported' : 'Not Applicable',
    verification_notes: `Editor reviewed primary records and documented rationale for claim #${idx + 1}.`,
    verified_by_name: 'Rohan Kulkarni',
    verified_at: '2026-12-05T11:20:00Z',
    dates: [{ raw_text: 'FY2026' }],
    sources:
      idx % 4 === 0
        ? [
            {
              source_url:
                'https://finance.example.gov.in/reports/very-long-budget-document-2026-q4-appendix?tab=summary',
              source_title: 'Official Budget Appendix',
              publisher_name: 'Finance Department',
              source_published_date: '2026-12-01',
              stance: 'supports',
              quality_tier: 1,
              rubric_score: 94,
              rubric_assessment: { assessment_label: 'Editor-Assessed Primary Record (Tier 1)' },
            },
            {
              source_url: 'https://audit.example.gov.in/2026/transit',
              source_title: 'Independent Audit Review',
              publisher_name: 'State Audit Office',
              source_published_date: '2026-12-02',
              stance: 'supports',
              quality_tier: 1,
              rubric_score: 91,
            },
          ]
        : [],
  }));

  const dossier = {
    report_metadata: {
      generated_at: '2026-12-05T12:00:00Z',
      epistemic_disclaimer:
        'PRELIMINARY AI NOTICE: AI analysis is preliminary and is NOT evidence. Editor verification is required.',
    },
    article: {
      id: 'art-multipage-test',
      title: 'Long Multi-Page Verification Report Test',
      byline_author: 'Ananya Verma',
      submitted_at: '2026-12-05T09:00:00Z',
      analyzed_at: '2026-12-05T09:15:00Z',
      ai_model_used: 'gemini-3.5-flash-lite',
      target_publish_date: '2026-12-06',
      article_status: 'revision_requested',
    },
    summary_metrics: {
      total_claims: manyClaims.length,
      by_status: {
        Verified: 4,
        Unsupported: 4,
        Contradicted: 0,
        'Needs Further Review': 0,
        'Not Applicable': 8,
        Pending: 0,
      },
      total_sources_attached: 8,
      claims_missing_evidence: 4,
    },
    date_inconsistencies: [
      {
        inconsistency_type: 'weekday_mismatch',
        severity: 'high',
        description: 'Sample weekday discrepancy for PDF rendering test.',
        resolution_status: 'confirmed_error',
        resolution_notes: 'Confirmed mismatch in copy.',
      },
    ],
    claims: manyClaims,
    editorial_decision: {
      status: 'revision_requested',
      decided_by_name: 'Rohan Kulkarni',
      decided_by_role: 'editor',
      decided_at: '2026-12-05T12:00:00Z',
      decision_notes: 'Returned to desk to address unsupported claims.',
    },
  };

  const doc = buildVerificationPdfDocument(dossier);
  const pageCount = doc.getNumberOfPages();
  assert.ok(pageCount >= 2, `Expected multi-page PDF, got ${pageCount} page(s)`);

  const buffer = Buffer.from(doc.output('arraybuffer'));
  const header = buffer.subarray(0, 5).toString('utf8');
  assert.equal(header, '%PDF-');
  assert.ok(buffer.byteLength > 5000);
});
