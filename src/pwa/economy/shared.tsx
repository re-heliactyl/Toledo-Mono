import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ExternalLink } from 'lucide-react';
import { useSettings, type PublicSettings } from '@/hooks/useSettings';
import { asRecord, asString } from '../data';
import { haptic } from '../haptics';
import { ConfirmSheet } from '../nav/Sheet';

export { economyKey } from './keys';

/** Must match `SESSION_TOS_KEY` in `@/components/TosModal` without importing Radix UI into PWA chunks. */
const SESSION_TOS_KEY = 'ov_tos_accepted';

export function formatCoins(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} coins`;
}

export function formatEur(value: number): string {
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function formatDay(value: string | number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface TermsLink {
  label: string;
  href: string;
}

export interface TermsGateOptions {
  links?: readonly TermsLink[];
  instanceName?: string;
}

export interface TermsSheetProps extends TermsGateOptions {
  open: boolean;
  onAccept: () => void;
  onCancel: () => void;
}

function safeLegalUrl(value: unknown): string | null {
  const trimmed = asString(value).trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed.startsWith('//') ? null : trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function firstSafeUrl(sources: readonly Record<string, unknown>[], keys: readonly string[]): string | null {
  for (const source of sources) {
    for (const key of keys) {
      const url = safeLegalUrl(source[key]);
      if (url) return url;
    }
  }
  return null;
}

function resolveTermsLinks(settings: PublicSettings | undefined, customLinks?: readonly TermsLink[]): TermsLink[] {
  if (customLinks !== undefined) {
    return customLinks.flatMap((link) => {
      const href = safeLegalUrl(link.href);
      const label = link.label.trim();
      return href && label ? [{ label, href }] : [];
    });
  }

  const root = asRecord(settings);
  const sources = [asRecord(root.legal), asRecord(root.terms), root];
  const links: TermsLink[] = [];

  const tosHref = firstSafeUrl(sources, ['tosUrl', 'termsUrl', 'termsOfServiceUrl', 'cguUrl', 'tos', 'cgu']);
  if (tosHref) links.push({ label: 'Terms of Service', href: tosHref });

  const salesHref = firstSafeUrl(sources, ['cgvUrl', 'termsOfSaleUrl', 'salesUrl', 'cgv', 'sales']);
  if (salesHref) links.push({ label: 'Terms of Sale', href: salesHref });

  return links;
}

function resolveInstanceName(settings: PublicSettings | undefined, customName?: string): string {
  return customName?.trim() || asString(settings?.name).trim();
}

/**
 * Mobile bottom-sheet Terms of Service prompt sharing session state with
 * `useTosGate` (`@/components/TosModal`).
 */
export function TermsSheet({ open, onAccept, onCancel, links: customLinks, instanceName }: TermsSheetProps) {
  const { settings } = useSettings();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);

  const brand = resolveInstanceName(settings, instanceName);
  const links = resolveTermsLinks(settings, customLinks);
  const message =
    links.length > 0
      ? brand
        ? `Purchases on ${brand} are covered by the terms below. Please read them before continuing.`
        : 'Purchases are covered by the terms below. Please read them before continuing.'
      : brand
        ? `Before continuing with a purchase on ${brand}, please confirm that you accept the Terms of Service and Terms of Sale.`
        : 'Before continuing with a purchase, please confirm that you accept the Terms of Service and Terms of Sale.';

  return (
    <ConfirmSheet
      open={open}
      onClose={onCancel}
      title="Accept the terms"
      message={message}
      confirmLabel="Accept and continue"
      confirmDisabled={!checked}
      onConfirm={onAccept}
    >
      {links.length > 0 && (
        <div className="app-panel">
          {links.map((link) => (
            <a key={link.href} className="app-row app-row--compact app-row--link" href={link.href} target="_blank" rel="noreferrer">
              <span className="app-row-main app-row-name">{link.label}</span>
              <ExternalLink size={15} />
            </a>
          ))}
        </div>
      )}
      <button
        type="button"
        className="app-terms-check"
        onClick={() => {
          haptic();
          setChecked((v) => !v);
        }}
      >
        <span className={`app-check${checked ? ' app-check--on' : ''}`}>{checked && <Check size={13} strokeWidth={3} />}</span>
        {brand
          ? `I have read and accept the Terms of Service and Terms of Sale of ${brand}.`
          : 'I have read and accept the Terms of Service and Terms of Sale.'}
      </button>
    </ConfirmSheet>
  );
}

/**
 * Runs a purchase only once the user has accepted the terms in this session.
 * Shares `ov_tos_accepted` session state with the classic dashboard without pulling Radix UI.
 */
export function useTermsGate(options?: TermsGateOptions): { withTosGate: (action: () => unknown) => void; sheet: ReactNode } {
  const [tosOpen, setTosOpen] = useState(false);
  const pendingActionRef = useRef<(() => unknown) | null>(null);

  const withTosGate = useCallback((action: () => unknown) => {
    let accepted = false;
    try {
      accepted = sessionStorage.getItem(SESSION_TOS_KEY) === 'true';
    } catch {
      accepted = false;
    }

    if (accepted) {
      action();
    } else {
      pendingActionRef.current = action;
      setTosOpen(true);
    }
  }, []);

  const handleTosAccept = useCallback(() => {
    try {
      sessionStorage.setItem(SESSION_TOS_KEY, 'true');
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
    setTosOpen(false);
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending) {
      pending();
    }
  }, []);

  const handleTosCancel = useCallback(() => {
    setTosOpen(false);
    pendingActionRef.current = null;
  }, []);

  const sheet = (
    <TermsSheet
      open={tosOpen}
      onAccept={handleTosAccept}
      onCancel={handleTosCancel}
      links={options?.links}
      instanceName={options?.instanceName}
    />
  );

  return { withTosGate, sheet };
}

/** Amount picker used by top-up, transfers and savings. */
export function AmountChips({ values, onPick, format }: { values: number[]; onPick: (value: number) => void; format: (v: number) => string }) {
  return (
    <div className="app-chips app-chips--inline">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          className="app-chip"
          onClick={() => {
            haptic();
            onPick(v);
          }}
        >
          {format(v)}
        </button>
      ))}
    </div>
  );
}
