import { useEffect, useState } from 'react';
import { isDntSuppressed, type AdFreeReason, type AdSlotConfig, type AdSlotKey, type AdsConfig } from '@/hooks/useAds';

export const FORBIDDEN_ROUTE_PREFIXES = [
  '/server/',
  '/auth',
  '/banned',
  '/wallet',
  '/billing',
  '/support',
  '/admin',
] as const;

// Keep srcdoc iframes opaque (never add allow-same-origin) so third-party ad scripts
// cannot touch parent DOM, cookies, or storage, while allowing ad click-through popups.
const OPAQUE_IFRAME_SANDBOX =
  'allow-scripts allow-popups allow-popups-to-escape-sandbox';
const CROSS_ORIGIN_IFRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';

export type AdSlotScriptStatus = 'loaded' | 'error';

type AdSlotScriptListener = (slot: AdSlotKey, status: AdSlotScriptStatus) => void;
type RemountListener = () => void;

const SLOT_BLOCKED_STORAGE_KEY = 'toledo_adblock_slot_blocked';

const scriptStatusListeners = new Set<AdSlotScriptListener>();
const remountListeners = new Set<RemountListener>();
const blockedSlots = new Set<AdSlotKey>();
const mountedProbedSlotCounts = new Map<AdSlotKey, number>();

function readPersistedSlotBlocked(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SLOT_BLOCKED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedSlotBlocked(blocked: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (blocked) {
      sessionStorage.setItem(SLOT_BLOCKED_STORAGE_KEY, '1');
    } else {
      sessionStorage.removeItem(SLOT_BLOCKED_STORAGE_KEY);
    }
  } catch {
    // Storage may be unavailable in restricted webviews.
  }
}

let slotBlockedInSession = readPersistedSlotBlocked();

function createProbeNonce(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function reportAdSlotScriptStatus(slot: AdSlotKey, status: AdSlotScriptStatus): void {
  if (status === 'error') {
    blockedSlots.add(slot);
    slotBlockedInSession = true;
    writePersistedSlotBlocked(true);
  } else {
    blockedSlots.delete(slot);
    if (blockedSlots.size === 0) {
      slotBlockedInSession = false;
      writePersistedSlotBlocked(false);
    }
  }
  for (const listener of scriptStatusListeners) {
    listener(slot, status);
  }
}

export function hasActiveOrPersistedSlotBlock(): boolean {
  return slotBlockedInSession || blockedSlots.size > 0;
}

export function clearPersistedSlotBlock(): void {
  slotBlockedInSession = false;
  writePersistedSlotBlocked(false);
}

export function registerMountedProbedAdSlot(slot: AdSlotKey): () => void {
  mountedProbedSlotCounts.set(slot, (mountedProbedSlotCounts.get(slot) ?? 0) + 1);
  return () => {
    const next = (mountedProbedSlotCounts.get(slot) ?? 1) - 1;
    if (next <= 0) {
      mountedProbedSlotCounts.delete(slot);
    } else {
      mountedProbedSlotCounts.set(slot, next);
    }
  };
}

export function getMountedProbedAdSlots(): AdSlotKey[] {
  return [...mountedProbedSlotCounts.keys()];
}

export function subscribeAdSlotScriptStatus(listener: AdSlotScriptListener): () => void {
  scriptStatusListeners.add(listener);
  return () => {
    scriptStatusListeners.delete(listener);
  };
}

export function getBlockedAdSlots(): AdSlotKey[] {
  return [...blockedSlots];
}

export function clearBlockedAdSlots(): void {
  blockedSlots.clear();
}

export function triggerAdSlotRemount(): void {
  clearBlockedAdSlots();
  for (const listener of remountListeners) {
    listener();
  }
}

export function useAdSlotRemountVersion(): number {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onRemount = () => setVersion((prev) => prev + 1);
    remountListeners.add(onRemount);
    return () => {
      remountListeners.delete(onRemount);
    };
  }, []);

  return version;
}

export const AD_FREE_REASON_LABELS: Record<Exclude<AdFreeReason, null>, string> = {
  god_pack: 'God Pack',
  upgraded_pack: 'Upgraded Pack',
  auto_renew: 'Auto Renew',
  role: 'Staff / Admin',
  manual: 'VIP Exemption',
};

