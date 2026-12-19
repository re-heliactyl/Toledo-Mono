import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ArrowRight, Clock, Coins, RefreshCw, RotateCw, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import {
  isAdsConfigBlocked as checkAdsConfigBlocked,
  useAds,
  type AdFreeReason,
  type AdSlotKey,
  type AdsConfig,
} from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';
import { useServerAdBlockGate } from '@/hooks/useServerAdBlockGate';
import {
  AD_FREE_REASON_LABELS,
  computeAdSlotView,
  formatExemptionUpgradeCta,
  mountAdSlotIframe,
  useAdSlotRemountVersion,
  useMediaMatches,
} from '@/components/ads/adSlotShared';
import { formatRemainingTime, useLootLabsEarn } from '@/components/ads/lootLabsShared';
import { Screen } from '../nav/Screen';
import { Section, SkeletonPanel } from '../ui';

export function PwaServerAccessGate() {
  const gate = useServerAdBlockGate('pwa');

  if (gate.isBlocked) {
    return (
      <Screen title="Server access blocked" back="/dashboard" refreshable={false}>
        <Section>
          <PwaAdBlockNotice
            title="Server management blocked"
            description="An ad blocker was detected on this device. Non-intrusive ads help keep free servers online — disable your ad blocker and return to Home or Servers to verify and access your servers."
            showUpgradeCta={gate.adsConfig?.antiAdblock?.showUpgradeCta !== false}
            exemptions={gate.adsConfig?.exemptions}
            isChecking={gate.isChecking}
            onRecheck={gate.recheck}
          />
        </Section>
      </Screen>
    );
  }

  if (gate.isPendingCheck) {
    return (
      <Screen title="" back="/dashboard" refreshable={false}>
        <Section>
          <SkeletonPanel rows={4} />
        </Section>
      </Screen>
    );
  }

  return <Outlet />;
}

export function PwaAdSlot({ slot, section = false }: { slot: AdSlotKey; section?: boolean }) {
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
    requirePwaEnabled: true,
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

  const node = (
    <aside className="app-panel app-ad" aria-label={view.labelText}>
      <div className="app-ad-label">{view.labelText}</div>
      <div
        ref={containerRef}
        className="app-ad-frame"
        style={{ minHeight: `${view.reservedMinHeight}px` }}
      />
    </aside>
  );

  return section ? (
    <section className="app-section app-appear app-appear--delayed">{node}</section>
  ) : (
    node
  );
}

export function PwaAdFreeBadge({ reason }: { reason?: AdFreeReason }) {
  const detail = reason ? AD_FREE_REASON_LABELS[reason] : undefined;
  return (
    <span className="app-ad-badge" title={detail ? `Ad-free active (${detail})` : 'Ad-free active'}>
      <ShieldCheck size={13} />
      <span>Ad-free</span>
    </span>
  );
}

