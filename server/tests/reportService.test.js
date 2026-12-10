import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';

const EDITOR_USER = {
  id: 'ed-report-1',
  full_name: 'Rohan Kulkarni',
  email: 'rohan@newsroom.local',
  role: 'editor',
};

test('GET /api/articles/:id/report returns all 14 required fields, multi-source assessments, and missing-evidence flags', async () => {
  const articleId = crypto.randomUUID();
  const claim1Id = crypto.randomUUID();
  const claim2Id = crypto.randomUUID();
  const claim3Id = crypto.randomUUID();
  const auditLogs = [];

  const repository = {
    async getProfilesByIds(ids) {
      if (ids.includes(EDITOR_USER.id)) return [EDITOR_USER];
      return [];
    },
    async getArticleById(id) {
      if (id !== articleId) return null;
      return {
        id: articleId,
        submitted_by: EDITOR_USER.id,
        title: 'Multi-Source Verification Dossier Test',
        byline_author: 'Ananya Verma',
        section_beat: 'Economy',
        submission_method: 'paste',
        original_filename: null,
        target_publish_date: '2026-12-06',
        word_count: 140,
        raw_text: 'Sample prose for report testing.',
        article_status: 'revision_requested',
        ai_model_used: 'gemini-3.5-flash-lite',
        ai_extracted_at: '2026-12-05T10:00:00Z',
        created_at: '2026-12-05T09:30:00Z',
        decided_by: EDITOR_USER.id,
        decided_at: '2026-12-05T12:15:00Z',
        decision_notes: 'Returned for missing evidence on Claim #2.',
      };
    },
    async getClaimsByArticleId() {
      return [
        {
          id: claim1Id,
          sequence_number: 1,
          claim_text: 'Exports rose 14% in Q3 2026.',
          claim_type: 'verifiable_fact',
          exact_quote: null,
          quote_speaker: null,
          quote_integrity_ok: true,
          verification_status: 'Verified',
          verification_notes: 'Verified across two Tier 1 datasets.',
          verified_by: EDITOR_USER.id,
          verified_at: '2026-12-05T11:00:00Z',
          dates: [{ raw_text: 'Q3 2026' }],
          numbers: [{ raw_text: '14%' }],
          sources: [
            {
              id: 's1',
              source_url: 'https://commerce.example.gov/exports-q3-2026',
              source_title: 'Q3 Export Bulletin',
              publisher_name: 'Commerce Ministry',
              source_published_date: '2026-11-10',
              stance: 'supports',
              relevant_excerpt: 'Merchandise exports increased 14.1% year-on-year in Q3 2026.',
              quality_tier: 1,
              rubric_score: 94,
              quality_notes: 'Primary trade statistics.',
            },
            {
              id: 's2',
              source_url: 'https://stats.example.gov/trade-digest',
              source_title: 'National Trade Digest',
              publisher_name: 'Statistics Bureau',
              source_published_date: '2026-11-12',
              stance: 'supports',
              relevant_excerpt: 'Q3 export growth confirmed at 14%.',
              quality_tier: 1,
              rubric_score: 92,
              quality_notes: 'Independent statutory bureau corroboration.',
            },
          ],
        },
        {
          id: claim2Id,
          sequence_number: 2,
          claim_text: 'Small exporters received ₹120 crore in rebates.',
          claim_type: 'verifiable_fact',
          exact_quote: null,
          quote_speaker: null,
          quote_integrity_ok: true,
          verification_status: 'Unsupported',
          verification_notes: 'No supporting disbursement record attached.',
          verified_by: EDITOR_USER.id,
          verified_at: '2026-12-05T11:15:00Z',
          dates: [],
          numbers: [{ raw_text: '₹120 crore' }],
          sources: [],
        },
        {
          id: claim3Id,
          sequence_number: 3,
          claim_text: '"Orders stayed resilient despite global headwinds," said Director Rao.',
          claim_type: 'quotation',
          exact_quote: 'Orders stayed resilient despite global headwinds,',
          quote_speaker: 'Director Rao',
          quote_integrity_ok: true,
          verification_status: 'Verified',
          verification_notes: 'Verbatim quote confirmed in briefing transcript.',
          verified_by: EDITOR_USER.id,
          verified_at: '2026-12-05T11:25:00Z',
          dates: [],
          numbers: [],
          sources: [
            {
              id: 's3',
              source_url: 'https://commerce.example.gov/briefings/2026-11-11',
              source_title: 'Ministry Briefing Transcript',
              publisher_name: 'Commerce Ministry',
              source_published_date: '2026-11-11',
              stance: 'supports',
              relevant_excerpt: '"Orders stayed resilient despite global headwinds."',
              quality_tier: 1,
              rubric_score: 95,
              quality_notes: 'Official verbatim transcript.',
            },
          ],
        },
      ];
    },
    async getDateInconsistenciesByArticleId() {
      return [];
    },
    async appendAuditLog(entry) {
      auditLogs.push(entry);
      return entry;
    },
  };

  const app = createApp({
    repository,
    verifyToken: async () => EDITOR_USER,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/articles/${articleId}/report`, {
      headers: { Authorization: 'Bearer valid-editor-token' },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    const dossier = body.data;

    // 1-4: Article title, author, submission date, analysis date
    assert.equal(dossier.article.title, 'Multi-Source Verification Dossier Test');
    assert.equal(dossier.article.byline_author, 'Ananya Verma');
    assert.equal(dossier.article.submitted_at, '2026-12-05T09:30:00Z');
    assert.equal(dossier.article.analyzed_at, '2026-12-05T10:00:00Z');

    // Disclaimer
    assert.ok(dossier.report_metadata.epistemic_disclaimer.includes('preliminary'));
    assert.ok(dossier.report_metadata.epistemic_disclaimer.includes('editor verification is required'));

    // 5-12: Claims, classification, exact quotes, sources, pub dates, quality assessment, status, notes
    assert.equal(dossier.claims.length, 3);
    assert.equal(dossier.summary_metrics.total_claims, dossier.claims.length);
    assert.equal(
      Object.values(dossier.summary_metrics.by_status).reduce((sum, count) => sum + count, 0),
      dossier.claims.length
    );
    assert.equal(dossier.claims[0].sources.length, 2);
    assert.equal(dossier.claims[0].sources[0].source_published_date, '2026-11-10');
    assert.equal(
      dossier.claims[0].sources[0].rubric_assessment.trust_status,
      'documented_support'
    );
    assert.equal(dossier.claims[1].missing_evidence, true);
    assert.equal(dossier.summary_metrics.claims_missing_evidence, 1);
    assert.equal(
      dossier.claims[2].exact_quote,
      'Orders stayed resilient despite global headwinds,'
    );

    // 13-14: Final decision, editor identity & review date
    assert.equal(dossier.editorial_decision.status, 'revision_requested');
    assert.equal(dossier.editorial_decision.decided_by_name, 'Rohan Kulkarni');
    assert.equal(dossier.editorial_decision.decided_at, '2026-12-05T12:15:00Z');
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].action_type, 'pdf_report_exported');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
