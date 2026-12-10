import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { assessSourceQuality } from '../src/utils/sourceRubric.js';

const USERS = {
  'token-reporter': {
    id: 'rep-1',
    full_name: 'Kabir Sen',
    email: 'kabir@newsroom.local',
    role: 'reporter',
  },
  'token-editor': {
    id: 'ed-1',
    full_name: 'Rohan Kulkarni',
    email: 'rohan@newsroom.local',
    role: 'editor',
  },
  'token-senior': {
    id: 'sen-1',
    full_name: 'Priya Menon',
    email: 'priya@newsroom.local',
    role: 'senior_editor',
  },
  'token-admin': {
    id: 'adm-1',
    full_name: 'Vikram Joshi',
    email: 'vikram@newsroom.local',
    role: 'administrator',
  },
};

const createWorkflowTestRepo = () => {
  const articles = new Map();
  const claims = new Map();
  const evidence = new Map();
  const inconsistencies = new Map();
  const verifications = [];
  const logs = [];

  return {
    async createArticle(payload) {
      const id = crypto.randomUUID();
      const row = { id, ...payload, created_at: new Date().toISOString() };
      articles.set(id, row);
      return row;
    },
    async listArticles() {
      return { items: Array.from(articles.values()), page: 1, limit: 20 };
    },
    async getArticleById(id) {
      return articles.get(id) || null;
    },
    async updateArticle(id, updates) {
      const prev = articles.get(id);
      if (!prev) return null;
      const next = { ...prev, ...updates };
      articles.set(id, next);
      return next;
    },
    async deleteArticle(id) {
      const prev = articles.get(id);
      articles.delete(id);
      return prev || null;
    },
    async replaceArticleAnalysis(articleId, { claims: newClaims, dateInconsistencies }) {
      const savedClaims = newClaims.map((c) => {
        const id = crypto.randomUUID();
        const row = { id, article_id: articleId, ...c };
        claims.set(id, row);
        return row;
      });
      const savedFlags = dateInconsistencies.map((f) => {
        const id = crypto.randomUUID();
        const row = { id, article_id: articleId, ...f };
        inconsistencies.set(id, row);
        return row;
      });
      const art = articles.get(articleId);
      articles.set(articleId, { ...art, article_status: 'in_review' });
      return { claims: savedClaims, dateInconsistencies: savedFlags };
    },
    async getClaimsByArticleId(articleId) {
      return Array.from(claims.values())
        .filter((c) => c.article_id === articleId)
        .map((c) => ({
          ...c,
          sources: Array.from(evidence.values()).filter((e) => e.claim_id === c.id),
        }));
    },
    async getClaimById(claimId) {
      const c = claims.get(claimId);
      if (!c) return null;
      return {
        ...c,
        sources: Array.from(evidence.values()).filter((e) => e.claim_id === claimId),
      };
    },
    async updateClaim(claimId, updates) {
      const prev = claims.get(claimId);
      if (!prev) return null;
      const next = { ...prev, ...updates };
      claims.set(claimId, next);
      return next;
    },
    async listClaimSources(claimId) {
      return Array.from(evidence.values()).filter((e) => e.claim_id === claimId);
    },
    async addClaimSource(claimId, payload) {
      const id = crypto.randomUUID();
      const row = { id, evidence_id: id, source_id: id, claim_id: claimId, ...payload };
      evidence.set(id, row);
      return row;
    },
    async updateClaimSource(claimId, sourceId, updates) {
      const prev = evidence.get(sourceId);
      if (!prev || prev.claim_id !== claimId) return null;
      const next = { ...prev, ...updates };
      evidence.set(sourceId, next);
      return next;
    },
    async deleteClaimSource(claimId, sourceId) {
      const prev = evidence.get(sourceId);
      if (!prev || prev.claim_id !== claimId) return null;
      evidence.delete(sourceId);
      return prev;
    },
    async getDateInconsistenciesByArticleId(articleId) {
      return Array.from(inconsistencies.values()).filter((i) => i.article_id === articleId);
    },
    async getDateInconsistencyById(id) {
      return inconsistencies.get(id) || null;
    },
    async updateDateInconsistency(id, updates) {
      const prev = inconsistencies.get(id);
      if (!prev) return null;
      const next = { ...prev, ...updates };
      inconsistencies.set(id, next);
      return next;
    },
    async recordVerificationHistory(payload) {
      const row = { id: crypto.randomUUID(), ...payload };
      verifications.push(row);
      return row;
    },
    async getVerificationsByArticleId(articleId) {
      return verifications.filter((v) => v.article_id === articleId);
    },
    async appendAuditLog(payload) {
      const row = { id: crypto.randomUUID(), ...payload };
      logs.push(row);
      return row;
    },
    async getAuditLogsByArticleId(articleId) {
      return logs.filter((l) => l.article_id === articleId);
    },
  };
};

