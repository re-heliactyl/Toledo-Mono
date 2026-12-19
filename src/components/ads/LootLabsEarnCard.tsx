import { useState } from 'react';
import { Clock, Coins, ExternalLink, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { isAdsConfigBlocked as checkAdsConfigBlocked, useAds } from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';
import { formatRemainingTime, useLootLabsEarn } from './lootLabsShared';

export interface LootLabsEarnCardProps {
  variant?: 'coins' | 'renewal';
  serverId?: string;
  className?: string;
}

export function LootLabsEarnCard({
  variant = 'coins',
  serverId,
  className = '',
}: LootLabsEarnCardProps) {
  const { settings } = useSettings();
  const {
    adsConfig,
    isError: adsConfigError,
    isNetworkError: adsConfigNetworkError,
    refetchAdsConfig,
    isKnownAdFree,
  } = useAds();
  const {
    adBlockDetected,
    isChecking: isCheckingAdBlock,
    recheck: recheckAdBlock,
  } = useAdBlockDetector(adsConfig);
  const [retryingConfig, setRetryingConfig] = useState(false);

  const isAdsConfigBlocked =
    !isKnownAdFree &&
    checkAdsConfigBlocked(adsConfigError, !adsConfig, {
      isNetworkError: adsConfigNetworkError,
      adsEnabledHint: settings ? Boolean(settings.features?.adsEnabled) : undefined,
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
    extensionHours,
  } = useLootLabsEarn({ adsConfig, variant, serverId });

  if (isAdsConfigBlocked) {
    if (variant === 'renewal' && !serverId) {
      return null;
    }

    const handleRetry = () => {
      setRetryingConfig(true);
      void Promise.allSettled([refetchAdsConfig(), recheckAdBlock({ manual: true })]).finally(() => {
        setRetryingConfig(false);
      });
    };

    if (variant === 'renewal') {
      return (
        <div
          className={`flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 sm:flex-row sm:items-center sm:justify-between ${className}`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
              <span>LootLabs renewal blocked by ad blocker</span>
            </div>
            <p className="text-xs text-amber-200/80">
              Disable your ad blocker on this page to unlock free LootLabs server renewals.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            disabled={retryingConfig || isCheckingAdBlock}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-white px-3.5 py-2 text-xs font-medium text-black transition hover:bg-white/90 active:scale-95 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retryingConfig || isCheckingAdBlock ? 'animate-spin' : ''}`} />
            <span>I disabled my ad blocker</span>
          </button>
        </div>
      );
    }

    return (
      <div className={`border border-amber-500/30 rounded-lg bg-amber-500/5 ${className}`}>
        <div className="p-4 pb-3 border-b border-amber-500/20 flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="font-normal text-base text-white">LootLabs Rewards</h3>
            <p className="text-xs text-amber-200/80">Ad blocker detected</p>
          </div>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-xs text-th-muted">
            An ad blocker is preventing LootLabs Rewards from loading. Disable your ad blocker on this page to view tasks and earn coins.
          </p>
          <button
            type="button"
            onClick={handleRetry}
            disabled={retryingConfig || isCheckingAdBlock}
            className="w-full py-2.5 px-4 rounded-md bg-white text-black font-medium text-sm transition hover:bg-white/90 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${retryingConfig || isCheckingAdBlock ? 'animate-spin' : ''}`} />
            <span>{retryingConfig || isCheckingAdBlock ? 'Checking...' : 'I disabled my ad blocker'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (!lootlabsEnabled) return null;
  if (!isLoading && status && !status.enabled) return null;
  if (variant === 'renewal' && (!serverId || (status && !status.allowServerRenewalReward))) {
    return null;
  }

  if (isLoading) {
    return variant === 'renewal' ? (
      <div
        aria-hidden="true"
        className={`h-[68px] rounded-lg border border-th-line bg-th-surface/30 animate-pulse ${className}`}
      />
    ) : (
      <div
        aria-hidden="true"
        className={`h-[212px] rounded-lg border border-th-line bg-th-surface/30 animate-pulse ${className}`}
      />
    );
  }

  const adblockBlocked = Boolean(status?.blockedByAdblock && adBlockDetected);
  const disabled =
    isLoading ||
    startMutation.isPending ||
    remainingToday <= 0 ||
    cooldownSeconds > 0 ||
    adblockBlocked;

  if (variant === 'renewal') {
    return (
      <div
        className={`flex flex-col gap-3 rounded-lg border border-th-line bg-th-surface/40 p-3.5 sm:flex-row sm:items-center sm:justify-between ${className}`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <span>Extend free via LootLabs (+{extensionHours}h)</span>
          </div>
          <p className="text-xs text-th-muted">
            {adblockBlocked
              ? 'Disable your ad blocker to use LootLabs renewal.'
              : remainingToday <= 0
                ? `Daily limit reached (${dailyLimit}/${dailyLimit} used today).`
                : cooldownSeconds > 0
                  ? `Next LootLabs task available in ${formatRemainingTime(cooldownSeconds)}.`
                  : `${remainingToday}/${dailyLimit} tasks remaining today`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => startMutation.mutate()}
          disabled={disabled}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-th-line bg-th-raised px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white hover:text-black active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        >
          {startMutation.isPending ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ExternalLink className="h-3.5 w-3.5" />
          )}
          <span>Extend +{extensionHours}h</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`border border-th-line rounded-lg bg-transparent overflow-hidden ${className}`}>
      <div className="p-4 pb-3 border-b border-th-line flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center justify-center w-8 h-8 shrink-0 rounded-full bg-th-raised border border-white/5">
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h3 className="font-normal text-base">LootLabs Rewards</h3>
            <p className="text-xs text-th-muted">Complete a quick sponsored task</p>
          </div>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400">
          +{rewardCoins} coins
        </span>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-white/5 bg-th-raised p-3">
            <p className="text-xs text-th-muted">Remaining today</p>
            <p className="text-lg font-semibold text-white">
              {isLoading ? '...' : `${remainingToday}/${dailyLimit}`}
            </p>
          </div>
          <div className="rounded-lg border border-white/5 bg-th-raised p-3">
            <p className="text-xs text-th-muted">Cooldown</p>
            <p className="text-lg font-semibold text-white flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-th-muted" />
              {cooldownSeconds > 0 ? formatRemainingTime(cooldownSeconds) : 'Ready'}
            </p>
          </div>
        </div>

        {adblockBlocked && (
          <div className="rounded-md border border-amber-500/25 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-300">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Disable your ad blocker to start a LootLabs reward task.</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => startMutation.mutate()}
          disabled={disabled}
          className={`w-full py-2.5 px-4 rounded-md font-medium text-sm transition active:scale-95 flex items-center justify-center gap-2 ${
            disabled
              ? 'bg-white/20 text-white/60 cursor-not-allowed'
              : 'bg-white text-black hover:bg-white/90'
          }`}
        >
          {startMutation.isPending ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Coins className="w-4 h-4" />
          )}
          <span>
            {startMutation.isPending
              ? 'Creating task link...'
              : remainingToday <= 0
                ? 'Daily limit reached'
                : cooldownSeconds > 0
                  ? `Wait ${formatRemainingTime(cooldownSeconds)}`
                  : `Earn +${rewardCoins} coins via LootLabs`}
          </span>
        </button>
      </div>
    </div>
  );
}
