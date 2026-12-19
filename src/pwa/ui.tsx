import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { animate } from 'framer-motion';
import { NavLink } from 'react-router-dom';
import { ChevronDown, Gift, LayoutGrid, LoaderCircle, Server, User, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { haptic } from './haptics';
import { ratio } from './data';
import { fetchDaily } from './economy/rewardsApi';

/* ───────────── Motion ───────────── */

/**
 * Counts a number up on first display (and between values) by writing straight
 * into the DOM, so the surrounding screen never re-renders during the animation.
 */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(0);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = value;
      el.textContent = formatRef.current(value);
      return;
    }
    const controls = animate(shown.current, value, {
      duration: 0.6,
      ease: [0.33, 1, 0.68, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = formatRef.current(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value]);

  return <strong ref={ref}>{format(0)}</strong>;
}

/* ───────────── Layout ───────────── */

export function Section({ title, aside, children, delayed = false }: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  delayed?: boolean;
}) {
  return (
    <section className={delayed ? 'app-section app-appear app-appear--delayed' : 'app-section app-appear'}>
      {title && (
        <h2 className="app-section-title">
          {title}
          {aside && <small>{aside}</small>}
        </h2>
      )}
      {children}
    </section>
  );
}

export function EmptyPanel({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="app-panel app-empty">
      <div className="app-empty-title">{title}</div>
      <div className="app-empty-text">{text}</div>
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function SkeletonPanel({ rows = 3 }: { rows?: number }) {
  return (
    <div className="app-panel" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="app-skeleton" />
      ))}
    </div>
  );
}

export function Loading() {
  return (
    <div className="app-center">
      <LoaderCircle size={22} className="app-spin" />
    </div>
  );
}

/** Round icon button for the navigation bar. */
export function BarButton({ label, onClick, children, badge, disabled = false }: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  badge?: number;
  disabled?: boolean;
}) {
  return (
    <button
      className="app-barbutton"
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        haptic();
        onClick();
      }}
    >
      {children}
      {badge ? <span className="app-badge">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  );
}

/* ───────────── Status ───────────── */

export interface StatusInfo {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'idle';
}

export function describeState(state: string | null, opts: { suspended?: boolean; installing?: boolean } = {}): StatusInfo {
  if (opts.suspended) return { label: 'Suspended', tone: 'danger' };
  if (opts.installing) return { label: 'Installing', tone: 'warning' };
  const lower = (state ?? '').toLowerCase();
  if (!lower) return { label: '…', tone: 'idle' };
  if (lower === 'running' || lower === 'online' || lower === 'active') return { label: 'Running', tone: 'success' };
  if (lower === 'offline' || lower === 'stopped') return { label: 'Offline', tone: 'idle' };
  return { label: lower.charAt(0).toUpperCase() + lower.slice(1), tone: 'warning' };
}

export function Status({ info }: { info: StatusInfo }) {
  return (
    <span className={`app-status app-status--${info.tone}`}>
      <span className="app-status-dot" />
      <span>{info.label}</span>
    </span>
  );
}

/* ───────────── Usage ───────────── */

export function UsageBar({ value }: { value: number }) {
  const tone = value >= 0.9 ? ' app-bar-fill--danger' : value >= 0.75 ? ' app-bar-fill--warning' : '';
  return (
    <div className="app-bar">
      <div className={`app-bar-fill${tone}`} style={{ transform: `scaleX(${Math.max(value, value > 0 ? 0.02 : 0)})` }} />
    </div>
  );
}

export function QuotaCell({ label, used, total, format }: {
  label: string;
  used: number;
  total: number;
  format: (n: number) => string;
}) {
  return (
    <div className="app-quota">
      <div className="app-quota-label">{label}</div>
      <div className="app-quota-value">
        <CountUp value={used} format={format} />
        <span>/ {total > 0 ? format(total) : '∞'}</span>
      </div>
      <UsageBar value={ratio(used, total)} />
    </div>
  );
}

/* ───────────── Segmented control ───────────── */

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="app-segmented" role="tablist" style={{ '--segments': options.length, '--segment': index } as CSSProperties}>
      {/* One thumb slid with CSS: it stays put when content above the control shifts. */}
      <span className="app-segment-thumb" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.value}
          role="tab"
          aria-selected={option.value === value}
          className="app-segment"
          onClick={() => {
            if (option.value === value) return;
            haptic();
            onChange(option.value);
          }}
        >
          <span className="app-segment-label">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ───────────── Tab bar ───────────── */

const TABS = [
  { to: '/dashboard', label: 'Home', icon: LayoutGrid },
  { to: '/servers', label: 'Servers', icon: Server },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/rewards', label: 'Rewards', icon: Gift },
  { to: '/account', label: 'Account', icon: User },
];

export function TabBar() {
  // Same query as the Rewards screen: a dot tells the user today's reward is waiting.
  const daily = useQuery({ queryKey: ['pwa', 'economy', 'daily'], queryFn: fetchDaily, staleTime: 5 * 60_000 });
  return (
    <nav className="app-tabbar">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className="app-tab" replace onClick={() => haptic()}>
          <span className="app-tab-icon">
            <Icon size={22} strokeWidth={1.75} />
            {to === '/rewards' && daily.data?.canClaim && <span className="app-tab-dot" />}
          </span>
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/* ───────────── Forms ───────────── */

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="app-field">
      <span className="app-field-label">{label}</span>
      {children}
      {hint && <span className="app-field-hint">{hint}</span>}
    </label>
  );
}

export function Select({ value, onChange, options, disabled }: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  disabled?: boolean;
}) {
  return (
    <div className="app-select">
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} />
    </div>
  );
}

/** Compact secondary action placed on a row (e.g. "Copy", "Delete"). */
export function RowAction({ label, onClick, children, destructive = false, disabled = false }: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      className={destructive ? 'app-row-action app-row-action--destructive' : 'app-row-action'}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        haptic();
        onClick();
      }}
    >
      {children}
    </button>
  );
}

/** Copies text and briefly confirms with a toast. */
export async function copyText(text: string, what = 'Copied'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    haptic('success');
    toast.success(what);
  } catch {
    toast.error('Could not copy');
  }
}
