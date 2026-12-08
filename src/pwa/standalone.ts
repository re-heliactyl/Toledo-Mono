/**
 * The installable app is a separate interface that only runs when the
 * dashboard is launched from the home screen (display-mode: standalone).
 * In a regular browser tab, the classic dashboard renders untouched.
 */

const PREVIEW_KEY = 'pwa_preview';

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

function readPreviewFlag(): boolean {
  try {
    const param = new URLSearchParams(window.location.search).get('app');
    if (param === '1') sessionStorage.setItem(PREVIEW_KEY, '1');
    if (param === '0') sessionStorage.removeItem(PREVIEW_KEY);
    return sessionStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as NavigatorWithStandalone).standalone === true;
  // `?app=1` previews the installed app in a normal tab (development and QA).
  return standalone || readPreviewFlag();
}
