import { describe, expect, it } from 'vitest';
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  getConsentPreferences,
  isStorageNoticeDismissed,
} from '@/lib/legal/consent';
import { FeedbackSubmissionSchema } from '@/lib/schemas/api';

describe('FeedbackSubmissionSchema', () => {
  it('accepts valid question feedback with context', () => {
    const res = FeedbackSubmissionSchema.safeParse({
      category: 'confusing_question',
      message: 'Option B and C seem almost identical for ATP synthase.',
      context: {
        page: '/quiz/abc',
        quizTitle: 'Cellular Respiration',
        questionText: 'Which enzyme synthesizes ATP?',
        questionType: 'single_choice',
        sourceLabel: 'biology.pdf, p. 4',
      },
    });
    expect(res.success).toBe(true);
  });

  it('rejects messages shorter than 5 characters or invalid category', () => {
    expect(
      FeedbackSubmissionSchema.safeParse({
        category: 'improvement',
        message: 'hi',
      }).success
    ).toBe(false);

    expect(
      FeedbackSubmissionSchema.safeParse({
        category: 'other',
        message: 'Valid length message here',
      }).success
    ).toBe(false);
  });
});

describe('consent preferences helper (SSR-safe)', () => {
  it('returns default necessary-only preferences outside browser', () => {
    const prefs = getConsentPreferences();
    expect(CONSENT_STORAGE_KEY).toBe('lektio_consent_v1');
    expect(CONSENT_CHANGE_EVENT).toBe('lektio:consent-change');
    expect(prefs).toEqual({
      version: CONSENT_VERSION,
      updatedAt: null,
      necessary: true,
      analytics: false,
      marketing: false,
    });
    expect(isStorageNoticeDismissed()).toBe(true);
  });
});
