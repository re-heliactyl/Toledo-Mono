import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BadgePercent, Check, Copy, Loader2, Tag, X } from 'lucide-react';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';

const TARGET_LABELS: Record<string, string> = {
  auto_renew: 'Auto Renew',
  upgraded_pack: 'Upgraded Pack',
  god_pack: 'God Pack',
  coins: 'Coins',
};

export interface PromotionItem {
  id: string;
  name: string;
  label: string;
  description?: string | null;
  code?: string | null;
  targets: string[];
  eligible: boolean;
  expiresAt?: string | null;
  remainingUses: number | null;
  newUsersOnly?: boolean;
}

export interface PromotionsResponse {
  promotions?: PromotionItem[];
  [key: string]: unknown;
}

export interface PromoDiscount {
  code: string;
  label: string;
  [key: string]: unknown;
}

export interface PromoQuote {
  discount: PromoDiscount;
  [key: string]: unknown;
}

export function usePromotions() {
  return useQuery<PromotionsResponse>({
    queryKey: ['promotions'],
    queryFn: async () => (unwrapApiResponse(await apiClient.GET('/api/v5/promotions')) ?? {}) as PromotionsResponse,
    staleTime: 60000,
    retry: false,
  });
}

function formatEnd(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const calendarDays = Math.round((endStart.getTime() - todayStart.getTime()) / 86400000);
  if (calendarDays <= 0) return 'Ends today';
  if (calendarDays === 1) return 'Ends tomorrow';
  if (calendarDays <= 7) return `Ends in ${calendarDays} days`;
  return `Until ${date.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })}`;
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1.5 font-mono text-xs px-2 py-1 rounded border border-dashed border-white/30 hover:border-white/60 transition"
      title="Copy code"
    >
      {code}
      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-th-muted" />}
    </button>
  );
}

export interface PromotionsBannerProps {
  promotions?: PromotionItem[];
  target?: string | string[];
}

/** Banner listing the public promotions the visitor can use. Renders nothing when there are none. */
export function PromotionsBanner({ promotions, target }: PromotionsBannerProps) {
  const list = (promotions || []).filter(
    (p) =>
      p.eligible &&
      (!target || p.targets.some((t) => (Array.isArray(target) ? target.includes(t) : target.includes(t))))
  );
  if (list.length === 0) return null;

  return (
    <div className="space-y-2">
      {list.map((p) => (
        <div key={p.id} className="border border-emerald-500/20 bg-emerald-500/5 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5 shrink-0">
              <BadgePercent className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-sm">{p.name}</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-white text-black font-semibold">{p.label}</span>
                <span className="text-xs text-th-muted">
                  on {p.targets.map((t) => TARGET_LABELS[t] || t).join(', ')}
                </span>
              </div>
              <div className="text-xs text-th-muted mt-0.5 flex flex-wrap gap-x-2">
                {p.description && <span>{p.description}</span>}
                {formatEnd(p.expiresAt) && <span>{formatEnd(p.expiresAt)}</span>}
                {p.remainingUses !== null && <span>{p.remainingUses} left</span>}
                {p.newUsersOnly && <span>New customers only</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {p.code ? <CopyCode code={p.code} /> : (
              <span className="text-xs text-emerald-400 flex items-center gap-1"><Check className="w-3 h-3" /> Applied automatically</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export interface PromoCodeInputProps {
  applied: PromoQuote | null;
  onApplied: (quote: PromoQuote | null) => void;
  compact?: boolean;
}

/** Promo code entry. Calls `onApplied(quote)` with the server quote, or `onApplied(null)` when removed. */
export function PromoCodeInput({ applied, onApplied, compact = false }: PromoCodeInputProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const apply = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) return;
    setLoading(true);
    setError('');
    try {
      const data = unwrapApiResponse(await apiClient.POST('/api/v5/discounts/quote', { body: { code: value } })) as PromoQuote;
      onApplied(data);
      setCode('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid promo code'));
    } finally {
      setLoading(false);
    }
  };

  if (applied) {
    return (
      <div className="flex items-center justify-between gap-3 border border-emerald-500/20 bg-emerald-500/5 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 min-w-0 text-sm">
          <Tag className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-mono">{applied.discount.code}</span>
          <span className="text-th-muted truncate">{applied.discount.label}</span>
        </div>
        <button type="button" onClick={() => onApplied(null)} className="text-th-muted hover:text-white" aria-label="Remove promo code">
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={apply} className="space-y-1">
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(''); }}
          placeholder="Promo code"
          aria-label="Promo code"
          maxLength={32}
          className={`flex-1 min-w-0 bg-transparent border border-th-line rounded-md px-3 font-mono text-sm placeholder:font-sans placeholder:text-th-muted focus:outline-none focus:border-white/30 ${compact ? 'h-8' : 'h-9'}`}
        />
        <button
          type="submit"
          disabled={loading || !code.trim()}
          className={`px-3 rounded-md text-sm font-medium border border-th-line hover:bg-th-raised disabled:opacity-50 flex items-center ${compact ? 'h-8' : 'h-9'}`}
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply'}
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </form>
  );
}

export interface DiscountedPriceProps {
  price: number;
  finalPrice?: number | null;
  suffix?: string;
  className?: string;
}

/** Price with a struck-through original when discounted. */
export function DiscountedPrice({ price, finalPrice, suffix, className = 'text-2xl font-semibold' }: DiscountedPriceProps) {
  const discounted = typeof finalPrice === 'number' && finalPrice < price;
  return (
    <div className={className}>
      {discounted && <span className="text-base text-th-muted line-through font-normal mr-2">{price.toFixed(2)} €</span>}
      <span className={discounted ? 'text-emerald-400' : ''}>{(discounted ? finalPrice : price).toFixed(2)} €</span>
      {suffix && <span className="text-sm text-th-muted font-normal">{suffix}</span>}
    </div>
  );
}