const startServer = async (app) => {
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => srv.close(resolve)),
  };
};

test('Source quality rubric refuses automatic trustworthy label without adequate metadata', () => {
  const incomplete = assessSourceQuality({
    source_title: 'Report',
    publisher_name: 'Agency',
    source_published_date: null,
    relevant_excerpt: '',
    quality_notes: '',
    quality_tier: 1,
    rubric_score: 95,
  });
  assert.equal(incomplete.adequate_information, false);
  assert.equal(incomplete.trust_status, 'insufficient_info');
  assert.ok(incomplete.missing_fields.includes('publication_date'));
  assert.ok(incomplete.missing_fields.includes('supporting_excerpt'));

  const complete = assessSourceQuality({
    source_title: 'Official Gazette 2026',
    publisher_name: 'Ministry of Finance',
    source_published_date: '2026-12-01',
    relevant_excerpt: 'Total allocation confirmed at ₹450 crore for FY26.',
    quality_notes: 'Verified primary statutory gazette PDF.',
    quality_tier: 1,
    rubric_breakdown: {
      reliability: 19,
      authority: 20,
      relevance: 18,
      publication_date: 19,
      supporting_evidence: 18,
    },
  });
  assert.equal(complete.adequate_information, true);
  assert.equal(complete.trust_status, 'documented_support');
  assert.equal(complete.computed_score, 94);
});

