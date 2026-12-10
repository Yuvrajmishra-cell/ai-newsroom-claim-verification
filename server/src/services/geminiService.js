import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';

export const CLAIM_EXTRACTION_SYSTEM_INSTRUCTION = `You are a deterministic Newsroom Claim Extraction Engine. Your sole job is to decompose a draft news article into separate, individual claims for human fact-checkers to review.

STRICT EDITORIAL RULES — VIOLATION IS A CRITICAL FAILURE:
1. Extract separate, individual atomic claims. Never combine unrelated facts into one item.
2. Distinguish opinions from verifiable statements and direct quotations:
   - "verifiable_fact": An objective assertion about an event, statistic, date, quantity, entity, or causal claim testable against external records.
   - "opinion": A subjective value judgment, speculation, editorial characterization, or unquantified forecast.
   - "quotation": Only a span of direct speech or verbatim writing that is explicitly attributed to a speaker/source (for example, "We are ready," said the mayor) or is unmistakably presented as direct speech, such as a transcript.
   - When one sentence combines a reported reaction with a subjective characterization, split it into separate atomic claims. For example, "Some residents welcomed the announcement, describing it as a positive step towards improving access to education" should yield a verifiable attribution claim ("Some residents welcomed the announcement") and a separate opinion claim ("Residents described the announcement as a positive step towards improving access to education"). Do not classify the whole sentence only as an opinion.
   - Reported narration such as "The council announced that construction will begin" is a verifiable fact, not a quotation. Do not turn the narrator's words or an attribution phrase into quoted speech.
   - An outer pair of quotation marks enclosing an entire submitted article is a formatting wrapper; it does not turn all article narration into a quotation. Extract quotations only from clearly quoted spans inside the article.
   - If quotation marks are present but it is unclear whether words are direct speech or merely formatting, do not guess a speaker or quote; classify the underlying statement as a fact/opinion and flag the ambiguity in "potential_issues". If direct speech is clear but its speaker is unknown, keep the quotation with a null "quote_speaker" and flag the missing attribution.
3. Preserve only the exact direct-speech/verbatim span in "exact_quote" (character-for-character, including its original spelling, capitalization, and punctuation); never include surrounding attribution or narration. Set "exact_quote" to null when claim_type is not "quotation".
4. Extract all dates ("dates"), numerical figures ("numbers"), and named entities ("entities": people, organizations, locations, policies, monetary/statistical concepts) per claim.
5. Do NOT fact-check, verify, or assign any verification status (never mark anything Verified, True, False, or Unsupported).
6. Do NOT invent facts, sources, or fake URLs. Never claim external verification without actual evidence.
7. Flag ambiguous statements, vague attributions ("sources say", "officials claim" without naming), missing baseline timeframes, or internal contradictions in "potential_issues".
8. Identify potential date inconsistencies within the article (weekday-to-date mismatches, impossible calendar dates, genuine chronological contradictions, unanchored relative dates like "yesterday") in both claim "potential_issues" and "article_level_date_flags". A future planned event ("will begin", "is expected to start", "planned for March") is not a contradiction just because it falls after an announcement or target publish date. Flag a future date as past-tense only when the draft explicitly asserts that the event already happened before that date; do not infer this from date order alone. Distinguish an announcement date from the date of the planned event.
9. Set "needs_source" to true for verifiable facts and quotations, and false for pure non-empirical opinions.
10. Any "ai_triage_confidence" or "extraction_rationale" is strictly informational for human triage—never treat AI explanation as factual evidence.

Return ONLY valid JSON conforming strictly to the requested schema.`;

/**
 * Native JSON Schema passed to Gemini structured outputs (responseJsonSchema).
 * Intentionally excludes verification_status and sources.
 */
