import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { UPLOAD_LIMITS } from '../src/config/constants.js';

const USERS = {
  'token-reporter': {
    id: 'user-reporter-1',
    full_name: 'Kabir Sen',
    email: 'kabir@newsroom.local',
    role: 'reporter',
  },
  'token-reporter-2': {
    id: 'user-reporter-2',
    full_name: 'Other Reporter',
    email: 'other@newsroom.local',
    role: 'reporter',
  },
  'token-editor': {
    id: 'user-editor-1',
    full_name: 'Rohan Kulkarni',
    email: 'rohan@newsroom.local',
    role: 'editor',
  },
  'token-senior': {
    id: 'user-senior-1',
    full_name: 'Priya Menon',
    email: 'priya@newsroom.local',
    role: 'senior_editor',
  },
  'token-admin': {
    id: 'user-admin-1',
    full_name: 'Vikram Joshi',
    email: 'vikram@newsroom.local',
    role: 'administrator',
  },
};

/**
 * Isolated test-only repository adapter (never used as permanent server storage).
 */
const createTestRepository = () => {
  const articles = new Map();
  const claims = new Map();
  const sources = new Map();
  const dateInconsistencies = new Map();
  const verifications = [];
  const auditLogs = [];

  return {
    async createArticle(payload) {
      const id = crypto.randomUUID();
      const record = {
        id,
        ...payload,
        decided_by: null,
        decision_notes: null,
        decided_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      articles.set(id, record);
      return record;
    },

    async listArticles({ status, search, submittedBy, page = 1, limit = 20 }) {
      let items = Array.from(articles.values());
      if (submittedBy) items = items.filter((a) => a.submitted_by === submittedBy);
      if (status) items = items.filter((a) => a.article_status === status);
      if (search) {
        const q = search.toLowerCase();
        items = items.filter((a) => a.title.toLowerCase().includes(q));
      }
      const start = (page - 1) * limit;
      return {
        items: items.slice(start, start + limit),
        page,
        limit,
        total: items.length,
      };
    },

    async getArticleById(articleId) {
      return articles.get(articleId) || null;
    },

    async updateArticle(articleId, updates) {
      const existing = articles.get(articleId);
      if (!existing) return null;
      const updated = { ...existing, ...updates, updated_at: new Date().toISOString() };
      articles.set(articleId, updated);
      return updated;
    },

    async deleteArticle(articleId) {
      const existing = articles.get(articleId);
      if (!existing) return null;
      articles.delete(articleId);
      return existing;
    },

    async replaceArticleAnalysis(articleId, { claims: newClaims, dateInconsistencies: newFlags, aiModelUsed }) {
      for (const [cid, c] of claims.entries()) {
        if (c.article_id === articleId) claims.delete(cid);
      }
      const insertedClaims = newClaims.map((c) => {
        const id = crypto.randomUUID();
        const row = { id, article_id: articleId, ...c };
        claims.set(id, row);
        return row;
      });

      const insertedFlags = newFlags.map((f) => ({
        id: crypto.randomUUID(),
        article_id: articleId,
        ...f,
      }));
      dateInconsistencies.set(articleId, insertedFlags);

      const art = articles.get(articleId);
      articles.set(articleId, {
        ...art,
        article_status: 'in_review',
        ai_model_used: aiModelUsed,
        ai_extracted_at: new Date().toISOString(),
      });

      return { claims: insertedClaims, dateInconsistencies: insertedFlags };
    },

    async getClaimsByArticleId(articleId, filters = {}) {
      let list = Array.from(claims.values())
        .filter((c) => c.article_id === articleId)
        .sort((a, b) => a.sequence_number - b.sequence_number)
        .map((c) => ({
          ...c,
          sources: Array.from(sources.values()).filter((s) => s.claim_id === c.id),
        }));
      if (filters.claim_type) list = list.filter((c) => c.claim_type === filters.claim_type);
      if (filters.verification_status) {
        list = list.filter((c) => c.verification_status === filters.verification_status);
      }
      return list;
    },

    async getClaimById(claimId) {
      const claim = claims.get(claimId);
      if (!claim) return null;
      return {
        ...claim,
        sources: Array.from(sources.values()).filter((s) => s.claim_id === claimId),
      };
    },

    async updateClaim(claimId, updates) {
      const existing = claims.get(claimId);
      if (!existing) return null;
      const updated = { ...existing, ...updates, updated_at: new Date().toISOString() };
      claims.set(claimId, updated);
      return updated;
    },

    async listClaimSources(claimId) {
      return Array.from(sources.values()).filter((s) => s.claim_id === claimId);
    },

    async addClaimSource(claimId, payload) {
      const id = crypto.randomUUID();
      const row = { id, claim_id: claimId, ...payload, created_at: new Date().toISOString() };
      sources.set(id, row);
      return row;
    },

    async deleteClaimSource(claimId, sourceId) {
      const existing = sources.get(sourceId);
      if (!existing || existing.claim_id !== claimId) return null;
      sources.delete(sourceId);
      return existing;
    },

    async getDateInconsistenciesByArticleId(articleId) {
      return dateInconsistencies.get(articleId) || [];
    },

    async recordVerificationHistory(payload) {
      const row = { id: crypto.randomUUID(), ...payload, created_at: new Date().toISOString() };
      verifications.push(row);
      return row;
    },

    async getVerificationsByArticleId(articleId) {
      return verifications.filter((v) => v.article_id === articleId);
    },

    async appendAuditLog(logPayload) {
      const entry = { id: crypto.randomUUID(), ...logPayload, created_at: new Date().toISOString() };
      auditLogs.push(entry);
      return entry;
    },

    async getAuditLogsByArticleId(articleId) {
      return auditLogs.filter((l) => l.article_id === articleId);
    },
  };
};

const startTestServer = async (app) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

test('Default app protects private routes and verifies Supabase fail-closed/live auth behavior', async () => {
  const defaultApp = createApp();
  const srv = await startTestServer(defaultApp);

  try {
    const hasSupabase = Boolean(env.supabaseUrl && env.supabaseSecretKey);
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.success, true);
    assert.equal(healthBody.data.supabase_configured, hasSupabase);
    assert.equal(healthBody.data.gemini_configured, Boolean(env.geminiApiKey));

    // Unauthenticated request blocked
    const unauthRes = await fetch(`${srv.baseUrl}/api/articles`);
    assert.equal(unauthRes.status, 401);

    // Frontend role spoofing header ignored; fails closed (401 INVALID_TOKEN when live, 503 if unconfigured)
    const spoofRes = await fetch(`${srv.baseUrl}/api/articles`, {
      headers: {
        Authorization: 'Bearer fake-token',
        'x-user-role': 'senior_editor',
      },
    });
    const spoofBody = await spoofRes.json();
    if (hasSupabase) {
      assert.equal(spoofRes.status, 401);
      assert.equal(spoofBody.error.code, 'INVALID_TOKEN');
    } else {
      assert.equal(spoofRes.status, 503);
      assert.equal(spoofBody.error.code, 'AUTH_SERVICE_NOT_CONFIGURED');
    }
  } finally {
    await srv.close();
  }
});