export function formatExemptionUpgradeCta(exemptions?: AdsConfig['exemptions']): string | null {
  if (!exemptions) {
    return null;
  }

  const normalizedPacks = new Set(
    (exemptions.exemptPacks ?? []).map((pack) => pack.trim().toLowerCase()),
  );
  const packLabels: string[] = [];
  if (normalizedPacks.has('god_pack')) {
    packLabels.push('God Pack');
  }
  if (normalizedPacks.has('upgraded_pack')) {
    packLabels.push('Upgraded Pack');
  }
  const autoRenewEnabled = Boolean(
    exemptions.exemptAutoRenew || normalizedPacks.has('auto_renew'),
  );

  if (packLabels.length === 0 && !autoRenewEnabled) {
    return null;
  }

  if (packLabels.length === 0) {
    return 'Enable Auto Renew to go ad-free';
  }

  if (packLabels.length === 1 && !autoRenewEnabled) {
    return `Upgrade to ${packLabels[0]} to go ad-free`;
  }

  if (packLabels.length === 1 && autoRenewEnabled) {
    return `${packLabels[0]} or Auto Renew — go ad-free`;
  }

  const joinedPacks = packLabels.join(', ');
  if (autoRenewEnabled) {
    return `Go ad-free: ${joinedPacks}, or Auto Renew`;
  }
  return `Go ad-free: ${packLabels[0]} or ${packLabels[1]}`;
}

export function isForbiddenAdPath(pathname: string): boolean {
  return FORBIDDEN_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
}

