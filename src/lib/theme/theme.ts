export const THEME_STORAGE_KEY = 'lektio_theme';
export const ACCENT_STORAGE_KEY = 'lektio_accent';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const ACCENT_COLORS = [
  'forest',
  'ocean',
  'amber',
  'plum',
  'crimson',
  'slate',
] as const;

export type AccentColor = (typeof ACCENT_COLORS)[number];

export const ACCENT_SWATCHES: Record<
  AccentColor,
  { light: string; dark: string }
> = {
  forest: { light: '#1B4D3E', dark: '#266A54' },
  ocean: { light: '#1D4E7A', dark: '#2B6CA3' },
  amber: { light: '#9A4B16', dark: '#B85D1F' },
  plum: { light: '#5C3478', dark: '#77469B' },
  crimson: { light: '#8F273B', dark: '#AE354C' },
  slate: { light: '#2F3237', dark: '#4B5058' },
};

export function isAccentColor(val: unknown): val is AccentColor {
  return (
    typeof val === 'string' &&
    (ACCENT_COLORS as readonly string[]).includes(val)
  );
}

export function getThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
    return 'system';
  } catch {
    return 'system';
  }
}

export function applyThemeToDom(pref: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (pref === 'light' || pref === 'dark') {
    if (meta) meta.setAttribute('content', pref);
    document.documentElement.dataset.theme = pref;
  } else {
    if (meta) meta.setAttribute('content', 'light dark');
    delete document.documentElement.dataset.theme;
  }
}

export function setThemePreference(pref: ThemePreference): void {
  if (typeof window !== 'undefined') {
    try {
      if (pref === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, pref);
      }
    } catch {
      // Ignore storage errors
    }
  }
  applyThemeToDom(pref);
}

export function getAccentPreference(): AccentColor {
  if (typeof window === 'undefined') return 'forest';
  try {
    const val = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    return isAccentColor(val) ? val : 'forest';
  } catch {
    return 'forest';
  }
}

export function applyAccentToDom(accent: AccentColor): void {
  if (typeof document === 'undefined') return;
  if (accent === 'forest') {
    delete document.documentElement.dataset.accent;
  } else {
    document.documentElement.dataset.accent = accent;
  }
}

export function setAccentPreference(accent: AccentColor): void {
  if (typeof window !== 'undefined') {
    try {
      if (accent === 'forest') {
        window.localStorage.removeItem(ACCENT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
      }
    } catch {
      // Ignore storage errors
    }
  }
  applyAccentToDom(accent);
}

export function resolveTheme(
  pref: ThemePreference,
  systemDark: boolean
): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') return pref;
  return systemDark ? 'dark' : 'light';
}
