import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, RotateCw, ShieldAlert, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import type { AdFreeReason, AdsConfig } from '@/hooks/useAds';
import { AD_FREE_REASON_LABELS } from './adSlotShared';
import {
  formatAdBlockDescription,
  getAdBlockPromoInfo,
  type AdBlockNoticeContext,
} from './adBlockPromo';

export interface AdFreeBadgeProps {
  reason?: AdFreeReason;
  className?: string;
}

export function AdFreeBadge({ reason, className = '' }: AdFreeBadgeProps) {
  const detail = reason ? AD_FREE_REASON_LABELS[reason] : undefined;
  return (
    <span
      title={detail ? `Ad-free active (${detail})` : 'Ad-free active'}
      className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400 ${className}`}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
      <span>Ad-free active</span>
    </span>
  );
}

export interface AdBlockNoticeProps {
  context?: AdBlockNoticeContext;
  showUpgradeCta?: boolean;
  exemptions?: AdsConfig['exemptions'];
  isChecking?: boolean;
  onRecheck: () => void;
  title?: string;
  description?: string;
}

export function AdBlockNotice({
  context = 'afk',
  showUpgradeCta = true,
  exemptions,
  isChecking = false,
  onRecheck,
  title = 'AFK coin earning paused',
  description,
}: AdBlockNoticeProps) {
  const [recheckAttempted, setRecheckAttempted] = useState(false);
  const promo = showUpgradeCta ? getAdBlockPromoInfo(exemptions) : null;
  const resolvedDescription =
    description ?? formatAdBlockDescription(context, exemptions, showUpgradeCta);

  const handleRecheck = () => {
    setRecheckAttempted(true);
    onRecheck();
  };

  return (
    <div className="max-w-full overflow-hidden rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 sm:p-6 text-center space-y-4">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-amber-500/30 bg-th-raised">
        <ShieldAlert className="h-6 w-6 text-amber-400" />
      </div>
      <div className="space-y-1.5 max-w-lg mx-auto min-w-0">
        <h3 className="text-base font-semibold text-white break-words">
          {title}
        </h3>
        <p className="text-sm text-th-muted break-words">
          {resolvedDescription}
        </p>
      </div>

      {promo && promo.packs.length > 0 && (
        <div
          className={`mx-auto grid max-w-2xl gap-2.5 text-left ${
            promo.packs.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-md'
          }`}
        >
          {promo.packs.map((pack) => {
            const isGod = pack.type === 'god_pack';
            const Icon = isGod ? Sparkles : Zap;
            return (
              <Link
                key={pack.type}
                to={pack.webTo}
                className={`group flex items-center justify-between gap-3 rounded-lg border bg-th-raised/80 px-3.5 py-3 transition active:scale-[0.99] ${
                  isGod
                    ? 'border-amber-500/35 hover:border-amber-400/70 hover:bg-amber-500/10'
                    : 'border-purple-500/35 hover:border-purple-400/70 hover:bg-purple-500/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                      isGod
                        ? 'border-amber-500/30 bg-amber-500/15 text-amber-400'
                        : 'border-purple-500/30 bg-purple-500/15 text-purple-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white leading-tight">
                      {pack.title}
                    </div>
                    <div className="text-xs text-th-muted mt-0.5 leading-snug break-words">
                      {pack.subtitle}
                    </div>
                  </div>
                </div>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                    isGod ? 'text-amber-400' : 'text-purple-400'
                  }`}
                />
              </Link>
            );
          })}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-1">
        <button
          type="button"
          onClick={handleRecheck}
          disabled={isChecking}
          className="inline-flex w-full sm:w-auto max-w-full items-center justify-center gap-2 rounded-md bg-white px-4 py-2.5 text-center text-sm font-medium leading-snug text-black transition hover:bg-white/90 active:scale-95 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 shrink-0 ${isChecking ? 'animate-spin' : ''}`} />
          <span>{isChecking ? 'Checking...' : 'I disabled my ad blocker'}</span>
        </button>

        {promo && promo.packs.length === 0 && promo.autoRenewExempt && (
          <Link
            to="/coins/store?highlight=auto_renew"
            className="inline-flex w-full sm:w-auto max-w-full items-center justify-center gap-1.5 rounded-md border border-th-line bg-th-raised/70 px-4 py-2.5 text-center text-xs font-medium leading-snug text-white transition hover:bg-th-raised active:scale-95"
          >
            <span className="min-w-0 break-words">Enable Auto Renew to go ad-free</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        )}
      </div>

      {promo && promo.packs.length > 0 && promo.autoRenewExempt && (
        <p className="text-xs text-th-muted">
          <Link
            to="/coins/store?highlight=auto_renew"
            className="underline underline-offset-2 hover:text-white transition-colors"
          >
            Auto Renew
          </Link>{' '}
          also removes all ads.
        </p>
      )}

      {recheckAttempted && !isChecking && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <p className="text-xs text-th-muted max-w-md break-words">
            Already turned it off? Some browsers keep blocker rules active until the page reloads.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-th-line bg-th-raised/60 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-th-raised active:scale-95"
          >
            <RotateCw className="h-3.5 w-3.5 shrink-0" />
            <span>Reload page</span>
          </button>
        </div>
      )}
    </div>
  );
}
