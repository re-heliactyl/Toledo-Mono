import { useRef, useState, type ReactNode, type TouchEvent as ReactTouchEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, useMotionValue, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, LoaderCircle } from 'lucide-react';
import { haptic } from '../haptics';
import { useStack } from './Stack';

interface ScreenProps {
  title: string;
  /** Small line under the large title. */
  subtitle?: ReactNode;
  /** Shows a back chevron; the value is where to go when there is no history (deep link). */
  back?: string;
  /** Buttons on the right of the navigation bar. */
  actions?: ReactNode;
  /** Pull to refresh. Defaults to refetching queries scoped to the current screen. */
  onRefresh?: () => Promise<unknown>;
  /** Optional explicit TanStack Query keys to refetch on pull-to-refresh. */
  refreshKeys?: readonly (readonly unknown[])[];
  refreshable?: boolean;
  /** Replaces the back button behaviour (e.g. to confirm discarding changes). */
  onBack?: () => void;
  /** Full-height content with a fixed compact title (console, editor). */
  fill?: boolean;
  children: ReactNode;
}

const PULL_TRIGGER = 72;
const PULL_DAMPING = 0.5;
const PULL_MAX = PULL_TRIGGER * 1.4;

/** Maps the active screen pathname to its TanStack Query keys so PTR doesn't refetch kept-alive background screens. */
function scopedQueryKeys(pathname: string): readonly (readonly unknown[])[] {
  if (pathname === '/dashboard') return [['pwa', 'dashboard'], ['pwa', 'notifications']];
  if (pathname === '/servers') return [['pwa', 'dashboard'], ['pwa', 'server-state']];
  if (pathname === '/servers/new') return [['pwa', 'catalog'], ['pwa', 'dashboard']];
  if (pathname === '/account') return [['pwa', 'dashboard']];
  if (pathname === '/account/notifications') return [['pwa', 'push']];
  if (pathname === '/notifications') return [['pwa', 'notifications']];
  if (pathname === '/wallet') {
    return [
      ['pwa', 'economy', 'wallet'],
      ['pwa', 'economy', 'packs'],
      ['pwa', 'economy', 'transactions'],
    ];
  }
  if (pathname === '/wallet/activity') return [['pwa', 'economy', 'transactions']];
  if (pathname === '/wallet/invoices') return [['pwa', 'economy', 'invoices']];
  if (pathname === '/wallet/leaderboard') return [['pwa', 'economy', 'leaderboard']];
  if (pathname === '/wallet/saving') return [['pwa', 'economy', 'saving']];
  if (pathname === '/store') {
    return [
      ['pwa', 'economy', 'store'],
      ['pwa', 'economy', 'packs'],
      ['pwa', 'economy', 'promotions'],
      ['pwa', 'economy', 'boosts'],
    ];
  }
  if (pathname === '/rewards') return [['pwa', 'economy', 'daily'], ['pwa', 'economy', 'advent']];
  if (pathname === '/rewards/advent') return [['pwa', 'economy', 'advent']];
  if (pathname === '/support') return [['pwa', 'support', 'tickets']];

  const ticketMatch = /^\/support\/([^/]+)$/.exec(pathname);
  if (ticketMatch && ticketMatch[1] !== 'new') {
    return [['pwa', 'support', 'ticket', decodeURIComponent(ticketMatch[1])]];
  }

  const serverMatch = /^\/server\/([^/]+)(?:\/([^/]+))?/.exec(pathname);
  if (serverMatch) {
    const id = decodeURIComponent(serverMatch[1]);
    const sub = serverMatch[2];
    if (sub === 'files') return [['pwa', 'server', id, 'files']];
    if (sub === 'backups') return [['pwa', 'server', id, 'backups']];
    if (sub === 'databases') {
      return [
        ['pwa', 'server', id, 'databases'],
        ['pwa', 'server', id, 'database-hosts'],
      ];
    }
    if (sub === 'users') return [['pwa', 'server', id, 'users']];
    if (sub === 'logs' || sub === 'activity') return [['pwa', 'server', id, 'activity']];
    if (sub === 'network' || sub === 'subdomains') {
      return [
        ['pwa', 'server', id, 'allocations'],
        ['pwa', 'server', id, 'subdomains'],
        ['pwa', 'server', id, 'firewall'],
      ];
    }
    return [['pwa', 'server', id]];
  }

  return [['pwa', 'dashboard']];
}

function FillScreen({ title, back, actions, onBack, children }: ScreenProps) {
  const stack = useStack();
  return (
    <div className="app-screen">
      <header className="app-navbar">
        <div className="app-navbar-bg" />
        <div className="app-navbar-side">
          {back !== undefined && (
            <button className="app-navbar-back" onClick={() => (onBack ? onBack() : stack.back(back))} aria-label="Back">
              <ChevronLeft size={24} strokeWidth={2.2} />
            </button>
          )}
        </div>
        <div className="app-navbar-title">{title}</div>
        <div className="app-navbar-side app-navbar-side--end">{actions}</div>
      </header>
      <div className="app-fill">{children}</div>
    </div>
  );
}