test('Full API route lifecycle, file uploads, validation, RBAC, and editorial guardrails', async () => {
  const repository = createTestRepository();
  const verifyToken = async (token) => USERS[token] || null;
  const analyzeWithAi = async () => ({
    model: 'gemini-mock-test',
    // Simulate tampered AI trying to self-verify and approve
    claims: [
      {
        sequence_number: 1,
        claim_text:
          'On Monday, December 5, 2026, the agency approved a ₹500 crore transit upgrade.',
        claim_type: 'verifiable_fact',
        exact_quote: null,
        quote_speaker: null,
        ai_triage_confidence: 0.99,
        verification_status: 'Verified',
        dates: [{ raw_text: 'Monday, December 5, 2026', normalized_date: '2026-12-05', precision_level: 'day', context_label: 'Approval' }],
        numbers: [{ raw_text: '₹500 crore', numeric_value: 5000000000, unit: 'INR', metric_context: 'Budget' }],
      },
      {
        sequence_number: 2,
        claim_text: '"Commutes will fall by half," said Director Rao.',
        claim_type: 'quotation',
        exact_quote: 'Commutes will fall by half,',
        quote_speaker: 'Director Rao',
        ai_triage_confidence: 0.98,
        dates: [],
        numbers: [],
      },
      {
        sequence_number: 3,
        claim_text: 'Analysts called the budget ambitious.',
        claim_type: 'opinion',
        exact_quote: null,
        quote_speaker: null,
        ai_triage_confidence: 0.91,
        dates: [],
        numbers: [],
      },
    ],
  });

  const app = createApp({ repository, verifyToken, analyzeWithAi });
  const srv = await startTestServer(app);

  try {
    // 1. Validation error on short article
    const badCreate = await fetch(`${srv.baseUrl}/api/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter',
      },
      body: JSON.stringify({ title: 'Hi', raw_text: 'Too short' }),
    });
    assert.equal(badCreate.status, 400);

    // 2. Create article via pasted text
    const sampleText =
      'On Monday, December 5, 2026, the agency approved a ₹500 crore transit upgrade. "Commutes will fall by half," said Director Rao yesterday. Analysts called the budget ambitious.';
    const createRes = await fetch(`${srv.baseUrl}/api/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter',
      },
      body: JSON.stringify({
        title: 'Transit Upgrade Approval Draft',
        section_beat: 'Infrastructure',
        target_publish_date: '2026-12-05',
        raw_text: sampleText,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).data;
    assert.equal(created.submission_method, 'paste');
    assert.equal(created.article_status, 'draft_submitted');

    const unauthAnalyze = await fetch(`${srv.baseUrl}/api/articles/${created.id}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(unauthAnalyze.status, 401);

    const otherReporterAnalyze = await fetch(`${srv.baseUrl}/api/articles/${created.id}/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter-2',
      },
      body: JSON.stringify({}),
    });
    assert.equal(otherReporterAnalyze.status, 403);

    // 3. Reject non-.txt upload and oversized .txt upload
    const badForm = new FormData();
    badForm.append('title', 'Invalid Upload Draft');
    badForm.append('file', new Blob(['%PDF-1.4 fake'], { type: 'application/pdf' }), 'draft.pdf');
    const badUploadRes = await fetch(`${srv.baseUrl}/api/articles`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-reporter' },
      body: badForm,
    });
    assert.equal(badUploadRes.status, 400);

    const bigForm = new FormData();
    bigForm.append('title', 'Oversized Upload Draft');
    bigForm.append(
      'file',
      new Blob(['a'.repeat(UPLOAD_LIMITS.MAX_TXT_BYTES + 100)], { type: 'text/plain' }),
      'huge.txt'
    );
    const bigUploadRes = await fetch(`${srv.baseUrl}/api/articles`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-reporter' },
      body: bigForm,
    });
    assert.equal(bigUploadRes.status, 400);

    // 4. Valid .txt upload & DELETE draft CRUD
    const txtForm = new FormData();
    txtForm.append('title', 'Uploaded TXT Draft Article');
    txtForm.append('file', new Blob([sampleText], { type: 'text/plain' }), 'sample_draft.txt');
    const txtUploadRes = await fetch(`${srv.baseUrl}/api/articles`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-reporter' },
      body: txtForm,
    });
    assert.equal(txtUploadRes.status, 201);
    const uploadedArt = (await txtUploadRes.json()).data;
    assert.equal(uploadedArt.submission_method, 'txt_upload');
    assert.equal(uploadedArt.original_filename, 'sample_draft.txt');

    const updateArtRes = await fetch(`${srv.baseUrl}/api/articles/${uploadedArt.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter',
      },
      body: JSON.stringify({ section_beat: 'Civic Governance' }),
    });
    assert.equal(updateArtRes.status, 200);
    assert.equal((await updateArtRes.json()).data.section_beat, 'Civic Governance');

    const delRes = await fetch(`${srv.baseUrl}/api/articles/${uploadedArt.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-reporter' },
    });
    assert.equal(delRes.status, 200);

    // 5. List & Get Article (+ verify malformed/injection IDs blocked with 400)
    const badIdRes = await fetch(`${srv.baseUrl}/api/articles/bad.id,or(1.eq.1)`, {
      headers: { Authorization: 'Bearer token-reporter' },
    });
    assert.equal(badIdRes.status, 400);

    const listRes = await fetch(`${srv.baseUrl}/api/articles?search=Transit`, {
      headers: { Authorization: 'Bearer token-reporter' },
    });
    assert.equal(listRes.status, 200);
    assert.equal((await listRes.json()).data.items.length, 1);

    // 6. Analyze Article (AI output tampered with "Verified" MUST be forced to "Pending")
    const analyzeRes = await fetch(`${srv.baseUrl}/api/articles/${created.id}/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({}),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzeData = (await analyzeRes.json()).data;
    assert.equal(analyzeData.claims_extracted, 3);
    assert.ok(analyzeData.date_inconsistencies_flagged >= 2);
    for (const c of analyzeData.claims) {
      assert.equal(c.verification_status, 'Pending');
    }

    // 7. Get Claims
    const claimsRes = await fetch(`${srv.baseUrl}/api/articles/${created.id}/claims`, {
      headers: { Authorization: 'Bearer token-reporter' },
    });
    assert.equal(claimsRes.status, 200);
    const claimsList = (await claimsRes.json()).data;
    assert.equal(claimsList.length, 3);
    const [claim1, claim2, claim3] = claimsList;
    assert.equal(claim2.quote_integrity_ok, true);

    // 8. Reclassify claim RBAC: reporter blocked (403), editor allowed (200)
    const repPatchClaim = await fetch(`${srv.baseUrl}/api/claims/${claim3.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter',
      },
      body: JSON.stringify({ claim_type: 'opinion' }),
    });
    assert.equal(repPatchClaim.status, 403);

    const edPatchClaim = await fetch(`${srv.baseUrl}/api/claims/${claim3.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({ claim_type: 'opinion', reason: 'Confirmed subjective framing' }),
    });
    assert.equal(edPatchClaim.status, 200);

    // 9. Sources: reject javascript: URL, attach Tier 4 then verify fails, attach Tier 1
    const badSrcRes = await fetch(`${srv.baseUrl}/api/claims/${claim1.id}/sources`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        source_url: 'javascript:alert(1)',
        source_title: 'Bad',
        publisher_name: 'Bad',
        stance: 'supports',
        quality_tier: 1,
        source_category: 'official_government_record',
        rubric_score: 90,
      }),
    });
    assert.equal(badSrcRes.status, 400);

    const tier4Res = await fetch(`${srv.baseUrl}/api/claims/${claim1.id}/sources`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        source_url: 'https://social.example.com/post/1',
        source_title: 'Unverified Tweet',
        publisher_name: 'Social Post',
        stance: 'supports',
        quality_tier: 4,
        source_category: 'social_media_or_blog',
        rubric_score: 20,
      }),
    });
    assert.equal(tier4Res.status, 201);

    // Attempt Verified with only Tier 4 source -> MUST fail (400)
    const verifyTier4Fail = await fetch(`${srv.baseUrl}/api/claims/${claim1.id}/verify`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        verification_status: 'Verified',
        verification_notes: 'Trying to verify with Tier 4',
      }),
    });
    assert.equal(verifyTier4Fail.status, 400);

    // Attach Tier 1 source to claim1 and claim2
    for (const targetClaim of [claim1, claim2]) {
      const srcRes = await fetch(`${srv.baseUrl}/api/claims/${targetClaim.id}/sources`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({
          source_url: 'https://uta.example.gov.in/official-record',
          source_title: 'Official Transit Gazette',
          publisher_name: 'Urban Transit Authority',
          stance: 'supports',
          quality_tier: 1,
          source_category: 'official_government_record',
          is_primary_source: true,
          is_independent: true,
          has_conflict_of_interest: false,
          rubric_score: 95,
        }),
      });
      assert.equal(srcRes.status, 201);
    }

    // 10. Approval gate blocked while claims remain Pending (despite high ai_triage_confidence)
    const blockedApprove = await fetch(`${srv.baseUrl}/api/articles/${created.id}/decision`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-senior',
      },
      body: JSON.stringify({
        decision: 'approved',
        decision_notes: 'Trying premature approval while claims are Pending.',
      }),
    });
    assert.equal(blockedApprove.status, 409);
    assert.equal((await blockedApprove.json()).error.code, 'APPROVAL_GATE_BLOCKED');

    // 11. Reporter blocked from making article decision (403) & another reporter blocked from accessing user-1's records
    const reporterDecision = await fetch(`${srv.baseUrl}/api/articles/${created.id}/decision`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter',
      },
      body: JSON.stringify({
        decision: 'rejected',
        decision_notes: 'Reporter attempting editorial decision.',
      }),
    });
    assert.equal(reporterDecision.status, 403);

    const otherReporterDetail = await fetch(`${srv.baseUrl}/api/articles/${created.id}`, {
      headers: { Authorization: 'Bearer token-reporter-2' },
    });
    assert.equal(otherReporterDetail.status, 403);

    const otherReporterList = await fetch(`${srv.baseUrl}/api/articles`, {
      headers: { Authorization: 'Bearer token-reporter-2' },
    });
    assert.equal(otherReporterList.status, 200);
    assert.equal((await otherReporterList.json()).data.items.length, 0);

    // 12. Verify all claims manually
    for (const [targetClaim, status, notes] of [
      [claim1, 'Verified', 'Confirmed via Tier 1 Official Transit Gazette.'],
      [claim2, 'Verified', 'Exact quote matched transcript via Tier 1 record.'],
      [claim3, 'Not Applicable', 'Confirmed subjective opinion framing.'],
    ]) {
      const vRes = await fetch(`${srv.baseUrl}/api/claims/${targetClaim.id}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({ verification_status: status, verification_notes: notes }),
      });
      assert.equal(vRes.status, 200);
    }

    // 13. Approve article cleanly
    const approveRes = await fetch(`${srv.baseUrl}/api/articles/${created.id}/decision`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-senior',
      },
      body: JSON.stringify({
        decision: 'approved',
        decision_notes: 'All verifiable facts and quotes confirmed with Tier 1 records.',
      }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal((await approveRes.json()).data.article_status, 'approved');

    // 14. Verify GET /api/me returns authoritative administrator profile
    const meRes = await fetch(`${srv.baseUrl}/api/me`, {
      headers: { Authorization: 'Bearer token-admin' },
    });
    assert.equal(meRes.status, 200);
    assert.equal((await meRes.json()).data.role, 'administrator');

    // 15. Fetch verification dossier report
    const reportRes = await fetch(`${srv.baseUrl}/api/articles/${created.id}/report`, {
      headers: { Authorization: 'Bearer token-editor' },
    });
    assert.equal(reportRes.status, 200);
    const report = (await reportRes.json()).data;
    assert.equal(report.summary_metrics.total_claims, 3);
    assert.equal(report.summary_metrics.by_status.Verified, 2);
    assert.equal(report.summary_metrics.by_status['Not Applicable'], 1);
    assert.equal(report.editorial_decision.status, 'approved');
    assert.ok(report.report_metadata.epistemic_disclaimer.includes('AI output is not evidence'));

    // 16. Verify GET /api/articles/:id includes audit trail & preserved verification history
    const detailRes = await fetch(`${srv.baseUrl}/api/articles/${created.id}`, {
      headers: { Authorization: 'Bearer token-editor' },
    });
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()).data;
    assert.ok(detail.editorial_audit_logs.length >= 6);
    assert.equal(detail.verifications.length, 3);
  } finally {
    await srv.close();
  }
});