export function useMediaMatches(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

export function isSafeScriptUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function resolveCrossOriginFrameUrl(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return null;
    }
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function escapeInlineScriptJson(value: unknown): string {
  return (JSON.stringify(value) ?? 'null')
    .replace(/&/g, '\\u0026')
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface AdScriptProbeOptions {
  slot: AdSlotKey;
  nonce: string;
}

function buildProbeReporterScript(probe?: AdScriptProbeOptions): string {
  if (!probe) return '';
  const payloadBase = escapeInlineScriptJson({
    type: 'toledo:ad-script-status',
    nonce: probe.nonce,
    slot: probe.slot,
  });
  return `<script>function __tr(s){try{var m=${payloadBase};m.status=s;window.parent.postMessage(m,'*');}catch(e){}}</script>`;
}

export function buildBannerSrcDoc(
  scriptUrl: string,
  atOptionsKey: string,
  width: number,
  height: number,
  probe?: AdScriptProbeOptions,
): string {
  const atOptions = escapeInlineScriptJson({
    key: atOptionsKey,
    format: 'iframe',
    height,
    width,
    params: {},
  });
  const safeScriptUrl = escapeHtmlAttribute(scriptUrl);
  const probeScript = buildProbeReporterScript(probe);
  const probeAttrs = probe
    ? ` onload="__tr('loaded')" onerror="__tr('error')"`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;padding:0;width:100%;max-width:100%;background:transparent;overflow:hidden;display:flex;align-items:center;justify-content:center;}</style>${probeScript}</head><body><script>window.atOptions=${atOptions};</script><script src="${safeScriptUrl}"${probeAttrs}></script></body></html>`;
}

export function buildNativeSrcDoc(
  containerId: string,
  scriptUrl: string,
  probe?: AdScriptProbeOptions,
): string {
  const safeContainerId = escapeHtmlAttribute(containerId);
  const safeScriptUrl = escapeHtmlAttribute(scriptUrl);
  const probeScript = buildProbeReporterScript(probe);
  const probeAttrs = probe
    ? ` onload="__tr('loaded')" onerror="__tr('error')"`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;padding:0;width:100%;max-width:100%;background:transparent;overflow:hidden;}</style>${probeScript}</head><body><div id="${safeContainerId}"></div><script src="${safeScriptUrl}"${probeAttrs}></script></body></html>`;
}

export function buildBannerFrameUrl(
  frameOriginUrl: string,
  scriptUrl: string,
  atOptionsKey: string,
  width: number,
  height: number,
): string {
  const url = new URL(frameOriginUrl);
  url.searchParams.set('type', 'banner');
  url.searchParams.set('src', scriptUrl);
  url.searchParams.set('key', atOptionsKey);
  url.searchParams.set('w', String(width));
  url.searchParams.set('h', String(height));
  return url.toString();
}

export function buildNativeFrameUrl(
  frameOriginUrl: string,
  containerId: string,
  scriptUrl: string,
): string {
  const url = new URL(frameOriginUrl);
  url.searchParams.set('type', 'native');
  url.searchParams.set('src', scriptUrl);
  url.searchParams.set('container', containerId);
  return url.toString();
}

export function mountSandboxedIframe(
  container: HTMLDivElement,
  options: {
    title: string;
    frameUrl: string | undefined;
    crossOriginSrc: string;
    srcDoc: string;
    width?: number;
    height?: number;
    nativeHeight?: number;
    probe?: AdScriptProbeOptions;
  },
): () => void {
  const iframe = document.createElement('iframe');
  iframe.title = options.title;
  iframe.style.border = '0';
  iframe.style.overflow = 'hidden';
  iframe.style.display = 'block';
  iframe.style.background = 'transparent';

  if (options.width !== undefined && options.height !== undefined) {
    iframe.width = String(options.width);
    iframe.height = String(options.height);
    iframe.setAttribute('scrolling', 'no');
    iframe.setAttribute('frameborder', '0');
    iframe.style.width = `${options.width}px`;
    iframe.style.height = `${options.height}px`;
    iframe.style.maxWidth = '100%';
  } else {
    iframe.style.width = '100%';
    iframe.style.height = `${options.nativeHeight ?? 120}px`;
  }

  let cleanupMessageListener: (() => void) | undefined;
  const crossOriginFrameUrl = resolveCrossOriginFrameUrl(options.frameUrl);
  if (crossOriginFrameUrl) {
    // When a dedicated cookie-free HTTPS origin is configured (e.g. ads.example.com),
    // cross-origin Same-Origin Policy keeps Toledo isolated while allowing ad scripts
    // to use their own origin and nested iframes.
    iframe.setAttribute('sandbox', CROSS_ORIGIN_IFRAME_SANDBOX);
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.src = options.crossOriginSrc;
  } else {
    // Default fallback: opaque-origin srcdoc sandbox prevents third-party scripts
    // from touching parent DOM/cookies/storage. Send origin-only referrer so ad
    // networks validate the publisher domain without receiving paths or query tokens.
    iframe.setAttribute('sandbox', OPAQUE_IFRAME_SANDBOX);
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.srcdoc = options.srcDoc;

    if (options.probe && typeof window !== 'undefined') {
      const { slot, nonce } = options.probe;
      const unregisterMountedSlot = registerMountedProbedAdSlot(slot);
      const onMessage = (event: MessageEvent) => {
        if (event.source !== iframe.contentWindow) return;
        const data: unknown = event.data;
        if (!data || typeof data !== 'object') return;
        const payload = data as {
          type?: unknown;
          nonce?: unknown;
          slot?: unknown;
          status?: unknown;
        };
        if (
          payload.type !== 'toledo:ad-script-status' ||
          payload.nonce !== nonce ||
          payload.slot !== slot
        ) {
          return;
        }
        if (payload.status === 'loaded' || payload.status === 'error') {
          reportAdSlotScriptStatus(slot, payload.status);
        }
      };
      window.addEventListener('message', onMessage);
      cleanupMessageListener = () => {
        unregisterMountedSlot();
        window.removeEventListener('message', onMessage);
      };
    }
  }

  container.appendChild(iframe);
  return () => {
    cleanupMessageListener?.();
    container.innerHTML = '';
  };
}

export interface AdSlotViewState {
  slot: AdSlotKey;
  slotConfig: AdSlotConfig | undefined;
  shouldRender: boolean;
  isBanner: boolean;
  activeWidth: number;
  activeHeight: number;
  reservedMinHeight: number;
  canLoadScript: boolean;
  labelText: string;
}

export function computeAdSlotView(params: {
  adsConfig: AdsConfig | undefined;
  slot: AdSlotKey;
  pathname: string;
  isTabHidden: boolean;
  isMobile: boolean;
  isXlDesktop: boolean;
  requirePwaEnabled?: boolean;
}): AdSlotViewState {
  const { adsConfig, slot, pathname, isTabHidden, isMobile, isXlDesktop, requirePwaEnabled } = params;
  const slotConfig = adsConfig?.adsterra?.slots?.[slot];
  const dntSuppressed = isDntSuppressed(adsConfig);
  const pwaAllowed = !requirePwaEnabled || Boolean(adsConfig?.enabledOnPwa);
  const isAllowedRoute = !isForbiddenAdPath(pathname);

  const shouldRender = Boolean(
    isAllowedRoute &&
      pwaAllowed &&
      adsConfig &&
      adsConfig.enabled &&
      !adsConfig.adFree &&
      !dntSuppressed &&
      adsConfig.adsterra?.enabled &&
      slotConfig &&
      slotConfig.enabled &&
      (slotConfig.type === 'banner'
        ? Boolean(slotConfig.atOptionsKey)
        : Boolean(slotConfig.containerId)) &&
      isSafeScriptUrl(slotConfig.scriptUrl) &&
      (!slotConfig.desktopOnly || isXlDesktop),
  );

  const isBanner = slotConfig?.type === 'banner';
  const activeWidth = isBanner
    ? isMobile && (slotConfig?.mobileWidth ?? 0) > 0
      ? slotConfig!.mobileWidth
      : slotConfig?.width || 728
    : 0;
  const activeHeight = isBanner
    ? isMobile && (slotConfig?.mobileHeight ?? 0) > 0
      ? slotConfig!.mobileHeight
      : slotConfig?.height || 90
    : 0;
  const reservedMinHeight = isBanner
    ? Math.max(activeHeight, slotConfig?.minHeightPx ?? 0)
    : slotConfig?.minHeightPx ?? 120;

  const pauseWhenHidden = adsConfig?.adsterra?.pauseWhenTabHidden !== false;
  const canLoadScript = shouldRender && !(pauseWhenHidden && isTabHidden);

  return {
    slot,
    slotConfig,
    shouldRender,
    isBanner,
    activeWidth,
    activeHeight,
    reservedMinHeight,
    canLoadScript,
    labelText: adsConfig?.labelText || 'Sponsored',
  };
}

export function mountAdSlotIframe(
  container: HTMLDivElement,
  view: AdSlotViewState,
  frameUrl: string | undefined,
): (() => void) | undefined {
  const { slotConfig, labelText, activeWidth, activeHeight, reservedMinHeight } = view;
  if (!slotConfig) return undefined;

  container.innerHTML = '';
  const frameOriginUrl = resolveCrossOriginFrameUrl(frameUrl) ?? '';
  const probe: AdScriptProbeOptions | undefined = frameOriginUrl
    ? undefined
    : { slot: view.slot, nonce: createProbeNonce() };

  if (slotConfig.type === 'banner') {
    // Isolate window.atOptions inside a dedicated iframe so multiple banner units
    // and SPA route transitions never collide on global window.atOptions.
    return mountSandboxedIframe(container, {
      title: labelText,
      frameUrl,
      crossOriginSrc: frameOriginUrl
        ? buildBannerFrameUrl(
            frameOriginUrl,
            slotConfig.scriptUrl,
            slotConfig.atOptionsKey,
            activeWidth,
            activeHeight,
          )
        : '',
      srcDoc: buildBannerSrcDoc(
        slotConfig.scriptUrl,
        slotConfig.atOptionsKey,
        activeWidth,
        activeHeight,
        probe,
      ),
      width: activeWidth,
      height: activeHeight,
      probe,
    });
  }

  return mountSandboxedIframe(container, {
    title: labelText,
    frameUrl,
    crossOriginSrc: frameOriginUrl
      ? buildNativeFrameUrl(frameOriginUrl, slotConfig.containerId, slotConfig.scriptUrl)
      : '',
    srcDoc: buildNativeSrcDoc(slotConfig.containerId, slotConfig.scriptUrl, probe),
    nativeHeight: reservedMinHeight,
    probe,
  });
}
