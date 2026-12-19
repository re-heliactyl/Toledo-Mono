import { useCallback, useEffect, useRef, useState } from 'react';
import { isDntSuppressed, type AdsConfig } from '@/hooks/useAds';
import {
  getBlockedAdSlots,
  subscribeAdSlotScriptStatus,
  triggerAdSlotRemount,
} from '@/components/ads/adSlotShared';

export interface AdBlockRecheckOptions {
  /** True when initiated by a user action (clears stale slot errors and remounts errored iframes). */
  manual?: boolean;
}

export interface AdBlockDetectorState {
  adBlockDetected: boolean;
  checked: boolean;
  isChecking: boolean;
  recheck: (options?: AdBlockRecheckOptions) => Promise<boolean>;
}

type NetworkProbeOutcome = 'ok' | 'blocked' | 'timeout';

const BAIT_CLASS_NAMES =
  'adsbox ad-banner pub_300x250 textads banner-ads ad-unit adsbygoogle ad-slot sponsored-ad';

const NETWORK_PROBE_TIMEOUT_MS = 8000;
const NETWORK_PROBE_RETRY_DELAY_MS = 350;
const MAX_PROBE_URLS = 3;

function shouldShortCircuit(adsConfig: AdsConfig | null | undefined): boolean {
  if (!adsConfig) return true;
  if (!adsConfig.enabled) return true;
  if (!adsConfig.antiAdblock?.enabled) return true;
  if (adsConfig.adFree === true) return true;
  if (isDntSuppressed(adsConfig)) return true;
  return false;
}

function getProbeUrls(adsConfig: AdsConfig): string[] {
  if (!adsConfig.adsterra?.enabled) return [];
  const seen = new Set<string>();
  const urls: string[] = [];

  const pushSafeExternalUrl = (raw: string | undefined) => {
    if (!raw || urls.length >= MAX_PROBE_URLS) return;
    const normalized = raw.trim().startsWith('//') ? `https:${raw.trim()}` : raw.trim();
    if (!normalized) return;
    try {
      const parsed = new URL(normalized);
      if (
        parsed.protocol !== 'https:' ||
        parsed.username ||
        parsed.password ||
        (typeof window !== 'undefined' && parsed.origin === window.location.origin)
      ) {
        return;
      }
      const key = parsed.toString();
      if (!seen.has(key)) {
        seen.add(key);
        urls.push(key);
      }
    } catch {
      // Ignore malformed optional URLs.
    }
  };

  const slotEntries = Object.entries(adsConfig.adsterra.slots ?? {});
  const preferredOrder = [
    'afk_banner',
    'afk_native',
    'dashboard_store_bottom',
    'vitrine_footer',
    'sidebar_desktop',
  ];
  slotEntries.sort(([a], [b]) => {
    const rankA = preferredOrder.indexOf(a);
    const rankB = preferredOrder.indexOf(b);
    if (rankA === -1 && rankB === -1) return 0;
    if (rankA === -1) return 1;
    if (rankB === -1) return -1;
    return rankA - rankB;
  });

  for (const [, slot] of slotEntries) {
    if (slot?.enabled && slot.scriptUrl) {
      pushSafeExternalUrl(slot.scriptUrl);
    }
  }
  pushSafeExternalUrl(adsConfig.adsterra.frameUrl);
  return urls;
}

async function isOriginReachable(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    const originPing = await fetch('/api/v5/settings', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
    });
    return originPing.ok;
  } catch {
    return false;
  }
}

async function runDomBaitProbe(): Promise<boolean> {
  if (typeof document === 'undefined' || !document.body) return false;

  const bait = document.createElement('div');
  bait.className = BAIT_CLASS_NAMES;
  bait.setAttribute('aria-hidden', 'true');
  bait.style.position = 'absolute';
  bait.style.left = '-9999px';
  bait.style.top = '0px';
  bait.style.width = '300px';
  bait.style.height = '250px';
  bait.style.pointerEvents = 'none';
  bait.style.opacity = '0.01';
  bait.textContent = '\u00a0';

  document.body.appendChild(bait);
  try {
    // Wait two frames so Safari/AdGuard cosmetic stylesheets apply before measuring.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const computed = window.getComputedStyle(bait);
    const rect = bait.getBoundingClientRect();
    return (
      computed.display === 'none' ||
      computed.visibility === 'hidden' ||
      bait.offsetHeight === 0 ||
      bait.clientHeight === 0 ||
      rect.height === 0
    );
  } finally {
    bait.remove();
  }
}

async function runSingleFetchProbe(url: string): Promise<NetworkProbeOutcome> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'timeout';
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), NETWORK_PROBE_TIMEOUT_MS);
  try {
    // Use GET instead of HEAD because ad CDNs (e.g. Adsterra) may reject HEAD with 405.
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return 'ok';
  } catch {
    // A timeout on a slow mobile connection or ad CDN hiccup is not evidence of an ad blocker.
    if (controller.signal.aborted) {
      return 'timeout';
    }
    return 'blocked';
  } finally {
    window.clearTimeout(timeout);
  }
}

