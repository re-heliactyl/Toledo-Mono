import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAds, type AdSlotKey } from '@/hooks/useAds';
import {
  computeAdSlotView,
  mountAdSlotIframe,
  useAdSlotRemountVersion,
  useMediaMatches,
} from './adSlotShared';

export interface AdSlotProps {
  slot: AdSlotKey;
  className?: string;
}

export function AdSlot({ slot, className = '' }: AdSlotProps) {
  const location = useLocation();
  const { adsConfig, isTabHidden } = useAds();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isMobile = useMediaMatches('(max-width: 767px)');
  const isXlDesktop = useMediaMatches('(min-width: 1280px)');
  const remountVersion = useAdSlotRemountVersion();

  const view = computeAdSlotView({
    adsConfig,
    slot,
    pathname: location.pathname,
    isTabHidden,
    isMobile,
    isXlDesktop,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !view.canLoadScript || !view.slotConfig) {
      return;
    }
    return mountAdSlotIframe(container, view, adsConfig?.adsterra?.frameUrl);
  }, [
    view.canLoadScript,
    view.slotConfig?.type,
    view.slotConfig?.scriptUrl,
    view.slotConfig?.containerId,
    view.slotConfig?.atOptionsKey,
    view.activeWidth,
    view.activeHeight,
    view.reservedMinHeight,
    view.labelText,
    adsConfig?.adsterra?.frameUrl,
    remountVersion,
  ]);

  if (!view.shouldRender || !view.slotConfig) {
    return null;
  }

  return (
    <aside
      aria-label={view.labelText}
      className={`rounded-lg border border-th-line/50 bg-th-surface/30 p-3 flex flex-col items-center justify-center overflow-hidden ${view.slotConfig.desktopOnly ? 'hidden xl:flex' : 'flex'} ${className}`}
    >
      <div className="w-full flex items-center justify-between mb-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-th-muted/70">
          {view.labelText}
        </span>
      </div>
      <div
        ref={containerRef}
        className="w-full flex items-center justify-center"
        style={{ minHeight: `${view.reservedMinHeight}px` }}
      />
    </aside>
  );
}