test('Editorial workflow: source update, date flag resolution, all 6 statuses, and finalized-decision lock', async () => {
  const repository = createWorkflowTestRepo();
  const app = createApp({
    repository,
    verifyToken: async (tok) => USERS[tok] || null,
    analyzeWithAi: async () => ({
      model: 'gemini-3.5-flash-lite',
      claims: [
        {
          sequence_number: 1,
          claim_text: 'On Monday, December 5, 2026, the agency approved ₹300 crore.',
          claim_type: 'verifiable_fact',
          exact_quote: null,
          dates: ['Monday, December 5, 2026'],
          numbers: ['₹300 crore'],
          entities: ['Agency'],
          needs_source: true,
          potential_issues: ['Weekday mismatch'],
          ai_triage_confidence: 0.99,
        },
        {
          sequence_number: 2,
          claim_text: 'Analysts expect strong adoption.',
          claim_type: 'opinion',
          exact_quote: null,
          dates: [],
          numbers: [],
          entities: [],
          needs_source: false,
          potential_issues: [],
          ai_triage_confidence: 0.92,
        },
      ],
    }),
  });

  const srv = await startServer(app);
  try {
    // Submit + Analyze
    const createRes = await fetch(`${srv.baseUrl}/api/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-reporter',
      },
      body: JSON.stringify({
        title: 'Editorial Workflow Verification Article',
        target_publish_date: '2026-12-05',
        raw_text:
          'On Monday, December 5, 2026, the agency approved ₹300 crore for grid upgrades. Analysts expect strong adoption.',
      }),
    });
    assert.equal(createRes.status, 201);
    const article = (await createRes.json()).data;

    const analyzeRes = await fetch(`${srv.baseUrl}/api/articles/${article.id}/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({}),
    });
    assert.equal(analyzeRes.status, 200);
    const { claims, date_inconsistencies: flags } = (await analyzeRes.json()).data;
    const [claim1, claim2] = claims;
    assert.ok(flags.length >= 1);

    // 1. Add source without publication date -> insufficient_info rubric assessment
    const addSrcRes = await fetch(`${srv.baseUrl}/api/claims/${claim1.id}/sources`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        source_url: 'https://finance.example.gov.in/release-300',
        source_title: 'Wrong Draft Title',
        publisher_name: 'Finance Ministry',
        stance: 'supports',
        quality_tier: 1,
        source_category: 'official_government_record',
        rubric_score: 50,
      }),
    });
    assert.equal(addSrcRes.status, 201);
    const addedSource = (await addSrcRes.json()).data;
    assert.equal(addedSource.rubric_assessment.adequate_information, false);

    // 2. PATCH /api/claims/:id/sources/:sourceId updates source & recalculates rubric
    const patchSrcRes = await fetch(
      `${srv.baseUrl}/api/claims/${claim1.id}/sources/${addedSource.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({
          source_title: 'Finance Ministry Gazette #300',
          source_published_date: '2026-12-04',
          relevant_excerpt: 'Sanctioned ₹300 crore for grid modernization.',
          quality_notes: 'Verified official statutory notification.',
          rubric_breakdown: {
            reliability: 19,
            authority: 20,
            relevance: 18,
            publication_date: 18,
            supporting_evidence: 19,
          },
        }),
      }
    );
    assert.equal(patchSrcRes.status, 200);
    const patchedSource = (await patchSrcRes.json()).data;
    assert.equal(patchedSource.rubric_assessment.adequate_information, true);
    assert.equal(patchedSource.rubric_score, 94);

    // 3. Test verification status transitions (Unsupported -> Needs Further Review -> Verified)
    for (const st of ['Unsupported', 'Needs Further Review', 'Verified']) {
      const vRes = await fetch(`${srv.baseUrl}/api/claims/${claim1.id}/verify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({
          verification_status: st,
          verification_notes: `Transitioning status to ${st} after source inspection.`,
        }),
      });
      assert.equal(vRes.status, 200);
    }

    const opRes = await fetch(`${srv.baseUrl}/api/claims/${claim2.id}/verify`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        verification_status: 'Not Applicable',
        verification_notes: 'Evaluative forecast opinion; no empirical metric.',
      }),
    });
    assert.equal(opRes.status, 200);

    // 4. Date inconsistency: reporter forbidden (403); editor confirms error -> blocks approval (409)
    const repFlagRes = await fetch(
      `${srv.baseUrl}/api/date-inconsistencies/${flags[0].id}/resolve`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-reporter',
        },
        body: JSON.stringify({
          resolution_status: 'dismissed_contextual',
          resolution_notes: 'Reporter trying to dismiss flag.',
        }),
      }
    );
    assert.equal(repFlagRes.status, 403);

    const confirmErrRes = await fetch(
      `${srv.baseUrl}/api/date-inconsistencies/${flags[0].id}/resolve`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({
          resolution_status: 'confirmed_error',
          resolution_notes: 'Confirmed Dec 5, 2026 is Saturday, not Monday.',
        }),
      }
    );
    assert.equal(confirmErrRes.status, 200);

    const blockedByDateRes = await fetch(
      `${srv.baseUrl}/api/articles/${article.id}/decision`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({
          decision: 'approved',
          decision_notes: 'Attempt approval with confirmed date error.',
        }),
      }
    );
    assert.equal(blockedByDateRes.status, 409);

    // Resolve date flags as dismissed_contextual after copy review -> approval succeeds
    for (const flag of flags) {
      await fetch(`${srv.baseUrl}/api/date-inconsistencies/${flag.id}/resolve`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-editor',
        },
        body: JSON.stringify({
          resolution_status: 'dismissed_contextual',
          resolution_notes: 'Copy updated in final proof before sign-off.',
        }),
      });
    }

    const approveRes = await fetch(`${srv.baseUrl}/api/articles/${article.id}/decision`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        decision: 'approved',
        decision_notes: 'All verifiable claims verified and date alerts resolved.',
      }),
    });
    assert.equal(approveRes.status, 200);

    // 5. Finalized decision lock: regular editor cannot override finalized approved decision (403); administrator can (200)
    const lockRes = await fetch(`${srv.baseUrl}/api/articles/${article.id}/decision`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-editor',
      },
      body: JSON.stringify({
        decision: 'rejected',
        decision_notes: 'Regular editor attempting post-approval reversal.',
      }),
    });
    assert.equal(lockRes.status, 403);
    assert.equal((await lockRes.json()).error.code, 'DECISION_LOCKED');

    const adminOverrideRes = await fetch(
      `${srv.baseUrl}/api/articles/${article.id}/decision`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-admin',
        },
        body: JSON.stringify({
          decision: 'revision_requested',
          decision_notes: 'Administrator returning article for minor headline update.',
        }),
      }
    );
    assert.equal(adminOverrideRes.status, 200);

    // Verify full audit log & verification history preserved
    const detail = (
      await (
        await fetch(`${srv.baseUrl}/api/articles/${article.id}`, {
          headers: { Authorization: 'Bearer token-editor' },
        })
      ).json()
    ).data;
    assert.equal(detail.verifications.length, 4);
    assert.ok(
      detail.activity_logs.some((l) => l.action_type === 'date_inconsistency_resolved')
    );
  } finally {
    await srv.close();
  }
});