function ScrollScreen({
  title,
  subtitle,
  back,
  actions,
  onRefresh,
  refreshKeys,
  refreshable = true,
  onBack,
  children,
}: ScreenProps) {
  const queryClient = useQueryClient();
  const stack = useStack();
  const { pathname } = useLocation();
  const scroller = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: scroller });

  // Compact title fades in as the large title scrolls under the bar.
  const barTitle = useTransform(scrollY, [28, 52], [0, 1]);
  const barBackground = useTransform(scrollY, [0, 24], [0, 1]);

  // Disable backdrop-filter while the navbar background is fully transparent (opacity: 0).
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);

  // Pull distance is driven by native iOS overscroll (negative scrollTop) or,
  // on Android/Chromium where scrollTop clamps at 0, by touch-delta tracking.
  const pull = useMotionValue(0);
  const spinnerOpacity = useTransform(pull, [0, PULL_TRIGGER * 0.6, PULL_TRIGGER], [0, 0.4, 1]);
  const spinnerRotate = useTransform(pull, [0, PULL_TRIGGER], [0, 270]);
  const spinnerY = useTransform(pull, (v) => Math.min(v, PULL_TRIGGER) - 36);
  const [refreshing, setRefreshing] = useState(false);
  const dragging = useRef(false);
  const armed = useRef(false);
  const touchStartY = useRef<number | null>(null);
  const touchPulling = useRef(false);

  useMotionValueEvent(scrollY, 'change', (y) => {
    const nextScrolled = y > 0;
    if (nextScrolled !== scrolledRef.current) {
      scrolledRef.current = nextScrolled;
      setScrolled(nextScrolled);
    }
    if (y < 0) {
      touchPulling.current = false;
      pull.set(-y);
    } else if (!touchPulling.current && pull.get() !== 0) {
      pull.set(0);
    }
  });

  const refresh =
    onRefresh ??
    (() => {
      const keys = refreshKeys ?? scopedQueryKeys(pathname);
      return Promise.all(keys.map((queryKey) => queryClient.refetchQueries({ queryKey, type: 'active' })));
    });

  useMotionValueEvent(pull, 'change', (distance) => {
    if (!refreshable || refreshing || !dragging.current) return;
    if (!armed.current && distance >= PULL_TRIGGER) {
      armed.current = true;
      haptic();
    } else if (armed.current && distance < PULL_TRIGGER * 0.8) {
      armed.current = false;
    }
  });

  const onTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    dragging.current = true;
    armed.current = false;
    touchPulling.current = false;
    const el = scroller.current;
    if (refreshable && !refreshing && event.touches.length === 1 && el && el.scrollTop <= 0) {
      touchStartY.current = event.touches[0].clientY;
    } else {
      touchStartY.current = null;
    }
  };

  const onTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (!refreshable || refreshing || !dragging.current || event.touches.length !== 1) return;
    const el = scroller.current;
    if (!el) return;

    // Native iOS rubber-band overscroll handles pull via scrollY.
    if (el.scrollTop < 0) {
      touchPulling.current = false;
      return;
    }

    if (el.scrollTop > 0) {
      touchStartY.current = null;
      touchPulling.current = false;
      if (pull.get() !== 0) pull.set(0);
      return;
    }

    // Android/Chromium fallback when scrollTop === 0.
    const y = event.touches[0].clientY;
    if (touchStartY.current === null) {
      touchStartY.current = y;
      return;
    }

    const rawDelta = y - touchStartY.current;
    if (rawDelta <= 0) {
      touchPulling.current = false;
      if (pull.get() !== 0) pull.set(0);
      return;
    }

    touchPulling.current = true;
    pull.set(Math.min(rawDelta * PULL_DAMPING, PULL_MAX));
  };

  const onTouchEnd = async () => {
    dragging.current = false;
    touchStartY.current = null;
    touchPulling.current = false;
    if (pull.get() !== 0) pull.set(0);
    if (!armed.current || refreshing) return;
    armed.current = false;
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="app-screen">
      <header className="app-navbar">
        <motion.div
          className={scrolled ? 'app-navbar-bg' : 'app-navbar-bg app-navbar-bg--hidden'}
          style={{ opacity: barBackground }}
        />
        <div className="app-navbar-side">
          {back !== undefined && (
            <button className="app-navbar-back" onClick={() => (onBack ? onBack() : stack.back(back))} aria-label="Back">
              <ChevronLeft size={24} strokeWidth={2.2} />
            </button>
          )}
        </div>
        <motion.div className="app-navbar-title" style={{ opacity: barTitle }}>
          {title}
        </motion.div>
        <div className="app-navbar-side app-navbar-side--end">{actions}</div>
      </header>

      {refreshable && (
        <motion.div
          className="app-ptr"
          style={refreshing ? { opacity: 1, y: 8 } : { opacity: spinnerOpacity, y: spinnerY }}
        >
          {refreshing ? (
            <LoaderCircle size={20} className="app-spin" />
          ) : (
            <motion.span style={{ rotate: spinnerRotate, display: 'grid' }}>
              <LoaderCircle size={20} />
            </motion.span>
          )}
        </motion.div>
      )}

      <div
        ref={scroller}
        className="app-scroll"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <div className="app-largetitle">
          <h1 className="app-title">{title}</h1>
          {subtitle && <p className="app-subtitle">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Screen(props: ScreenProps) {
  if (props.fill) return <FillScreen {...props} />;
  return <ScrollScreen {...props} />;
}
