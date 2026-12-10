import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClaimExtractionPrompt,
  CLAIM_EXTRACTION_SYSTEM_INSTRUCTION,
  createGeminiService,
  GEMINI_EXTRACTION_JSON_SCHEMA,
  parseAndValidateGeminiOutput,
} from '../src/services/geminiService.js';
import {
  detectDeterministicDateInconsistencies,
  sanitizeExtractedClaims,
} from '../src/utils/deterministicValidators.js';

const makeMockClient = (handler) => () => ({
  models: {
    generateContent: handler,
  },
});

test('Gemini service enforces missing API key check without leaking credentials', async () => {
  const svc = createGeminiService({ apiKey: '' });
  await assert.rejects(
    () =>
      svc.extractClaims({
        title: 'Sample',
        target_publish_date: '2026-12-05',
        raw_text: 'Sample article text with more than fifty characters for extraction testing.',
      }),
    (err) => {
      assert.equal(err.statusCode, 503);
      assert.equal(err.code, 'AI_SERVICE_NOT_CONFIGURED');
      return true;
    }
  );
});

test('Gemini service deduplicates repeated and concurrent requests to protect free-tier quota', async () => {
  let callCount = 0;
  const svc = createGeminiService({
    apiKey: 'test-only-dummy-key',
    model: 'gemini-3.5-flash-lite',
    clientFactory: makeMockClient(async (req) => {
      callCount += 1;
      assert.equal(req.model, 'gemini-3.5-flash-lite');
      assert.equal(req.config.responseMimeType, 'application/json');
      assert.equal(req.config.responseJsonSchema, GEMINI_EXTRACTION_JSON_SCHEMA);
      assert.ok(req.config.systemInstruction.includes('Preserve only the exact direct-speech/verbatim span'));

      return {
        text: JSON.stringify({
          article_title: 'Quota Deduplication Test',
          claims: [
            {
              sequence_number: 1,
              claim_text: 'The ministry allocated ₹200 crore in April 2026.',
              claim_type: 'verifiable_fact',
              exact_quote: null,
              quote_speaker: null,
              dates: ['April 2026'],
              numbers: ['₹200 crore'],
              entities: ['Ministry'],
              needs_source: true,
              potential_issues: [],
              ai_triage_confidence: 0.94,
              extraction_rationale: 'Contains specific allocation and date.',
            },
          ],
          article_level_date_flags: [],
        }),
      };
    }),
  });

  const payload = {
    title: 'Quota Deduplication Test',
    byline_author: 'Tester',
    target_publish_date: '2026-12-05',
    raw_text: 'The ministry allocated ₹200 crore in April 2026 for rural grid upgrades.',
  };

  // Concurrent calls coalesce into 1 upstream Gemini request
  const [r1, r2] = await Promise.all([svc.extractClaims(payload), svc.extractClaims(payload)]);
  assert.equal(callCount, 1);
  assert.equal(r1.claims.length, 1);
  assert.equal(r2.claims.length, 1);

  // Subsequent identical call hits TTL cache
  const r3 = await svc.extractClaims(payload);
  assert.equal(callCount, 1);
  assert.equal(r3.from_cache, true);
});

