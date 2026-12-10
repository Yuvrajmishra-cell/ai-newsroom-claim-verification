import { z } from 'zod';
import {
  ARTICLE_STATUSES,
  CLAIM_TYPES,
  EDITORIAL_DECISIONS,
  SOURCE_CATEGORIES,
  SOURCE_STANCES,
  UPLOAD_LIMITS,
  VERIFICATION_STATUSES,
} from '../config/constants.js';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const httpUrlSchema = z
  .string()
  .trim()
  .url('Source URL must be a valid URL.')
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Source URL must use http:// or https:// protocol.' }
  );

const safeIdSchema = z
  .string()
  .trim()
  .min(1, 'Resource ID is required.')
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid resource identifier format.');

export const idParamSchema = z.object({
  id: safeIdSchema,
});

export const sourceParamsSchema = z.object({
  id: safeIdSchema,
  sourceId: safeIdSchema,
});

export const articleListQuerySchema = z.object({
  status: z.enum(ARTICLE_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createArticleBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters.')
    .max(240, 'Title cannot exceed 240 characters.'),
  byline_author: z.string().trim().min(2).max(120).optional(),
  section_beat: z.string().trim().min(2).max(80).default('General'),
  target_publish_date: z
    .string()
    .trim()
    .regex(isoDateRegex, 'target_publish_date must be YYYY-MM-DD.')
    .optional(),
  raw_text: z
    .string()
    .trim()
    .min(
      UPLOAD_LIMITS.MIN_ARTICLE_CHARS,
      `Article content must be at least ${UPLOAD_LIMITS.MIN_ARTICLE_CHARS} characters.`
    )
    .max(
      UPLOAD_LIMITS.MAX_ARTICLE_CHARS,
      `Article content cannot exceed ${UPLOAD_LIMITS.MAX_ARTICLE_CHARS} characters.`
    )
    .optional(),
});

export const updateArticleBodySchema = z
  .object({
    title: z.string().trim().min(5).max(240).optional(),
    byline_author: z.string().trim().min(2).max(120).optional(),
    section_beat: z.string().trim().min(2).max(80).optional(),
    target_publish_date: z.string().trim().regex(isoDateRegex).optional(),
    raw_text: z
      .string()
      .trim()
      .min(UPLOAD_LIMITS.MIN_ARTICLE_CHARS)
      .max(UPLOAD_LIMITS.MAX_ARTICLE_CHARS)
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable article field must be provided.',
  });

export const analyzeArticleBodySchema = z
  .object({
    replace_existing: z.boolean().default(false),
  })
  .default({ replace_existing: false });

export const claimsListQuerySchema = z.object({
  claim_type: z.enum(CLAIM_TYPES).optional(),
  verification_status: z.enum(VERIFICATION_STATUSES).optional(),
});

export const updateClaimBodySchema = z
  .object({
    claim_type: z.enum(CLAIM_TYPES).optional(),
    quote_speaker: z.string().trim().max(160).nullable().optional(),
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .refine((data) => data.claim_type !== undefined || data.quote_speaker !== undefined, {
    message: 'Provide claim_type or quote_speaker to update.',
  });

export const createClaimSourceBodySchema = z.object({
  source_url: httpUrlSchema,
  source_title: z.string().trim().min(2, 'Source title is required.').max(240),
  publisher_name: z.string().trim().min(2, 'Publisher name is required.').max(160),
  source_published_date: z
    .string()
    .trim()
    .regex(isoDateRegex, 'source_published_date must be YYYY-MM-DD.')
    .nullable()
    .optional(),
  stance: z.enum(SOURCE_STANCES),
  relevant_excerpt: z.string().trim().max(2000).nullable().optional(),
  quality_tier: z.coerce.number().int().min(1).max(4),
  source_category: z.enum(SOURCE_CATEGORIES),
  is_primary_source: z.boolean().default(false),
  is_independent: z.boolean().default(true),
  has_conflict_of_interest: z.boolean().default(false),
  rubric_score: z.coerce.number().int().min(0).max(100),
  rubric_breakdown: z
    .object({
      reliability: z.coerce.number().int().min(0).max(20),
      authority: z.coerce.number().int().min(0).max(20),
      relevance: z.coerce.number().int().min(0).max(20),
      publication_date: z.coerce.number().int().min(0).max(20),
      supporting_evidence: z.coerce.number().int().min(0).max(20),
    })
    .optional(),
  quality_notes: z.string().trim().max(1000).nullable().optional(),
});

export const updateClaimSourceBodySchema = createClaimSourceBodySchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one source field must be provided to update.',
  });

export const resolveDateInconsistencyBodySchema = z.object({
  resolution_status: z.enum(['open', 'confirmed_error', 'dismissed_contextual']),
  resolution_notes: z
    .string()
    .trim()
    .min(5, 'Resolution notes (at least 5 characters) are required.')
    .max(1000),
});

export const verifyClaimBodySchema = z.object({
  verification_status: z.enum(VERIFICATION_STATUSES),
  verification_notes: z.string().trim().max(2000).nullable().optional(),
});

export const articleDecisionBodySchema = z.object({
  decision: z.enum(EDITORIAL_DECISIONS),
  decision_notes: z
    .string()
    .trim()
    .min(10, 'Editorial decision notes must be at least 10 characters.')
    .max(2000),
});
