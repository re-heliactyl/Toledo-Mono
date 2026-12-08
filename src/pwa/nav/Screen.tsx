import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { motion, useMotionValue, useScroll, useTransform, animate } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, LoaderCircle } from 'lucide-react';
import { haptic } from '../haptics';
import { IOS_EASE, useStack } from './Stack';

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

  // Pull to refresh.
  const pull = useMotionValue(0);
  const spinnerOpacity = useTransform(pull, [0, PULL_TRIGGER * 0.6, PULL_TRIGGER], [0, 0.4, 1]);
  const spinnerRotate = useTransform(pull, [0, PULL_TRIGGER], [0, 270]);
  const spinnerY = useTransform(pull, (v) => v - 36);
  const [refreshing, setRefreshing] = useState(false);
  const touch = useRef<{ startY: number; active: boolean; armed: boolean } | null>(null);

  const refresh = onRefresh ?? (() => queryClient.refetchQueries({ queryKey: ['pwa'], type: 'active' }));

  const onTouchStart = (e: TouchEvent) => {
    if (!refreshable || refreshing) return;
    const el = scroller.current;
    touch.current = { startY: e.touches[0].clientY, active: (el?.scrollTop ?? 0) <= 0, armed: false };
  };

  const onTouchMove = (e: TouchEvent) => {
    const t = touch.current;
    if (!t?.active) return;
    const dy = e.touches[0].clientY - t.startY;
    if (dy <= 0) {
      pull.set(0);
      return;
    }
    // Rubber band: the further you pull, the harder it gets.
    const distance = Math.min(dy * 0.5, PULL_TRIGGER * 1.6);
    pull.set(distance);
    if (!t.armed && distance >= PULL_TRIGGER) {
      t.armed = true;
      haptic();
    } else if (t.armed && distance < PULL_TRIGGER) {
      t.armed = false;
    }
  };

  const onTouchEnd = async () => {
    const t = touch.current;
    touch.current = null;
    if (!t?.active) return;
    if (t.armed) {
      setRefreshing(true);
      animate(pull, 52, { duration: 0.25, ease: IOS_EASE });
      try {
        await refresh();
      } finally {
        setRefreshing(false);
        animate(pull, 0, { duration: 0.35, ease: IOS_EASE });
      }
    } else {
      animate(pull, 0, { duration: 0.3, ease: IOS_EASE });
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

      <motion.div className="app-ptr" style={{ opacity: spinnerOpacity, y: spinnerY }}>
        {refreshing ? (
          <LoaderCircle size={20} className="app-spin" />
        ) : (
          <motion.span style={{ rotate: spinnerRotate, display: 'grid' }}>
            <LoaderCircle size={20} />
          </motion.span>
        )}
      </motion.div>

      <div
        ref={scroller}
        className="app-scroll"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <motion.div style={{ y: pull }}>
          <div className="app-largetitle">
            <h1 className="app-title">{title}</h1>
            {subtitle && <p className="app-subtitle">{subtitle}</p>}
          </div>
          {children}
        </motion.div>
      </div>
    </div>
  );
}
