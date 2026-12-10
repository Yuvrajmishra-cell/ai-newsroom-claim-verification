import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseRepository } from '../src/services/persistenceGateway.js';

test('analysis persistence delegates one atomic RPC with article and claim relationships', async () => {
  const rpcCalls = [];
  const client = {
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      return {
        data: {
          claims: [{ id: 'claim-1', article_id: 'article-1', verification_status: 'Pending' }],
          date_inconsistencies: [{ id: 'flag-1', article_id: 'article-1' }],
        },
        error: null,
      };
    },
  };

  const repository = createSupabaseRepository({ client });
  const result = await repository.replaceArticleAnalysis('article-1', {
    claims: [
      {
        sequence_number: 1,
        claim_text: 'The city opened 12 clinics in May 2026.',
        claim_type: 'verifiable_fact',
        verification_status: 'Pending',
        entities: ['the city'],
        dates: [{ raw_text: 'May 2026', normalized_date: null, precision_level: 'month' }],
        numbers: [{ raw_text: '12 clinics', numeric_value: 12, unit: 'clinics' }],
      },
    ],
    dateInconsistencies: [
      {
        inconsistency_type: 'unanchored_relative_date',
        severity: 'medium',
        description: 'Draft uses a relative date.',
        detection_source: 'deterministic_rule',
        resolution_status: 'open',
      },
    ],
    aiModelUsed: 'gemini-3.5-flash-lite',
    replaceExisting: true,
  });

  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].name, 'replace_article_analysis');
  assert.equal(rpcCalls[0].args.p_article_id, 'article-1');
  assert.equal(rpcCalls[0].args.p_claims[0].sequence_number, 1);
  assert.equal(rpcCalls[0].args.p_ai_model_used, 'gemini-3.5-flash-lite');
  assert.equal(rpcCalls[0].args.p_replace_existing, true);
  assert.equal(result.claims[0].verification_status, 'Pending');
  assert.equal(result.dateInconsistencies[0].article_id, 'article-1');
});

test('analysis persistence returns a safe database error when the atomic RPC fails', async () => {
  const repository = createSupabaseRepository({
    client: {
      async rpc() {
        return {
          data: null,
          error: { code: '23505', message: 'duplicate sequence' },
        };
      },
    },
  });

  await assert.rejects(
    () =>
      repository.replaceArticleAnalysis('article-1', {
        claims: [],
        dateInconsistencies: [],
        aiModelUsed: 'gemini-3.5-flash-lite',
      }),
    (err) => {
      assert.equal(err.statusCode, 409);
      assert.equal(err.code, 'DUPLICATE_RECORD');
      return true;
    }
  );
});