test('Gemini service handles malformed JSON, schema violations, and 429 quota limits', async () => {
  assert.throws(
    () => parseAndValidateGeminiOutput('{bad json'),
    (err) => err.statusCode === 502 && err.code === 'AI_MALFORMED_JSON'
  );

  assert.throws(
    () => parseAndValidateGeminiOutput(JSON.stringify({ article_title: 'Empty', claims: [] })),
    (err) => err.statusCode === 502 && err.code === 'AI_SCHEMA_VALIDATION_FAILED'
  );

  // Markdown-fenced JSON is parsed and validated safely
  const fenced = parseAndValidateGeminiOutput(
    '```json\n{"article_title":"Fenced","claims":[{"claim_text":"Solar output rose 10%.","claim_type":"verifiable_fact","exact_quote":null,"dates":[],"entities":[],"needs_source":true,"potential_issues":[]}]}\n```'
  );
  assert.equal(fenced.claims[0].claim_type, 'verifiable_fact');

  // 429 error retries once and returns clean 429 without leaking key
  let attempts = 0;
  const quotaSvc = createGeminiService({
    apiKey: 'secret-should-never-appear',
    sleep: async () => {},
    clientFactory: makeMockClient(async () => {
      attempts += 1;
      const err = new Error('429 RESOURCE_EXHAUSTED');
      err.status = 429;
      throw err;
    }),
  });

  await assert.rejects(
    () =>
      quotaSvc.extractClaims({
        title: 'Quota Test',
        target_publish_date: '2026-12-05',
        raw_text: 'Testing rate limit error handling when free-tier RPM is exhausted.',
      }),
    (err) => {
      assert.equal(attempts, 2);
      assert.equal(err.statusCode, 429);
      assert.equal(err.code, 'AI_QUOTA_EXCEEDED');
      assert.ok(!err.message.includes('secret-should-never-appear'));
      return true;
    }
  );
});

test('Gemini service maps network failures to a safe upstream error', async () => {
  const apiKey = 'secret-that-must-not-leak';
  const svc = createGeminiService({
    apiKey,
    clientFactory: makeMockClient(async () => {
      throw new Error(`socket hang up while using ${apiKey}`);
    }),
  });

  await assert.rejects(
    () =>
      svc.extractClaims({
        title: 'Network failure',
        target_publish_date: '2026-12-05',
        raw_text: 'This is a sufficiently long article sentence for network failure testing.',
      }),
    (err) => {
      assert.equal(err.statusCode, 502);
      assert.equal(err.code, 'AI_UPSTREAM_ERROR');
      assert.equal(err.message, 'Google Gemini claim extraction request failed.');
      assert.ok(!JSON.stringify(err).includes(apiKey));
      return true;
    }
  );
});

test('Gemini prompt and mocked responses separate narration from direct quotations', async () => {
  const wrappedNarrative =
    '"The Kalyan City Council announced that construction is expected to begin in March 2027. Residents welcomed the announcement."';
  const directSpeech = 'Mayor Rao said, "The library will open next year."';
  const ambiguousSpeech = '"The library will open next year."';
  const mockResponses = new Map([
    [wrappedNarrative, {
      article_title: 'Wrapped Narrative',
      claims: [
        {
          sequence_number: 1,
          claim_text: 'The Kalyan City Council announced that construction is expected to begin in March 2027.',
          claim_type: 'verifiable_fact',
          exact_quote: null,
          quote_speaker: null,
          dates: ['March 2027'],
          numbers: [],
          entities: ['Kalyan City Council'],
          needs_source: true,
          potential_issues: [],
        },
        {
          sequence_number: 2,
          claim_text: 'Residents welcomed the announcement.',
          claim_type: 'verifiable_fact',
          exact_quote: null,
          quote_speaker: null,
          dates: [],
          numbers: [],
          entities: [],
          needs_source: true,
          potential_issues: ['The residents are not individually identified.'],
        },
      ],
      article_level_date_flags: [],
    }],
    [directSpeech, {
      article_title: 'Attributed Speech',
      claims: [{
        sequence_number: 1,
        claim_text: 'Mayor Rao said, "The library will open next year."',
        claim_type: 'quotation',
        exact_quote: 'The library will open next year.',
        quote_speaker: 'Mayor Rao',
        dates: ['next year'],
        numbers: [],
        entities: ['Mayor Rao'],
        needs_source: true,
        potential_issues: [],
      }],
      article_level_date_flags: [],
    }],
    [ambiguousSpeech, {
      article_title: 'Unattributed Speech',
      claims: [{
        sequence_number: 1,
        claim_text: '"The library will open next year."',
        claim_type: 'quotation',
        exact_quote: 'The library will open next year.',
        quote_speaker: null,
        dates: ['next year'],
        numbers: [],
        entities: [],
        needs_source: true,
        potential_issues: ['The quotation has no identified speaker or source.'],
      }],
      article_level_date_flags: [],
    }],
  ]);

  assert.match(CLAIM_EXTRACTION_SYSTEM_INSTRUCTION, /outer pair of quotation marks.*formatting wrapper/i);
  assert.match(CLAIM_EXTRACTION_SYSTEM_INSTRUCTION, /do not guess a speaker or quote/i);
  assert.match(CLAIM_EXTRACTION_SYSTEM_INSTRUCTION, /missing attribution/i);

  const service = createGeminiService({
    apiKey: 'mock-key',
    clientFactory: makeMockClient(async (request) => {
      assert.match(request.config.systemInstruction, /formatting wrapper/i);
      const text = request.contents;
      const matched = [...mockResponses.keys()].find((article) => text.includes(article));
      return { text: JSON.stringify(mockResponses.get(matched)) };
    }),
  });

  const extract = async (raw_text) => service.extractClaims({
    title: 'Quote policy test',
    target_publish_date: '2026-12-06',
    raw_text,
  });
  const narrative = await extract(wrappedNarrative);
  const attributed = await extract(directSpeech);
  const ambiguous = await extract(ambiguousSpeech);

  assert.ok(narrative.claims.every((claim) => claim.claim_type !== 'quotation'));
  assert.equal(attributed.claims[0].exact_quote, 'The library will open next year.');
  assert.equal(attributed.claims[0].quote_speaker, 'Mayor Rao');
  assert.equal(ambiguous.claims[0].exact_quote, 'The library will open next year.');
  assert.equal(ambiguous.claims[0].quote_speaker, null);
  assert.match(ambiguous.claims[0].potential_issues[0], /no identified speaker/i);
});