export const GEMINI_EXTRACTION_JSON_SCHEMA = {
  type: 'object',
  required: ['article_title', 'claims', 'article_level_date_flags'],
  additionalProperties: false,
  properties: {
    article_title: { type: 'string' },
    claims: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: [
          'sequence_number',
          'claim_text',
          'claim_type',
          'exact_quote',
          'quote_speaker',
          'dates',
          'numbers',
          'entities',
          'needs_source',
          'potential_issues',
          'ai_triage_confidence',
          'extraction_rationale',
        ],
        additionalProperties: false,
        properties: {
          sequence_number: { type: 'integer', minimum: 1 },
          claim_text: { type: 'string', minLength: 3 },
          claim_type: {
            type: 'string',
            enum: ['verifiable_fact', 'opinion', 'quotation'],
          },
          exact_quote: { type: ['string', 'null'] },
          quote_speaker: { type: ['string', 'null'] },
          dates: {
            type: 'array',
            items: {
              type: 'object',
              required: ['raw_text', 'normalized_date', 'precision_level', 'context_label'],
              additionalProperties: false,
              properties: {
                raw_text: { type: 'string' },
                normalized_date: { type: ['string', 'null'] },
                precision_level: {
                  type: 'string',
                  enum: ['day', 'month', 'year', 'quarter', 'relative', 'ambiguous'],
                },
                context_label: { type: 'string' },
              },
            },
          },
          numbers: {
            type: 'array',
            items: {
              type: 'object',
              required: ['raw_text', 'numeric_value', 'unit', 'metric_context'],
              additionalProperties: false,
              properties: {
                raw_text: { type: 'string' },
                numeric_value: { type: ['number', 'null'] },
                unit: { type: ['string', 'null'] },
                metric_context: { type: 'string' },
              },
            },
          },
          entities: {
            type: 'array',
            items: { type: 'string' },
          },
          needs_source: { type: 'boolean' },
          potential_issues: {
            type: 'array',
            items: { type: 'string' },
          },
          ai_triage_confidence: {
            type: 'number',
            minimum: 0,
            maximum: 1,
          },
          extraction_rationale: { type: 'string' },
        },
      },
    },
    article_level_date_flags: {
      type: 'array',
      items: {
        type: 'object',
        required: ['related_sequence_number', 'inconsistency_type', 'severity', 'description'],
        additionalProperties: false,
        properties: {
          related_sequence_number: { type: ['integer', 'null'] },
          inconsistency_type: {
            type: 'string',
            enum: [
              'impossible_calendar_date',
              'weekday_mismatch',
              'chronological_inversion',
              'future_event_past_tense',
              'unanchored_relative_date',
              'conflicting_dates_across_claims',
            ],
          },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          description: { type: 'string' },
        },
      },
    },
  },
};

const dateItemSchema = z.union([
  z.string().trim().min(1),
  z.object({
    raw_text: z.string().trim().min(1),
    normalized_date: z.string().nullable().optional().default(null),
    precision_level: z
      .enum(['day', 'month', 'year', 'quarter', 'relative', 'ambiguous'])
      .default('ambiguous'),
    context_label: z.string().optional().default('Extracted date mention'),
  }),
]);

const numberItemSchema = z.union([
  z.string().trim().min(1),
  z.object({
    raw_text: z.string().trim().min(1),
    numeric_value: z.number().nullable().optional().default(null),
    unit: z.string().nullable().optional().default(null),
    metric_context: z.string().optional().default('Extracted quantitative figure'),
  }),
]);

/**
 * Zod validator for Gemini JSON payloads.
 * Accepts extra informational keys only to strip/ignore unauthorized verification fields safely.
 */
export const geminiExtractionResponseSchema = z.object({
  article_title: z.string().optional().default(''),
  claims: z
    .array(
      z.object({
        sequence_number: z.number().int().min(1).optional(),
        claim_text: z.string().trim().min(3),
        claim_type: z.enum(['verifiable_fact', 'opinion', 'quotation']),
        exact_quote: z.string().nullable().optional().default(null),
        quote_speaker: z.string().nullable().optional().default(null),
        dates: z.array(dateItemSchema).optional().default([]),
        numbers: z.array(numberItemSchema).optional().default([]),
        entities: z.array(z.string().trim().min(1)).optional().default([]),
        needs_source: z.boolean().optional(),
        potential_issues: z.array(z.string().trim().min(1)).optional().default([]),
        ai_triage_confidence: z.number().min(0).max(1).nullable().optional().default(null),
        extraction_rationale: z.string().nullable().optional().default(null),
      })
    )
    .min(1, 'AI response must contain at least one extracted claim.'),
  article_level_date_flags: z
    .array(
      z.object({
        related_sequence_number: z.number().int().nullable().optional().default(null),
        inconsistency_type: z
          .enum([
            'impossible_calendar_date',
            'weekday_mismatch',
            'chronological_inversion',
            'future_event_past_tense',
            'unanchored_relative_date',
            'conflicting_dates_across_claims',
          ])
          .default('conflicting_dates_across_claims'),
        severity: z.enum(['high', 'medium', 'low']).default('medium'),
        description: z.string().trim().min(3),
      })
    )
    .optional()
    .default([]),
});

