import { afterEach, describe, expect, it } from 'vitest';
import {
  ACCENT_STORAGE_KEY,
  applyAccentToDom,
  getAccentPreference,
  isAccentColor,
  setAccentPreference,
} from '@/lib/theme/theme';

describe('accent colour preferences', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
  });

  function setupDom() {
    const store = new Map<string, string>();
    const dataset: Record<string, string | undefined> = {};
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
    Object.defineProperty(globalThis, 'document', {
      value: {
        documentElement: { dataset },
      },
      configurable: true,
      writable: true,
    });
    return { store, dataset };
  }

  it('validates known accent colours', () => {
    expect(isAccentColor('forest')).toBe(true);
    expect(isAccentColor('ocean')).toBe(true);
    expect(isAccentColor('amber')).toBe(true);
    expect(isAccentColor('plum')).toBe(true);
    expect(isAccentColor('crimson')).toBe(true);
    expect(isAccentColor('slate')).toBe(true);
    expect(isAccentColor('neon-pink')).toBe(false);
    expect(isAccentColor(null)).toBe(false);
  });

  it('persists accent colour and clears attribute/key for default forest', () => {
    const { store, dataset } = setupDom();
    expect(getAccentPreference()).toBe('forest');

    setAccentPreference('ocean');
    expect(store.get(ACCENT_STORAGE_KEY)).toBe('ocean');
    expect(dataset.accent).toBe('ocean');
    expect(getAccentPreference()).toBe('ocean');

    setAccentPreference('forest');
    expect(store.has(ACCENT_STORAGE_KEY)).toBe(false);
    expect(dataset.accent).toBeUndefined();

    applyAccentToDom('plum');
    expect(dataset.accent).toBe('plum');
  });
});