test('future planned events are not chronological flags; explicit future-past claims are', async () => {
  const plannedText = 'The council announced construction is expected to begin on March 15, 2027.';
  const contradictoryText = 'The library opened on March 15, 2027.';
  const mockResponses = new Map([
    [plannedText, { article_title: 'Planned work', claims: [{
      sequence_number: 1,
      claim_text: plannedText,
      claim_type: 'verifiable_fact',
      exact_quote: null,
      quote_speaker: null,
      dates: ['March 15, 2027'],
      numbers: [],
      entities: ['the council'],
      needs_source: true,
      potential_issues: [],
    }], article_level_date_flags: [] }],
    [contradictoryText, { article_title: 'Past tense mismatch', claims: [{
      sequence_number: 1,
      claim_text: contradictoryText,
      claim_type: 'verifiable_fact',
      exact_quote: null,
      quote_speaker: null,
      dates: ['March 15, 2027'],
      numbers: [],
      entities: ['the library'],
      needs_source: true,
      potential_issues: ['The event date is after the target publish date despite past tense.'],
    }], article_level_date_flags: [{
      related_sequence_number: 1,
      inconsistency_type: 'future_event_past_tense',
      severity: 'medium',
      description: 'The article states that the event already happened, but gives a future date.',
    }] }],
  ]);
  const service = createGeminiService({
    apiKey: 'mock-key',
    clientFactory: makeMockClient(async (request) => {
      const article = [...mockResponses.keys()].find((text) => request.contents.includes(text));
      return { text: JSON.stringify(mockResponses.get(article)) };
    }),
  });

  for (const articleText of [plannedText, contradictoryText]) {
    const output = await service.extractClaims({
      title: 'Date context test',
      target_publish_date: '2026-12-06',
      raw_text: articleText,
    });
    const deterministicFlags = detectDeterministicDateInconsistencies(articleText, '2026-12-06');
    if (articleText === plannedText) {
      assert.equal(output.article_level_date_flags.length, 0);
      assert.equal(deterministicFlags.length, 0);
    } else {
      assert.equal(output.article_level_date_flags[0].inconsistency_type, 'future_event_past_tense');
      assert.ok(deterministicFlags.some((flag) => flag.inconsistency_type === 'future_event_past_tense'));
    }
  }
});