export function PwaAdBlockNotice({
  title,
  description,
  showUpgradeCta = true,
  exemptions,
  isChecking = false,
  onRecheck,
}: {
  title: string;
  description: string;
  showUpgradeCta?: boolean;
  exemptions?: AdsConfig['exemptions'];
  isChecking?: boolean;
  onRecheck: () => void;
}) {
  const [recheckAttempted, setRecheckAttempted] = useState(false);
  const upgradeCtaLabel = showUpgradeCta ? formatExemptionUpgradeCta(exemptions) : null;

  const handleRecheck = () => {
    setRecheckAttempted(true);
    onRecheck();
  };

  return (
    <div className="app-panel app-ad-notice">
      <div className="app-ad-notice-icon">
        <ShieldAlert size={22} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <div className="app-ad-notice-actions">
        <button
          type="button"
          className="app-button app-button--primary app-button--block"
          disabled={isChecking}
          onClick={handleRecheck}
        >
          <RefreshCw size={15} className={isChecking ? 'app-spin' : undefined} />
          <span>{isChecking ? 'Checking...' : 'I disabled my ad blocker'}</span>
        </button>
        {upgradeCtaLabel && (
          <Link to="/store?tab=packs" className="app-button app-button--outline app-button--block">
            <span>{upgradeCtaLabel}</span>
            <ArrowRight size={14} />
          </Link>
        )}
      </div>
      {recheckAttempted && !isChecking && (
        <div className="app-ad-notice-reload">
          <p>Already turned it off? On iOS, reload the app so the blocker rules clear.</p>
          <button
            type="button"
            className="app-button app-button--ghost app-button--small"
            onClick={() => window.location.reload()}
          >
            <RotateCw size={13} />
            <span>Reload app</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function PwaLootLabsEarnCard({ section = false }: { section?: boolean } = {}) {
  const { settings } = useSettings();
  const {
    adsConfig,
    isError: adsConfigError,
    isNetworkError: adsConfigNetworkError,
    refetchAdsConfig,
  } = useAds();
  const {
    adBlockDetected,
    isChecking: isCheckingAdBlock,
    recheck: recheckAdBlock,
  } = useAdBlockDetector(adsConfig?.enabledOnPwa ? adsConfig : undefined);
  const [retryingConfig, setRetryingConfig] = useState(false);

  const adsOnPwaHint = settings
    ? Boolean(settings.features?.adsEnabled && settings.features?.adsOnPwa)
    : undefined;
  const isAdsConfigBlocked = checkAdsConfigBlocked(adsConfigError, !adsConfig, {
    isNetworkError: adsConfigNetworkError,
    adsEnabledHint: adsOnPwaHint,
  });

  const {
    lootlabsEnabled,
    status,
    isLoading,
    cooldownSeconds,
    startMutation,
    remainingToday,
    dailyLimit,
    rewardCoins,
  } = useLootLabsEarn({
    adsConfig,
    variant: 'coins',
    requirePwaEnabled: true,
  });

  if (isAdsConfigBlocked) {
    const handleRetry = () => {
      setRetryingConfig(true);
      void Promise.allSettled([refetchAdsConfig(), recheckAdBlock({ manual: true })]).finally(() => {
        setRetryingConfig(false);
      });
    };

    const notice = (
      <PwaAdBlockNotice
        title="LootLabs Rewards blocked"
        description="An ad blocker prevented LootLabs Rewards from loading. Disable your ad blocker to view tasks and earn coins."
        showUpgradeCta={false}
        isChecking={retryingConfig || isCheckingAdBlock}
        onRecheck={handleRetry}
      />
    );
    return section ? (
      <section className="app-section app-appear app-appear--delayed">{notice}</section>
    ) : (
      notice
    );
  }

  if (!lootlabsEnabled) return null;
  if (!isLoading && status && !status.enabled) return null;

  if (isLoading) {
    const skeleton = <div className="app-panel app-skeleton app-lootlabs-skeleton" aria-hidden="true" />;
    return section ? (
      <section className="app-section app-appear app-appear--delayed">{skeleton}</section>
    ) : (
      skeleton
    );
  }

  const adblockBlocked = Boolean(status?.blockedByAdblock && adBlockDetected);
  const disabled =
    startMutation.isPending || remainingToday <= 0 || cooldownSeconds > 0 || adblockBlocked;

  const card = (
    <div className="app-panel app-lootlabs">
      <div className="app-lootlabs-head">
        <div className="app-lootlabs-title">
          <span className="app-row-icon">
            <Sparkles size={16} />
          </span>
          <div>
            <h3>LootLabs Rewards</h3>
            <p>Complete a quick sponsored task</p>
          </div>
        </div>
        <span className="app-ad-badge">+{rewardCoins} coins</span>
      </div>

      <div className="app-quotas app-lootlabs-stats">
        <div className="app-quota">
          <div className="app-quota-label">Remaining today</div>
          <div className="app-quota-value">
            <strong>{`${remainingToday}/${dailyLimit}`}</strong>
          </div>
        </div>
        <div className="app-quota">
          <div className="app-quota-label">Cooldown</div>
          <div className="app-quota-value">
            <strong className="app-quota-icon">
              <Clock size={15} />
            </strong>
            <span>{cooldownSeconds > 0 ? formatRemainingTime(cooldownSeconds) : 'Ready'}</span>
          </div>
        </div>
      </div>

      {adblockBlocked && (
        <div className="app-ad-inline-warning">
          <ShieldAlert size={14} />
          <span>Disable your ad blocker to start a LootLabs reward task.</span>
        </div>
      )}

      <div className="app-lootlabs-action">
        <button
          type="button"
          className="app-button app-button--primary app-button--block"
          disabled={disabled}
          onClick={() => startMutation.mutate()}
        >
          {startMutation.isPending ? (
            <RefreshCw size={15} className="app-spin" />
          ) : (
            <Coins size={15} />
          )}
          <span>
            {startMutation.isPending
              ? 'Creating task link...'
              : remainingToday <= 0
                ? 'Daily limit reached'
                : cooldownSeconds > 0
                  ? `Wait ${formatRemainingTime(cooldownSeconds)}`
                  : `Earn +${rewardCoins} coins`}
          </span>
        </button>
      </div>
    </div>
  );

  return section ? (
    <section className="app-section app-appear app-appear--delayed">{card}</section>
  ) : (
    card
  );
}
