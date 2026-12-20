import { afterEach, describe, expect, it } from 'vitest';
import {
  ONBOARDING_STORAGE_KEY,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  resetOnboardingCompleted,
} from '@/lib/onboarding/state';

describe('onboarding completion state', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  function mockStorage() {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      },
      configurable: true,
      writable: true,
    });
    return store;
  }

  it('tracks completion and reset in localStorage', () => {
    const store = mockStorage();
    expect(hasCompletedOnboarding()).toBe(false);

    markOnboardingCompleted();
    expect(store.get(ONBOARDING_STORAGE_KEY)).toBe('1');
    expect(hasCompletedOnboarding()).toBe(true);

    resetOnboardingCompleted();
    expect(hasCompletedOnboarding()).toBe(false);
  });
});