test('mocked extraction splits reported reactions from subjective judgments', async () => {
  const rawText =
    'Some residents welcomed the announcement, describing it as a positive step towards improving access to education.';
  const mockedResponse = {
    article_title: 'Library Announcement',
    claims: [
      {
        sequence_number: 1,
        claim_text: 'Some residents welcomed the announcement.',
        claim_type: 'verifiable_fact',
        exact_quote: null,
        quote_speaker: null,
        dates: [],
        numbers: [],
        entities: [],
        needs_source: true,
        potential_issues: ['The residents are not individually identified.'],
      },
      {
        sequence_number: 2,
        claim_text:
          'Residents described the announcement as a positive step towards improving access to education.',
        claim_type: 'opinion',
        exact_quote: null,
        quote_speaker: null,
        dates: [],
        numbers: [],
        entities: [],
        needs_source: false,
        potential_issues: [],
      },
    ],
    article_level_date_flags: [],
  };
  let requestCount = 0;
  const service = createGeminiService({
    apiKey: 'mock-key',
    clientFactory: makeMockClient(async (request) => {
      requestCount += 1;
      assert.match(request.config.systemInstruction, /split it into separate atomic claims/i);
      return { text: JSON.stringify(mockedResponse) };
    }),
  });

  const result = await service.extractClaims({
    title: 'Library Announcement',
    target_publish_date: '2026-12-06',
    raw_text: rawText,
  });
  const claims = sanitizeExtractedClaims(rawText, result.claims);

  assert.equal(requestCount, 1);
  assert.equal(claims.length, 2);
  assert.equal(claims[0].claim_type, 'verifiable_fact');
  assert.equal(claims[1].claim_type, 'opinion');
  assert.equal(claims[0].verification_status, 'Pending');
  assert.equal(claims[1].verification_status, 'Pending');
});

