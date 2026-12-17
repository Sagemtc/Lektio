export const CONSENT_STORAGE_KEY = 'lektio_consent_v1';
export const CONSENT_CHANGE_EVENT = 'lektio:consent-change';
export const CONSENT_VERSION = '1.0';

export function subscribeConsent(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
  };
}

export interface ConsentPreferences {
  version: string;
  updatedAt: string | null;
  necessary: true;
  analytics: boolean;
  marketing: boolean;
}

const DEFAULT_CONSENT: ConsentPreferences = {
  version: CONSENT_VERSION,
  updatedAt: null,
  necessary: true,
  analytics: false,
  marketing: false,
};

export function getConsentPreferences(): ConsentPreferences {
  if (typeof window === 'undefined') return DEFAULT_CONSENT;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return DEFAULT_CONSENT;
    const parsed = JSON.parse(raw) as Partial<ConsentPreferences>;
    return {
      version:
        typeof parsed.version === 'string' ? parsed.version : CONSENT_VERSION,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      necessary: true,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
    };
  } catch {
    return DEFAULT_CONSENT;
  }
}

export function saveConsentPreferences(input: {
  analytics: boolean;
  marketing: boolean;
}): ConsentPreferences {
  const next: ConsentPreferences = {
    version: CONSENT_VERSION,
    updatedAt: new Date().toISOString(),
    necessary: true,
    analytics: input.analytics,
    marketing: input.marketing,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function clearConsentPreferences(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
  } catch {
    // Ignore
  }
}

export function hasOptionalConsent(
  category: 'analytics' | 'marketing'
): boolean {
  const prefs = getConsentPreferences();
  return category === 'analytics' ? prefs.analytics : prefs.marketing;
}

export function dismissStorageNotice(): ConsentPreferences {
  return saveConsentPreferences({ analytics: false, marketing: false });
}

export function isStorageNoticeDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return Boolean(window.localStorage.getItem(CONSENT_STORAGE_KEY));
  } catch {
    return false;
  }
}
