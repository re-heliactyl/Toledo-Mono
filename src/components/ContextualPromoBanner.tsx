import { useNavigate } from 'react-router-dom';
import { ArrowRight, Infinity as InfinityIcon, MemoryStick, Shield } from 'lucide-react';
import type { PromoBannersSettings } from '@/hooks/useSettings';

export interface BundlePromoStatus {
  subscriptionDays?: number;
  prices?: {
    auto_renew?: number;
    upgraded_pack?: number;
    god_pack?: number;
  };
  activePacks?: Record<
    string,
    {
      id: string;
      type: string;
      status: string;
      startedAt: string;
      expiresAt: string;
      daysRemaining: number;
      hasStripeSubscription?: boolean;
    }
  >;
  hasAutoRenew?: boolean;
  hasUpgradedPack?: boolean;
  hasGodPack?: boolean;
  hasPaidGodPack?: boolean;
  accountCreatedAt?: string | null;
  accountAgeDays?: number;
  recommendedRenewalPack?: 'auto_renew' | 'god_pack';
  promoBanners?: PromoBannersSettings;
}

const DEFAULT_BANNER_CONFIG: PromoBannersSettings = {
  enabled: true,
  ramWarningEnabled: true,
  ramThresholdPercent: 70,
  renewalPromptEnabled: true,
  veteranAccountDays: 30,
};

function resolveBannerConfig(
  bundleStatus?: BundlePromoStatus | null,
  settingsConfig?: PromoBannersSettings | null,
): PromoBannersSettings {
  return bundleStatus?.promoBanners ?? settingsConfig ?? DEFAULT_BANNER_CONFIG;
}

export interface HighRamPromoBannerProps {
  ramPercent: number;
  serverName?: string;
  serverId?: string;
  bundleStatus?: BundlePromoStatus | null;
  bannerConfig?: PromoBannersSettings | null;
}

/**
 * Contextual banner promoting Upgraded Pack when a server exceeds the
 * operator-configured RAM usage threshold (default: > 70%).
 * Cannot be dismissed by the user; hides automatically once they own
 * Upgraded Pack or God Pack.
 */
export function HighRamPromoBanner({
  ramPercent,
  serverName,
  bundleStatus,
  bannerConfig,
}: HighRamPromoBannerProps) {
  const navigate = useNavigate();

  const config = resolveBannerConfig(bundleStatus, bannerConfig);
  if (!config.enabled || !config.ramWarningEnabled) {
    return null;
  }
  if (!bundleStatus || bundleStatus.hasUpgradedPack || bundleStatus.hasGodPack) {
    return null;
  }
  if (!Number.isFinite(ramPercent) || ramPercent <= config.ramThresholdPercent) {
    return null;
  }

  const price = bundleStatus.prices?.upgraded_pack;
  const days = bundleStatus.subscriptionDays ?? 30;
  const roundedPct = Math.min(100, Math.round(ramPercent));

  return (
    <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-th-raised border border-purple-500/30 shrink-0">
          <MemoryStick className="w-4 h-4 text-purple-400" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">
              {serverName ? `${serverName} is using ${roundedPct}% RAM` : `High RAM usage (${roundedPct}%)`}
            </span>
          </div>
          <p className="text-xs text-white/80 mt-1">
            Running low on memory? Upgrade to the <strong className="text-white font-medium">Upgraded Pack</strong> for 1.5x RAM &amp; Disk limits and 1.5x AFK coins
            {typeof price === 'number' ? ` — €${price.toFixed(2)} / ${days} days.` : '.'}
          </p>
        </div>
      </div>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => navigate('/coins/store?highlight=upgraded_pack')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white text-black hover:bg-white/90 text-xs font-medium transition active:scale-95 whitespace-nowrap"
        >
          View Upgraded Pack
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export interface RenewalPromoBannerProps {
  needsRenewal: boolean;
  isExpired?: boolean;
  serverId?: string;
  bundleStatus?: BundlePromoStatus | null;
  bannerConfig?: PromoBannersSettings | null;
}

/**
 * Contextual banner shown when a server requires renewal.
 * Recommends Auto Renew for newer accounts and God Pack for long-term accounts.
 * Cannot be dismissed by the user; hides automatically once they own
 * Auto Renew or God Pack.
 */
export function RenewalPromoBanner({
  needsRenewal,
  isExpired = false,
  bundleStatus,
  bannerConfig,
}: RenewalPromoBannerProps) {
  const navigate = useNavigate();

  const config = resolveBannerConfig(bundleStatus, bannerConfig);
  if (!config.enabled || !config.renewalPromptEnabled || !needsRenewal) {
    return null;
  }
  if (!bundleStatus || bundleStatus.hasAutoRenew || bundleStatus.hasGodPack) {
    return null;
  }

  const recommendedPack: 'auto_renew' | 'god_pack' =
    bundleStatus.recommendedRenewalPack ??
    ((bundleStatus.accountAgeDays ?? 0) >= config.veteranAccountDays ? 'god_pack' : 'auto_renew');

  const isGodPack = recommendedPack === 'god_pack';
  const price = isGodPack ? bundleStatus.prices?.god_pack : bundleStatus.prices?.auto_renew;
  const days = bundleStatus.subscriptionDays ?? 30;

  return (
    <div
      className={`rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isGodPack
          ? 'border-amber-500/30 bg-amber-500/10'
          : 'border-blue-500/30 bg-blue-500/10'
      }`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div
          className={`flex items-center justify-center w-9 h-9 rounded-lg bg-th-raised border shrink-0 ${
            isGodPack ? 'border-amber-500/30' : 'border-blue-500/30'
          }`}
        >
          {isGodPack ? (
            <Shield className="w-4 h-4 text-amber-400" />
          ) : (
            <InfinityIcon className="w-4 h-4 text-blue-400" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">
              {isGodPack
                ? isExpired
                  ? 'Never let your server expire again with God Pack'
                  : 'Automate renewals & unlock full perks with God Pack'
                : isExpired
                  ? 'Keep your server online automatically with Auto Renew'
                  : 'Skip manual renewals with Auto Renew'}
            </span>
          </div>
          <p className="text-xs text-white/80 mt-1">
            {isGodPack ? (
              <>
                Get automatic server renewals, 1.5x resources &amp; AFK coins, dedicated high-performance nodes, and exclusive custom games
                {typeof price === 'number' ? ` — €${price.toFixed(2)} / ${days} days.` : '.'}
              </>
            ) : (
              <>
                Enable automatic renewals for all your servers so they stay online without manual action
                {typeof price === 'number' ? ` — €${price.toFixed(2)} / ${days} days.` : '.'}
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => navigate(`/coins/store?highlight=${recommendedPack}`)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white text-black hover:bg-white/90 text-xs font-medium transition active:scale-95 whitespace-nowrap"
        >
          {isGodPack ? 'View God Pack' : 'Get Auto Renew'}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
