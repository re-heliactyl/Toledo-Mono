// Client-side theme registry. Must stay in sync with Toledo/handlers/themes.js
// and the `[data-theme]` blocks in src/styles/themes.css. The inline boot script
// in index.html carries a copy of THEME_IDS to apply the cached theme pre-paint.

export const THEME_IDS = ['toledo', 'skyport'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME_ID: ThemeId = 'toledo';
export const THEME_STORAGE_KEY = 'toledo_theme';

// Web fonts a theme needs beyond the always-loaded ones, injected on demand.
const THEME_FONT_STYLESHEETS: Partial<Record<ThemeId, string>> = {
  skyport: 'https://fonts.bunny.net/css?family=inter:400,500,600,700&display=swap',
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value);
}

export function getCachedTheme(): ThemeId | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(value) ? value : null;
  } catch {
    return null;
  }
}

function ensureThemeFonts(themeId: ThemeId): void {
  const href = THEME_FONT_STYLESHEETS[themeId];
  if (!href) return;

  const id = `theme-font-${themeId}`;
  if (document.getElementById(id)) return;

  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

/**
 * Applies a theme to the document. Unknown ids fall back to the default so a
 * tampered localStorage value or API response can never inject arbitrary
 * attribute values.
 */
export function applyTheme(themeId: unknown): ThemeId {
  const safeId = isThemeId(themeId) ? themeId : DEFAULT_THEME_ID;
  const root = document.documentElement;

  if (root.dataset.theme !== safeId) {
    root.dataset.theme = safeId;
  }
  ensureThemeFonts(safeId);

  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeId);
  } catch {
    // Storage may be unavailable (private mode); the theme still applies.
  }

  return safeId;
}
