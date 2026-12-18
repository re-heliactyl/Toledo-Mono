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
  if (url.startsWith('//')) return true;
  return url.startsWith('https://') || url.startsWith('http://');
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

      container.appendChild(iframe);

      const doc = iframe.contentDocument;
      if (doc) {
        doc.open();
        doc.write(
          '<!DOCTYPE html><html><head><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;display:flex;align-items:center;justify-content:center;}</style></head><body></body></html>',
        );
        doc.close();

        // Build dynamic content through DOM APIs instead of interpolating it into
        // an HTML string: JSON.stringify() does not escape "<", so a crafted config
        // value containing "</script>" could break out of an inline script element
        // written via doc.write() and inject same-origin script into the page.
        const atOptionsScript = doc.createElement('script');
        atOptionsScript.textContent = `window.atOptions=${JSON.stringify({
          key: slotConfig.atOptionsKey,
          format: 'iframe',
          height: activeHeight,
          width: activeWidth,
          params: {},
        })};`;
        doc.body.appendChild(atOptionsScript);

        const adScript = doc.createElement('script');
        adScript.type = 'text/javascript';
        adScript.src = slotConfig.scriptUrl;
        doc.body.appendChild(adScript);
      }

      return () => {
        container.innerHTML = '';
      };
    }

    // Native banner placement inside an isolated ref container.
    const nativeTarget = document.createElement('div');
    if (slotConfig.containerId) {
      nativeTarget.id = slotConfig.containerId;
    }
    nativeTarget.className = 'w-full flex items-center justify-center';

    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    script.src = slotConfig.scriptUrl;

    container.appendChild(nativeTarget);
    container.appendChild(script);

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
