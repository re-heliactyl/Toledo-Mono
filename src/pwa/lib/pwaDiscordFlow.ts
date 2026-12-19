import { bufferToBase64Url, bytesToBase64Url } from '../encoding';
import { resolveAuthError } from '@/lib/authErrors';

const PWA_DISCORD_FLOW_KEY = 'pwa_discord_auth';
export const PWA_FLOW_TTL_MS = 10 * 60 * 1000;
// 5s polling stays within the backend 120 req / 15 min exchange limit over the 10-minute flow TTL.
export const PWA_POLL_INTERVAL_MS = 5000;

export interface PendingPwaDiscordFlow {
  codeVerifier: string;
  codeChallenge: string;
  pairingCode: string;
  createdAt: number;
  active: boolean;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isBackForwardNavigation(): boolean {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return false;
  }
  const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entries[0]?.type === 'back_forward';
}

export function shouldRestorePendingPwaFlow(
  flow: PendingPwaDiscordFlow | null,
  options: { ios: boolean; isBackForward: boolean; hasInitialError: boolean },
): boolean {
  if (!flow || !flow.active || options.hasInitialError) {
    return false;
  }
  // On Android / non-iOS browsers, pressing Back from same-tab Discord OAuth reloads
  // or restores the sign-in screen without an external handoff window open.
  if (!options.ios && options.isBackForward) {
    return false;
  }
  return true;
}

export function getHandoffSubtitle(ios: boolean): string {
  return ios
    ? 'Approve the Discord sign-in in the browser window, then tap Done to return here.'
    : 'Finish approving the Discord sign-in in your browser, then return here.';
}

export function formatPairingCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

function generatePairingCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

function generateCodeVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function createPwaDiscordFlow(): Promise<PendingPwaDiscordFlow | null> {
  if (typeof window === 'undefined' || !window.crypto?.getRandomValues || !window.crypto?.subtle) {
    return null;
  }
  const codeVerifier = generateCodeVerifier();
  const encoded = new TextEncoder().encode(codeVerifier);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  const codeChallenge = bufferToBase64Url(digest);
  return {
    codeVerifier,
    codeChallenge,
    pairingCode: generatePairingCode(),
    createdAt: Date.now(),
    active: false,
  };
}

export function readPendingPwaFlow(): PendingPwaDiscordFlow | null {
  try {
    const raw = sessionStorage.getItem(PWA_DISCORD_FLOW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPwaDiscordFlow>;
    if (
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.codeChallenge !== 'string' ||
      typeof parsed.pairingCode !== 'string' ||
      typeof parsed.createdAt !== 'number' ||
      Date.now() - parsed.createdAt > PWA_FLOW_TTL_MS
    ) {
      sessionStorage.removeItem(PWA_DISCORD_FLOW_KEY);
      return null;
    }
    return {
      codeVerifier: parsed.codeVerifier,
      codeChallenge: parsed.codeChallenge,
      pairingCode: parsed.pairingCode,
      createdAt: parsed.createdAt,
      active: parsed.active === true,
    };
  } catch {
    return null;
  }
}

export function writePendingPwaFlow(flow: PendingPwaDiscordFlow): void {
  try {
    sessionStorage.setItem(PWA_DISCORD_FLOW_KEY, JSON.stringify(flow));
  } catch {
    // Storage may be unavailable; in-memory state still handles active sheets.
  }
}

export function clearPendingPwaDiscordFlow(): void {
  try {
    sessionStorage.removeItem(PWA_DISCORD_FLOW_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function buildPwaDiscordLoginUrl(
  currentFlow: PendingPwaDiscordFlow | null,
  ios: boolean,
): string {
  if (!currentFlow) return '/auth/discord/login';
  const params = new URLSearchParams({
    pwa_challenge: currentFlow.codeChallenge,
    pwa_code: currentFlow.pairingCode,
    pwa_handoff: ios ? '1' : '0',
  });
  return `/auth/discord/login?${params.toString()}`;
}

export function consumeInitialPwaAuthError(godPackVpnAccess?: boolean): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');
  if (!error) return null;

  clearPendingPwaDiscordFlow();
  params.delete('error');
  const nextQuery = params.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  try {
    window.history.replaceState(null, '', nextUrl);
  } catch {
    // Ignore history API errors.
  }

  return resolveAuthError(error, { godPackVpnAccess })?.pwaMessage ?? null;
}
