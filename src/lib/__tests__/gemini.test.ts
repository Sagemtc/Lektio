import { describe, expect, it } from 'vitest';
import {
  AVAILABLE_GEMINI_MODELS,
  formatGeminiError,
  normalizeGeminiModel,
} from '@/lib/ai/gemini';
import { createDemoQuizSession } from '@/lib/demo/sample-data';
import { GenerateQuizRequestSchema } from '@/lib/schemas/api';

describe('Gemini model catalog, migration, and error formatting', () => {
  it('exposes current active models and excludes retired models', () => {
    expect(AVAILABLE_GEMINI_MODELS).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-4-carbon',
    ]);
    expect(AVAILABLE_GEMINI_MODELS).not.toContain('gemini-2.5-pro');
    expect(AVAILABLE_GEMINI_MODELS).not.toContain('gemini-3.5-flash');
  });

  it('maps retired legacy model IDs to active replacements and preserves custom IDs', () => {
    expect(normalizeGeminiModel('gemini-2.5-pro')).toBe('gemini-3.8-flash');
    expect(normalizeGeminiModel('gemini-2.5-flash')).toBe(
      'gemini-3.5-flash-lite'
    );
    expect(normalizeGeminiModel('gemini-3.5-flash')).toBe('gemini-3.8-flash');
    expect(normalizeGeminiModel('gemini-4-argon')).toBe('gemini-4-carbon');
    expect(normalizeGeminiModel('gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
    expect(normalizeGeminiModel('gemini-3.6-flash')).toBe('gemini-3.6-flash');
  });

  it('classifies Gemini API errors accurately without misblaming valid keys', () => {
    const notFound = formatGeminiError(
      new Error(
        JSON.stringify({
          error: {
            code: 404,
            status: 'NOT_FOUND',
            message: 'models/gemini-2.5-pro is not found for API version v1beta',
          },
        })
      )
    );
    expect(notFound).toContain('unavailable or has been retired');

    const freeTierZero = formatGeminiError(
      new Error(
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message:
              'Quota exceeded for metric free_tier_requests, limit: 0, model: gemini-4-neon',
          },
        })
      )
    );
    expect(freeTierZero).toContain('not available on the Free API tier');

    const transientRateLimit = formatGeminiError(
      new Error(
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'Rate limit exceeded. Please retry after 10s.',
          },
        })
      )
    );
    expect(transientRateLimit).toContain('Gemini API rate limit reached');

    const paidTierDenied = formatGeminiError(
      new Error(
        JSON.stringify({
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: 'Model requires an active billing account.',
          },
        })
      )
    );
    expect(paidTierDenied).toContain('does not have permission');
    expect(paidTierDenied).not.toContain('key is invalid');

    const badArg = formatGeminiError(
      new Error(
        JSON.stringify({
          error: {
            code: 400,
            status: 'INVALID_ARGUMENT',
            message: 'Unsupported generation parameter: temperature',
          },
        })
      )
    );
    expect(badArg).toBe('Unsupported generation parameter: temperature');

    const badKey = formatGeminiError(
      new Error(
        JSON.stringify({
          error: {
            code: 400,
            status: 'INVALID_ARGUMENT',
            message: 'API key not valid. Please pass a valid API key.',
          },
        })
      )
    );
    expect(badKey).toContain('authentication failed or key is invalid');
  });

  it('validates topic-only, document-only, and teacher-context quiz generation requests', () => {
    const basePayload = {
      collectionTitle: 'Quadratic Equations',
      questionCount: 6,
      difficulty: 'medium' as const,
      questionTypes: ['single_choice' as const, 'fill_in_blank' as const],
      mode: 'practice' as const,
      language: 'auto' as const,
    };

    // Neither documents nor studyPrompt -> rejected
    const missingBoth = GenerateQuizRequestSchema.safeParse({
      ...basePayload,
      documents: [],
      selectedDocumentIds: [],
    });
    expect(missingBoth.success).toBe(false);

    // Topic-only with optional teacherNotes -> accepted
    const topicWithTeacher = GenerateQuizRequestSchema.safeParse({
      ...basePayload,
      documents: [],
      selectedDocumentIds: [],
      studyPrompt: 'High-school Maths: quadratic equations and vertex form',
      teacherNotes: 'No calculator allowed; keep numbers clean.',
    });
    expect(topicWithTeacher.success).toBe(true);

    // Demo session for document-free topic returns Maths demo bank
    const demoTopicQuiz = createDemoQuizSession({
      collection: {
        id: 'col-topic-1',
        title: 'Quadratic Equations',
        studyPrompt: 'High-school Maths: quadratic equations',
        teacherNotes: 'No calculator allowed.',
        createdAt: '2026-12-14T00:00:00Z',
        updatedAt: '2026-12-14T00:00:00Z',
        documents: [],
        topics: ['Quadratic Equations'],
        isDemo: true,
      },
      questionCount: 5,
    });
    expect(demoTopicQuiz.questions.length).toBe(5);
    expect(demoTopicQuiz.questions[0].source.filename).toContain('Mathematics');
    expect(demoTopicQuiz.teacherNotes).toBe('No calculator allowed.');
  });
});
