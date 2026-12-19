import { useCallback, useEffect, useRef, useState } from 'react';
import { isDntSuppressed, type AdsConfig } from '@/hooks/useAds';

export interface AdBlockDetectorState {
  adBlockDetected: boolean;
  checked: boolean;
  isChecking: boolean;
  recheck: () => Promise<boolean>;
}

const BAIT_CLASS_NAMES =
  'adsbox ad-banner pub_300x250 textads banner-ads ad-unit adsbygoogle ad-slot sponsored-ad';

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
  const urls: string[] = [];
  const slotEntries = Object.entries(adsConfig.adsterra.slots ?? {});
  const preferredOrder = ['afk_banner', 'afk_native'];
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
      urls.push(slot.scriptUrl);
      break;
    }
  }
  const frameUrl = adsConfig.adsterra.frameUrl?.trim();
  if (frameUrl) {
    try {
      const parsed = new URL(frameUrl);
      if (
        parsed.protocol === 'https:' &&
        !parsed.username &&
        !parsed.password &&
        (typeof window === 'undefined' || parsed.origin !== window.location.origin)
      ) {
        urls.push(parsed.toString());
      }
    } catch {
      // Ignore malformed optional frameUrl.
    }
  }
  return urls;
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

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    // Use GET instead of HEAD because ad CDNs (e.g. Adsterra) may reject HEAD with 405.
    await fetch(parsedUrl.toString(), {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return false;
  } catch {
    // Confirm the user actually has internet connectivity via same-origin health ping
    // before concluding that an ad blocker blocked the external script.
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
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Dual-probe Anti-AdBlock hook (DOM bait + online external script check).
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
  const runningRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const recheck = useCallback(async (): Promise<boolean> => {
    if (shouldShortCircuit(adsConfig)) {
      if (mountedRef.current) {
        setAdBlockDetected(false);
        setChecked(true);
        setIsChecking(false);
      }
      return false;
    }

    if (runningRef.current) {
      return adBlockDetected;
    }

    runningRef.current = true;
    if (mountedRef.current) setIsChecking(true);

    try {
      const domBlocked = await runDomBaitProbe();
      let networkBlocked = false;

      if (!domBlocked && adsConfig) {
        const probeUrls = getProbeUrls(adsConfig);
        for (const url of probeUrls) {
          if (await runNetworkProbe(url)) {
            networkBlocked = true;
            break;
          }
        }
      }

      const detected =
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? false
          : domBlocked || networkBlocked;

      if (mountedRef.current) {
        setAdBlockDetected(detected);
        setChecked(true);
      }
      return detected;
    } finally {
      runningRef.current = false;
      if (mountedRef.current) {
        setIsChecking(false);
      }
    }
  }, [adsConfig, adBlockDetected]);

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
  }, [shortCircuit, adsConfig?.antiAdblock?.checkIntervalMs, recheck]);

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