test('Test Scenario 1–6: Factual claims, opinions, exact quotations, dates/stats, ambiguity, and unrelated split', async () => {
  const scenarios = [
    {
      name: '1. Factual claims',
      rawText:
        'The Central Reserve Bank lowered the benchmark repo rate by 25 basis points to 6.25% on October 14, 2026.',
      mockResponse: {
        article_title: 'Central Bank Rate Cut',
        claims: [
          {
            sequence_number: 1,
            claim_text:
              'The Central Reserve Bank lowered the benchmark repo rate by 25 basis points to 6.25% on October 14, 2026.',
            claim_type: 'verifiable_fact',
            exact_quote: null,
            quote_speaker: null,
            dates: ['October 14, 2026'],
            numbers: ['25 basis points', '6.25%'],
            entities: ['Central Reserve Bank'],
            needs_source: true,
            potential_issues: [],
            ai_triage_confidence: 0.96,
            extraction_rationale: 'Verifiable central bank policy decision with figures.',
          },
        ],
        article_level_date_flags: [],
      },
      assertFn: (sanitized) => {
        assert.equal(sanitized.length, 1);
        assert.equal(sanitized[0].claim_type, 'verifiable_fact');
        assert.equal(sanitized[0].needs_source, true);
        assert.equal(sanitized[0].verification_status, 'Pending');
      },
    },
    {
      name: '2. Opinions',
      rawText:
        'Critics argue the municipal parking surcharge is short-sighted and unfair to outer-ring commuters.',
      mockResponse: {
        article_title: 'Parking Surcharge Debate',
        claims: [
          {
            sequence_number: 1,
            claim_text:
              'Critics argue the municipal parking surcharge is short-sighted and unfair to outer-ring commuters.',
            claim_type: 'opinion',
            exact_quote: null,
            quote_speaker: null,
            dates: [],
            numbers: [],
            entities: ['outer-ring commuters'],
            needs_source: false,
            potential_issues: ['"Critics" is unattributed; editor may request named sources.'],
            ai_triage_confidence: 0.91,
            extraction_rationale: 'Subjective value judgment ("short-sighted and unfair").',
          },
        ],
        article_level_date_flags: [],
      },
      assertFn: (sanitized) => {
        assert.equal(sanitized[0].claim_type, 'opinion');
        assert.equal(sanitized[0].needs_source, false);
        assert.equal(sanitized[0].verification_status, 'Pending');
      },
    },
    {
      name: '3. Direct quotations (verbatim preservation + drift check)',
      rawText:
        '"Our ports cleared 1.8 million containers without backlog this quarter," Shipping Minister Devika Sen told reporters.',
      mockResponse: {
        article_title: 'Port Throughput Briefing',
        claims: [
          {
            sequence_number: 1,
            claim_text:
              '"Our ports cleared 1.8 million containers without backlog this quarter," Shipping Minister Devika Sen told reporters.',
            claim_type: 'quotation',
            exact_quote: 'Our ports cleared 1.8 million containers without backlog this quarter,',
            quote_speaker: 'Devika Sen (Shipping Minister)',
            dates: ['this quarter'],
            numbers: ['1.8 million'],
            entities: ['Devika Sen'],
            needs_source: true,
            potential_issues: [],
            ai_triage_confidence: 0.98,
            extraction_rationale: 'Direct quotation with named speaker.',
          },
          {
            sequence_number: 2,
            claim_text: 'Drifted quote check',
            claim_type: 'quotation',
            exact_quote: 'Our ports cleared two million containers',
            quote_speaker: 'Devika Sen',
            dates: [],
            numbers: [],
            entities: [],
            needs_source: true,
            potential_issues: [],
            ai_triage_confidence: 0.7,
            extraction_rationale: 'Simulated quote drift for negative verification.',
          },
        ],
        article_level_date_flags: [],
      },
      assertFn: (sanitized) => {
        assert.equal(sanitized[0].claim_type, 'quotation');
        assert.equal(sanitized[0].quote_integrity_ok, true);
        assert.equal(sanitized[0].char_start, 1);
        assert.equal(sanitized[1].quote_integrity_ok, false);
        assert.ok(
          sanitized[1].potential_issues.some((i) => i.includes('verbatim'))
        );
      },
    },
    {
      name: '4. Dates and statistics + date inconsistency detection',
      rawText:
        'On Monday, December 5, 2026, exports rose 18.4% to $42.5 billion, reversing the decline noted on February 30, 2025.',
      mockResponse: {
        article_title: 'Export Figures Report',
        claims: [
          {
            sequence_number: 1,
            claim_text:
              'On Monday, December 5, 2026, exports rose 18.4% to $42.5 billion, reversing the decline noted on February 30, 2025.',
            claim_type: 'verifiable_fact',
            exact_quote: null,
            quote_speaker: null,
            dates: [
              {
                raw_text: 'Monday, December 5, 2026',
                normalized_date: '2026-12-05',
                precision_level: 'day',
                context_label: 'Report release date',
              },
              {
                raw_text: 'February 30, 2025',
                normalized_date: null,
                precision_level: 'day',
                context_label: 'Prior baseline date',
              },
            ],
            numbers: [
              { raw_text: '18.4%', numeric_value: 18.4, unit: 'percent', metric_context: 'Export growth' },
              { raw_text: '$42.5 billion', numeric_value: 42.5, unit: 'USD_billion', metric_context: 'Export value' },
            ],
            entities: ['USD'],
            needs_source: true,
            potential_issues: ['Weekday mismatch on Dec 5, 2026 and invalid Feb 30 date.'],
            ai_triage_confidence: 0.95,
            extraction_rationale: 'Quantitative export statistics and dates.',
          },
        ],
        article_level_date_flags: [],
      },
      assertFn: (sanitized, rawText) => {
        assert.equal(sanitized[0].dates.length, 2);
        assert.equal(sanitized[0].numbers.length, 2);
        const anomalies = detectDeterministicDateInconsistencies(rawText, '2026-12-05');
        assert.ok(anomalies.some((a) => a.inconsistency_type === 'weekday_mismatch'));
        assert.ok(anomalies.some((a) => a.inconsistency_type === 'impossible_calendar_date'));
      },
    },
    {
      name: '5. Ambiguous statements',
      rawText:
        'Senior officials indicated yesterday that significant funding might arrive soon for regional hospitals.',
      mockResponse: {
        article_title: 'Hospital Funding Rumor',
        claims: [
          {
            sequence_number: 1,
            claim_text:
              'Senior officials indicated yesterday that significant funding might arrive soon for regional hospitals.',
            claim_type: 'verifiable_fact',
            exact_quote: null,
            quote_speaker: null,
            dates: ['yesterday'],
            numbers: [],
            entities: ['regional hospitals'],
            needs_source: true,
            potential_issues: [
              'Unnamed "Senior officials" attribution.',
              'Vague quantity ("significant funding") and unanchored relative date ("yesterday").',
            ],
            ai_triage_confidence: 0.62,
            extraction_rationale: 'Ambiguous attribution and timeline.',
          },
        ],
        article_level_date_flags: [],
      },
      assertFn: (sanitized, rawText) => {
        assert.equal(sanitized[0].potential_issues.length, 2);
        assert.equal(sanitized[0].needs_source, true);
        const anomalies = detectDeterministicDateInconsistencies(rawText, '2026-12-05');
        assert.ok(anomalies.some((a) => a.inconsistency_type === 'unanchored_relative_date'));
      },
    },
    {
      name: '6. Multiple unrelated claims split atomically + tampered Verified stripped',
      rawText:
        'City Library added 12,000 digital books in November 2026, while Mayor Patel inaugurated a new 4 MW solar microgrid in Sector 9.',
      mockResponse: {
        article_title: 'Civic Updates',
        claims: [
          {
            sequence_number: 1,
            claim_text: 'City Library added 12,000 digital books in November 2026.',
            claim_type: 'verifiable_fact',
            exact_quote: null,
            quote_speaker: null,
            dates: ['November 2026'],
            numbers: ['12,000'],
            entities: ['City Library'],
            needs_source: true,
            potential_issues: [],
            ai_triage_confidence: 0.99,
            // Tampered truth attempt from untrusted response
            verification_status: 'Verified',
            sources: ['https://fabricated.example.com'],
            extraction_rationale: 'First independent civic event.',
          },
          {
            sequence_number: 2,
            claim_text: 'Mayor Patel inaugurated a new 4 MW solar microgrid in Sector 9.',
            claim_type: 'verifiable_fact',
            exact_quote: null,
            quote_speaker: null,
            dates: [],
            numbers: ['4 MW'],
            entities: ['Mayor Patel', 'Sector 9'],
            needs_source: true,
            potential_issues: [],
            ai_triage_confidence: 0.96,
            extraction_rationale: 'Second independent civic event.',
          },
        ],
        article_level_date_flags: [],
      },
      assertFn: (sanitized) => {
        assert.equal(sanitized.length, 2);
        assert.equal(sanitized[0].verification_status, 'Pending');
        assert.equal(sanitized[1].verification_status, 'Pending');
        assert.equal(sanitized[0].sources, undefined);
      },
    },
  ];

  for (const scenario of scenarios) {
    const svc = createGeminiService({
      apiKey: 'mock-key',
      clientFactory: makeMockClient(async () => ({
        text: JSON.stringify(scenario.mockResponse),
      })),
    });

    const prompt = buildClaimExtractionPrompt({
      title: scenario.mockResponse.article_title,
      byline_author: 'Staff Reporter',
      target_publish_date: '2026-12-05',
      raw_text: scenario.rawText,
    });
    assert.ok(prompt.includes(scenario.rawText));
    assert.ok(CLAIM_EXTRACTION_SYSTEM_INSTRUCTION.includes('Do NOT fact-check'));

    const extracted = await svc.extractClaims({
      title: scenario.mockResponse.article_title,
      target_publish_date: '2026-12-05',
      raw_text: scenario.rawText,
    });

    const sanitized = sanitizeExtractedClaims(scenario.rawText, extracted.claims);
    scenario.assertFn(sanitized, scenario.rawText);
  }
});
