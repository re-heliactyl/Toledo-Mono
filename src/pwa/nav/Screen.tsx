import { useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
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
  /** Pull to refresh. Defaults to refetching every query shown by the app. */
  onRefresh?: () => Promise<unknown>;
  refreshable?: boolean;
  /** Replaces the back button behaviour (e.g. to confirm discarding changes). */
  onBack?: () => void;
  /** Full-height content with a fixed compact title (console, editor). */
  fill?: boolean;
  children: ReactNode;
}

const PULL_TRIGGER = 72;

export function Screen({ title, subtitle, back, actions, onRefresh, refreshable = true, fill = false, onBack, children }: ScreenProps) {
  const queryClient = useQueryClient();
  const stack = useStack();
  const scroller = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: scroller });

  // Compact title fades in as the large title scrolls under the bar.
  const barTitle = useTransform(scrollY, [28, 52], [0, 1]);
  const barBackground = useTransform(scrollY, [0, 24], [0, 1]);

  // Pull to refresh rides on the native iOS bounce: while the list is pulled past
  // its top, scrollTop goes negative. Nothing is moved by script, so scrolling stays
  // on the compositor and keeps the system physics.
  const pull = useTransform(scrollY, (v) => Math.max(-v, 0));
  const spinnerOpacity = useTransform(pull, [0, PULL_TRIGGER * 0.6, PULL_TRIGGER], [0, 0.4, 1]);
  const spinnerRotate = useTransform(pull, [0, PULL_TRIGGER], [0, 270]);
  const spinnerY = useTransform(pull, (v) => Math.min(v, PULL_TRIGGER) - 36);
  const [refreshing, setRefreshing] = useState(false);
  const dragging = useRef(false);
  const armed = useRef(false);

  const refresh = onRefresh ?? (() => queryClient.refetchQueries({ queryKey: ['pwa'], type: 'active' }));

  useMotionValueEvent(pull, 'change', (distance) => {
    if (!refreshable || refreshing || !dragging.current) return;
    if (!armed.current && distance >= PULL_TRIGGER) {
      armed.current = true;
      haptic();
    } else if (armed.current && distance < PULL_TRIGGER * 0.8) {
      armed.current = false;
    }
  });

  const onTouchStart = () => {
    dragging.current = true;
    armed.current = false;
  };

  const onTouchEnd = async () => {
    dragging.current = false;
    if (!armed.current || refreshing) return;
    armed.current = false;
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  if (fill) {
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

  return (
    <div className="app-screen">
      <header className="app-navbar">
        <motion.div className="app-navbar-bg" style={{ opacity: barBackground }} />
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