async function runNetworkProbe(scriptUrl: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  const normalizedUrl = scriptUrl.startsWith('//') ? `https:${scriptUrl}` : scriptUrl;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch {
    return false;
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) return false;

  const firstAttempt = await runSingleFetchProbe(parsedUrl.toString());
  if (firstAttempt !== 'blocked') {
    return false;
  }

  // Retry once after a short delay so transient iOS/mobile socket resets do not trigger false positives.
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, NETWORK_PROBE_RETRY_DELAY_MS);
  });

  const secondAttempt = await runSingleFetchProbe(parsedUrl.toString());
  if (secondAttempt !== 'blocked') {
    return false;
  }

  return isOriginReachable();
}

/**
 * Multi-signal Anti-AdBlock hook:
 * 1. DOM cosmetic bait (CSS content blockers)
 * 2. Retried external script `fetch` probe (DNS/VPN blockers; ignores timeouts)
 * 3. Visible ad iframe `<script onerror>` signal (iOS Safari `$script`-only blockers)
 * Short-circuits immediately with `adBlockDetected: false` when Anti-AdBlock is
 * disabled or the user has an active `adFree` exemption.
 */
export function useAdBlockDetector(
  adsConfig: AdsConfig | null | undefined,
): AdBlockDetectorState {
  const shortCircuit = shouldShortCircuit(adsConfig);
  const [adBlockDetected, setAdBlockDetected] = useState(false);
  const [checked, setChecked] = useState(() => shortCircuit);
  const wasShortCircuitRef = useRef(shortCircuit);
  const [isChecking, setIsChecking] = useState(false);
  const activeProbeRef = useRef<Promise<boolean> | null>(null);
  const probeEpochRef = useRef(0);
  const mountedRef = useRef(true);
  const adsConfigRef = useRef(adsConfig);
  adsConfigRef.current = adsConfig;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const recheck = useCallback(async (options?: AdBlockRecheckOptions): Promise<boolean> => {
    const manual = Boolean(options?.manual);
    const currentConfig = adsConfigRef.current;

    if (shouldShortCircuit(currentConfig)) {
      if (mountedRef.current) {
        setAdBlockDetected(false);
        setChecked(true);
        setIsChecking(false);
      }
      return false;
    }

    if (manual) {
      probeEpochRef.current += 1;
      triggerAdSlotRemount();
    } else if (activeProbeRef.current) {
      return activeProbeRef.current;
    }

    const epoch = probeEpochRef.current;
    const run = async (): Promise<boolean> => {
      if (mountedRef.current) setIsChecking(true);

      try {
        const domBlocked = await runDomBaitProbe();
        let networkBlocked = false;

        if (!domBlocked && currentConfig) {
          const probeUrls = getProbeUrls(currentConfig);
          for (const url of probeUrls) {
            if (await runNetworkProbe(url)) {
              networkBlocked = true;
              break;
            }
          }
        }

        const slotScriptBlocked =
          !manual &&
          getBlockedAdSlots().length > 0 &&
          (await isOriginReachable());

        const detected =
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? false
            : domBlocked || networkBlocked || slotScriptBlocked;

        if (mountedRef.current && probeEpochRef.current === epoch) {
          setAdBlockDetected(detected);
          setChecked(true);
        }
        return detected;
      } finally {
        if (probeEpochRef.current === epoch) {
          activeProbeRef.current = null;
          if (mountedRef.current) {
            setIsChecking(false);
          }
        }
      }
    };

    const promise = run();
    activeProbeRef.current = promise;
    return promise;
  }, []);

  // React to real visible ad slot `<script>` load/error events (catches `$script`-only
  // Safari Content Blocker rules like AdGuard on iPhone without extra hidden impressions).
  useEffect(() => {
    if (shortCircuit) return;

    return subscribeAdSlotScriptStatus((_slot, status) => {
      if (status === 'loaded') {
        if (getBlockedAdSlots().length === 0) {
          void recheck();
        }
        return;
      }

      const epoch = probeEpochRef.current;
      void isOriginReachable().then((online) => {
        if (!online || !mountedRef.current || probeEpochRef.current !== epoch) return;
        if (shouldShortCircuit(adsConfigRef.current)) return;
        if (getBlockedAdSlots().length === 0) return;
        setAdBlockDetected(true);
        setChecked(true);
      });
    });
  }, [shortCircuit, recheck]);

  useEffect(() => {
    if (shortCircuit) {
      setAdBlockDetected(false);
      setChecked(true);
      setIsChecking(false);
      wasShortCircuitRef.current = true;
      return;
    }

    if (wasShortCircuitRef.current) {
      // Just activated after a short-circuit: require a fresh probe before
      // reporting "checked" so consumers never read a stale "not blocked" state
      // (e.g. the AFK pages must not send ad_status=false before the first probe).
      setChecked(false);
      wasShortCircuitRef.current = false;
    }

    void recheck();

    const intervalMs = Math.max(3000, adsConfig?.antiAdblock?.checkIntervalMs ?? 15000);
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void recheck();
    }, intervalMs);

    const onOnline = () => {
      void recheck();
    };
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
    };
  }, [shortCircuit, adsConfig?.antiAdblock?.checkIntervalMs, adsConfig?.enabled, adsConfig?.adFree, recheck]);

  if (shortCircuit) {
    return {
      adBlockDetected: false,
      checked: true,
      isChecking: false,
      recheck,
    };
  }

  return {
    adBlockDetected,
    checked,
    isChecking,
    recheck,
  };
}
