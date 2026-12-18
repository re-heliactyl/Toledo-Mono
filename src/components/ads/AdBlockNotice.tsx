import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AdFreeReason } from '@/hooks/useAds';

export interface AdFreeBadgeProps {
  reason?: AdFreeReason;
  className?: string;
}

const REASON_LABELS: Record<Exclude<AdFreeReason, null>, string> = {
  god_pack: 'God Pack',
  upgraded_pack: 'Upgraded Pack',
  auto_renew: 'Auto Renew',
  role: 'Staff / Admin',
  manual: 'VIP Exemption',
};

export function AdFreeBadge({ reason, className = '' }: AdFreeBadgeProps) {
  const detail = reason ? REASON_LABELS[reason] : undefined;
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
  showUpgradeCta?: boolean;
  isChecking?: boolean;
  onRecheck: () => void;
}

export function AdBlockNotice({
  showUpgradeCta = true,
  isChecking = false,
  onRecheck,
}: AdBlockNoticeProps) {
  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-6 text-center space-y-4">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-amber-500/30 bg-th-raised">
        <ShieldAlert className="h-6 w-6 text-amber-400" />
      </div>
      <div className="space-y-1.5 max-w-lg mx-auto">
        <h3 className="text-base font-semibold text-white">
          AFK coin earning paused
        </h3>
        <p className="text-sm text-th-muted">
          An ad blocker was detected on this page. Non-intrusive ads on the AFK page help fund free servers — disable your ad blocker here to resume earning coins.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={onRecheck}
          disabled={isChecking}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-medium text-black transition hover:bg-white/90 active:scale-95 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`} />
          <span>{isChecking ? 'Checking...' : 'I disabled my ad blocker'}</span>
        </button>

        {showUpgradeCta && (
          <Link
            to="/coins/store"
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-th-line bg-th-raised/70 px-4 py-2 text-xs font-medium text-white transition hover:bg-th-raised active:scale-95"
          >
            <span>
              Upgrade to God Pack, Upgraded Pack, or enable Auto Renew to remove all ads permanently
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        )}
      </div>
    </div>
  );
}
