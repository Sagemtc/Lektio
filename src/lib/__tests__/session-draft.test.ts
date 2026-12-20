import { afterEach, describe, expect, it } from 'vitest';
import {
  SESSION_DRAFT_STORAGE_KEY,
  clearDraftFromSessionStorage,
  createDefaultSessionDraft,
  hasActiveSessionDraft,
  loadDraftFromSessionStorage,
  saveDraftToSessionStorage,
} from '@/lib/session/draft';

describe('new session draft persistence', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  function mockWindowStorage() {
    const store = new Map<string, string>();
    const sessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    Object.defineProperty(globalThis, 'window', {
      value: { sessionStorage },
      configurable: true,
      writable: true,
    });
    return { store, sessionStorage };
  }

  it('creates an inactive default draft and detects modifications', () => {
    const base = createDefaultSessionDraft();
    expect(hasActiveSessionDraft(base)).toBe(false);

    expect(
      hasActiveSessionDraft({ ...base, collectionTitle: 'Midterm' })
    ).toBe(true);
    expect(hasActiveSessionDraft({ ...base, questionCount: 15 })).toBe(true);
    expect(hasActiveSessionDraft({ ...base, sourceMode: 'topic' })).toBe(true);
  });

  it('saves, loads, and clears draft cleanly in sessionStorage', () => {
    const { store } = mockWindowStorage();
    const draft = {
      ...createDefaultSessionDraft(),
      sourceMode: 'topic' as const,
      collectionTitle: 'Linear Algebra',
      studyPrompt: 'Eigenvalues and eigenvectors',
      difficulty: 'hard' as const,
      questionCount: 12,
      mode: 'exam' as const,
    };

    saveDraftToSessionStorage(draft);
    expect(store.has(SESSION_DRAFT_STORAGE_KEY)).toBe(true);

    const loaded = loadDraftFromSessionStorage();
    expect(loaded).not.toBeNull();
    expect(loaded?.collectionTitle).toBe('Linear Algebra');
    expect(loaded?.difficulty).toBe('hard');
    expect(loaded?.questionCount).toBe(12);
    expect(loaded?.mode).toBe('exam');

    clearDraftFromSessionStorage();
    expect(loadDraftFromSessionStorage()).toBeNull();
  });

  it('returns null safely on malformed JSON and removes empty drafts', () => {
    const { store } = mockWindowStorage();
    store.set(SESSION_DRAFT_STORAGE_KEY, '{not-valid-json');
    expect(loadDraftFromSessionStorage()).toBeNull();

    saveDraftToSessionStorage(createDefaultSessionDraft());
    expect(store.has(SESSION_DRAFT_STORAGE_KEY)).toBe(false);
  });
});