export const buildClaimExtractionPrompt = ({
  title,
  byline_author,
  target_publish_date,
  raw_text,
}) => {
  let weekdayLabel = 'Unknown';
  if (target_publish_date) {
    const parsed = new Date(`${target_publish_date}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) {
      weekdayLabel = parsed.toLocaleDateString('en-US', {
        weekday: 'long',
        timeZone: 'UTC',
      });
    }
  }

  return `ARTICLE METADATA:
- Title: ${title || 'Untitled Draft'}
- Byline: ${byline_author || 'Unknown'}
- Target Publish Date: ${target_publish_date || 'Unspecified'} (Day of Week: ${weekdayLabel})

ARTICLE DRAFT TEXT:
"""
${raw_text}
"""

Task:
Extract every separate, individual claim in sequential reading order. Do not combine unrelated facts. Classify each as "verifiable_fact", "opinion", or "quotation" using the strict direct-speech rules. Preserve only the exact quoted words in "exact_quote". Extract all dates, numbers, and named entities, flag ambiguous or potentially inconsistent information in "potential_issues", and list only genuine article-level temporal contradictions in "article_level_date_flags". A later date attached to a future plan is normal and must not be flagged solely because it is later than the announcement or target publish date.`;
};

const stripMarkdownCodeFences = (rawOutput) => {
  const trimmed = String(rawOutput || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
};

export const parseAndValidateGeminiOutput = (rawTextOutput) => {
  const cleaned = stripMarkdownCodeFences(rawTextOutput);
  if (!cleaned) {
    throw new AppError({
      statusCode: 502,
      code: 'AI_EMPTY_RESPONSE',
      message: 'Google Gemini returned an empty response.',
    });
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new AppError({
      statusCode: 502,
      code: 'AI_MALFORMED_JSON',
      message: 'Google Gemini returned malformed JSON that failed safety parsing.',
    });
  }

  const validation = geminiExtractionResponseSchema.safeParse(parsedJson);
  if (!validation.success) {
    throw new AppError({
      statusCode: 502,
      code: 'AI_SCHEMA_VALIDATION_FAILED',
      message: 'Google Gemini response did not match the required extraction schema.',
      details: validation.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  return validation.data;
};

const isQuotaOrRateLimitError = (err) => {
  const status = err?.status || err?.statusCode || err?.code;
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit')
  );
};

/**
 * Creates a backend-only Google Gemini extraction service with:
 * - Official @google/genai SDK & structured JSON outputs
 * - Request deduplication (in-flight coalescing + bounded SHA-256 TTL cache)
 * - Strict Zod validation & malformed JSON handling
 * - Free-tier rate-limit / quota protection
 */
export const createGeminiService = ({
  apiKey = env.geminiApiKey,
  model = env.geminiModel,
  cacheTtlMs = env.geminiCacheTtlMs,
  clientFactory = (key) => new GoogleGenAI({ apiKey: key }),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) => {
  const cache = new Map();
  const inFlight = new Map();
  const MAX_CACHE_ENTRIES = 50;

  const getCacheKey = ({ title, target_publish_date, raw_text }) => {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify({ model, title, target_publish_date, raw_text }))
      .digest('hex');
  };

  const setBoundedCache = (key, value) => {
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      cache.delete(oldestKey);
    }
    cache.set(key, {
      expiresAt: Date.now() + cacheTtlMs,
      value,
    });
  };

  const invokeWithSingleRetry = async (aiClient, promptText) => {
    const callModel = () =>
      aiClient.models.generateContent({
        model,
        contents: promptText,
        config: {
          systemInstruction: CLAIM_EXTRACTION_SYSTEM_INSTRUCTION,
          temperature: 0.1,
          topP: 0.9,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseJsonSchema: GEMINI_EXTRACTION_JSON_SCHEMA,
        },
      });

    try {
      return await callModel();
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        // One brief jittered backoff retry before returning clean 429
        await sleep(350);
        try {
          return await callModel();
        } catch (retryErr) {
          if (isQuotaOrRateLimitError(retryErr)) {
            throw new AppError({
              statusCode: 429,
              code: 'AI_QUOTA_EXCEEDED',
              message:
                'Google Gemini free-tier rate limit or quota reached. Please wait a moment before retrying.',
            });
          }
          throw retryErr;
        }
      }
      throw err;
    }
  };

  return {
    async extractClaims(articleInput) {
      if (!apiKey) {
        throw new AppError({
          statusCode: 503,
          code: 'AI_SERVICE_NOT_CONFIGURED',
          message:
            'Google Gemini API key is not configured. Set GEMINI_API_KEY in server/.env.',
        });
      }

      const cacheKey = getCacheKey(articleInput);
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return { ...cached.value, from_cache: true };
      }

      if (inFlight.has(cacheKey)) {
        return inFlight.get(cacheKey);
      }

      const executionPromise = (async () => {
        try {
          const aiClient = clientFactory(apiKey);
          const promptText = buildClaimExtractionPrompt(articleInput);
          const response = await invokeWithSingleRetry(aiClient, promptText);
          const rawTextOutput =
            typeof response?.text === 'function' ? response.text() : response?.text;

          const validated = parseAndValidateGeminiOutput(rawTextOutput);
          const result = {
            model,
            from_cache: false,
            ...validated,
          };

          setBoundedCache(cacheKey, result);
          return result;
        } catch (err) {
          if (err instanceof AppError) throw err;
          if (isQuotaOrRateLimitError(err)) {
            throw new AppError({
              statusCode: 429,
              code: 'AI_QUOTA_EXCEEDED',
              message:
                'Google Gemini free-tier rate limit or quota reached. Please wait before retrying.',
            });
          }
          throw new AppError({
            statusCode: 502,
            code: 'AI_UPSTREAM_ERROR',
            message: 'Google Gemini claim extraction request failed.',
          });
        } finally {
          inFlight.delete(cacheKey);
        }
      })();

      inFlight.set(cacheKey, executionPromise);
      return executionPromise;
    },
  };
};
