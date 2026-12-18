import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAds, type AdSlotKey } from '@/hooks/useAds';

export interface AdSlotProps {
  slot: AdSlotKey;
  className?: string;
}

const FORBIDDEN_ROUTE_PREFIXES = [
  '/server/',
  '/auth',
  '/banned',
  '/wallet',
  '/billing',
  '/support',
  '/admin',
] as const;

const AD_IFRAME_SANDBOX = 'allow-scripts';

function isForbiddenAdPath(pathname: string): boolean {
  return FORBIDDEN_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
}

function useMediaMatches(query: string): boolean {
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

function isSafeScriptUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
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

function buildBannerSrcDoc(scriptUrl: string, atOptionsKey: string, width: number, height: number): string {
  const atOptions = escapeInlineScriptJson({
    key: atOptionsKey,
    format: 'iframe',
    height,
    width,
    params: {},
  });
  const safeScriptUrl = escapeHtmlAttribute(scriptUrl);
  return `<!DOCTYPE html><html><head><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;display:flex;align-items:center;justify-content:center;}</style></head><body><script>window.atOptions=${atOptions};</script><script src="${safeScriptUrl}"></script></body></html>`;
}

function buildNativeSrcDoc(containerId: string, scriptUrl: string): string {
  const safeContainerId = escapeHtmlAttribute(containerId);
  const safeScriptUrl = escapeHtmlAttribute(scriptUrl);
  return `<!DOCTYPE html><html><head><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;}</style></head><body><div id="${safeContainerId}"></div><script src="${safeScriptUrl}"></script></body></html>`;
}

export function AdSlot({ slot, className = '' }: AdSlotProps) {
  const location = useLocation();
  const { adsConfig, isTabHidden } = useAds();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isMobile = useMediaMatches('(max-width: 767px)');
  const isXlDesktop = useMediaMatches('(min-width: 1280px)');

  const slotConfig = adsConfig?.adsterra?.slots?.[slot];
  const dntSuppressed = Boolean(
    adsConfig?.respectDnt &&
      (adsConfig.dntActive || (typeof navigator !== 'undefined' && navigator.doNotTrack === '1')),
  );

  const isAllowedRoute = !isForbiddenAdPath(location.pathname);
  const shouldRender = Boolean(
    isAllowedRoute &&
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !canLoadScript || !slotConfig) {
      return;
    }

    container.innerHTML = '';

    if (slotConfig.type === 'banner') {
      // Isolate window.atOptions inside a dedicated iframe so multiple banner units
      // and SPA route transitions never collide on global window.atOptions.
      const iframe = document.createElement('iframe');
      iframe.title = adsConfig?.labelText || 'Sponsored';
      iframe.width = String(activeWidth);
      iframe.height = String(activeHeight);
      iframe.setAttribute('scrolling', 'no');
      iframe.setAttribute('frameborder', '0');
      iframe.style.width = `${activeWidth}px`;
      iframe.style.height = `${activeHeight}px`;
      iframe.style.border = '0';
      iframe.style.overflow = 'hidden';
      iframe.style.display = 'block';
      iframe.style.maxWidth = '100%';
      iframe.style.background = 'transparent';

      // An opaque origin prevents the third-party ad script from reaching the
      // parent DOM, cookies, or storage. Dynamic values are escaped before being
      // embedded in the static srcdoc shell; no config value is HTML-parsed raw.
      iframe.setAttribute('sandbox', AD_IFRAME_SANDBOX);
      iframe.referrerPolicy = 'no-referrer';
      iframe.srcdoc = buildBannerSrcDoc(
        slotConfig.scriptUrl,
        slotConfig.atOptionsKey,
        activeWidth,
        activeHeight,
      );
      container.appendChild(iframe);

      return () => {
        container.innerHTML = '';
      };
    }

    // Native ads also run in an opaque-origin frame. The configured container
    // ID and script URL are escaped before being placed in the srcdoc shell.
    const iframe = document.createElement('iframe');
    iframe.title = adsConfig?.labelText || 'Sponsored';
    iframe.style.width = '100%';
    iframe.style.height = `${reservedMinHeight}px`;
    iframe.style.border = '0';
    iframe.style.overflow = 'hidden';
    iframe.style.display = 'block';
    iframe.style.background = 'transparent';
    iframe.setAttribute('sandbox', AD_IFRAME_SANDBOX);
    iframe.referrerPolicy = 'no-referrer';
    iframe.srcdoc = buildNativeSrcDoc(slotConfig.containerId, slotConfig.scriptUrl);
    container.appendChild(iframe);

    return () => {
      container.innerHTML = '';
    };
  }, [
    canLoadScript,
    slotConfig?.type,
    slotConfig?.scriptUrl,
    slotConfig?.containerId,
    slotConfig?.atOptionsKey,
    activeWidth,
    activeHeight,
    reservedMinHeight,
    adsConfig?.labelText,
  ]);

  if (!shouldRender || !slotConfig) {
    return null;
  }

  return (
    <aside
      aria-label={adsConfig?.labelText || 'Sponsored'}
      className={`rounded-lg border border-th-line/50 bg-th-surface/30 p-3 flex flex-col items-center justify-center overflow-hidden ${slotConfig.desktopOnly ? 'hidden xl:flex' : 'flex'} ${className}`}
    >
      <div className="w-full flex items-center justify-between mb-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-th-muted/70">
          {adsConfig?.labelText || 'Sponsored'}
        </span>
      </div>
      <div
        ref={containerRef}
        className="w-full flex items-center justify-center"
        style={{ minHeight: `${reservedMinHeight}px` }}
      />
    </aside>
  );
}
