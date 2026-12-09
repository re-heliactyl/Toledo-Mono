import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate, useNavigationType, type Location } from 'react-router-dom';
import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion';
import { haptic } from '../haptics';

/*
 * iOS-style navigation stack.
 *
 * Every pushed screen stays mounted under the one above it, so going back is
 * instant and keeps its scroll position. A single motion value (`topX`, the
 * horizontal offset of the top screen) drives both the top screen and the
 * parallax of the screen below it, for push, pop and the edge swipe.
 */

/** Screens reachable from the tab bar: switching between them resets the stack. */
export const TAB_ROOTS = ['/dashboard', '/servers', '/wallet', '/rewards', '/account'];

export function isTabRoot(pathname: string): boolean {
  return TAB_ROOTS.includes(pathname);
}

// Apple's default navigation curve.
export const IOS_EASE = [0.32, 0.72, 0, 1] as const;
const PUSH_DURATION = 0.42;
const PARALLAX = 0.3;

interface StackContextValue {
  /** Go back one screen; from a deep link with no history, go to `fallback`. */
  back: (fallback?: string) => void;
  canGoBack: boolean;
  /** Turns the edge swipe off (e.g. while an editor has unsaved changes). */
  setSwipeBlocked: (blocked: boolean) => void;
}

const StackContext = createContext<StackContextValue>({ back: () => undefined, canGoBack: false, setSwipeBlocked: () => undefined });

export function useStack(): StackContextValue {
  return useContext(StackContext);
}

/** True for the screen currently on top (used to pause work on hidden screens). */
const LayerContext = createContext<{ isTop: boolean }>({ isTop: true });

export function useIsTopScreen(): boolean {
  return useContext(LayerContext).isTop;
}

function screenWidth(): number {
  return typeof window === 'undefined' ? 390 : window.innerWidth;
}

interface LayerProps {
  location: Location;
  role: 'top' | 'below' | 'hidden';
  topX: MotionValue<number>;
  fade: boolean;
  render: (location: Location) => ReactNode;
  swipeEnabled: boolean;
  onSwipeStart: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

function Layer({ location, role, topX, fade, render, swipeEnabled, onSwipeStart }: LayerProps) {
  const width = screenWidth();
  const belowX = useTransform(topX, [0, width], [-width * PARALLAX, 0]);
  const shade = useTransform(topX, [0, width], [0.28, 0]);
  const zero = useMotionValue(0);

  const x = role === 'top' ? topX : role === 'below' ? belowX : zero;

  return (
    <motion.div
      className={fade ? 'app-layer app-layer--fade' : 'app-layer'}
      data-role={role}
      style={{ x, visibility: role === 'hidden' ? 'hidden' : 'visible', zIndex: role === 'top' ? 2 : 1 }}
      aria-hidden={role !== 'top'}
    >
      <LayerContext.Provider value={{ isTop: role === 'top' }}>{render(location)}</LayerContext.Provider>
      {role === 'below' && <motion.div className="app-layer-shade" style={{ opacity: shade }} />}
      {role === 'top' && swipeEnabled && <div className="app-edge" onPointerDown={onSwipeStart} />}
    </motion.div>
  );
}

export function Stack({ render }: { render: (location: Location) => ReactNode }) {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const topX = useMotionValue(0);

  const [entries, setEntries] = useState<Location[]>(() => [location]);
  const [leaving, setLeaving] = useState<Location | null>(null);
  const [fadeKey, setFadeKey] = useState<string | null>(null);
  const [swipeBlocked, setSwipeBlocked] = useState(false);
  const swipedBack = useRef(false);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const lastKey = useRef(location.key);

  // React to router changes: push, pop (button, gesture or system back) and tab switches.
  useLayoutEffect(() => {
    if (location.key === lastKey.current) return;
    lastKey.current = location.key;
    const width = screenWidth();

    if (navType === 'PUSH' && !isTabRoot(location.pathname)) {
      setEntries([...entriesRef.current, location]);
      topX.set(width);
      animate(topX, 0, { duration: PUSH_DURATION, ease: IOS_EASE });
      return;
    }

    if (navType === 'POP') {
      const prev = entriesRef.current;
      const index = prev.findIndex((e) => e.key === location.key);
      if (index === -1) {
        // Jumped outside the known stack (e.g. a reload): start over from here.
        topX.set(0);
        setEntries([location]);
        return;
      }
      const popped = prev[prev.length - 1];
      if (swipedBack.current) {
        swipedBack.current = false;
        topX.set(0);
      } else if (popped && popped.key !== location.key) {
        setLeaving(popped);
        topX.set(0);
        animate(topX, width, { duration: PUSH_DURATION, ease: IOS_EASE }).then(() => {
          setLeaving(null);
          topX.set(0);
        });
      }
      setEntries(prev.slice(0, index + 1));
      return;
    }

    // REPLACE, or a push to a tab root: switch tabs with a short crossfade.
    topX.set(0);
    setEntries([location]);
    setFadeKey(location.key);
  }, [location, navType, topX]);

  const back = useCallback(
    (fallback = '/dashboard') => {
      if (entries.length > 1) navigate(-1);
      else navigate(fallback, { replace: true });
    },
    [entries.length, navigate]
  );

  // Edge swipe: drag from the left edge to reveal the previous screen.
  const onSwipeStart = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (entries.length < 2 || leaving) return;
      const width = screenWidth();
      const startX = event.clientX;
      let lastX = startX;
      let lastT = performance.now();
      let velocity = 0;
      event.currentTarget.setPointerCapture(event.pointerId);

      const move = (e: PointerEvent) => {
        const now = performance.now();
        velocity = (e.clientX - lastX) / Math.max(now - lastT, 1);
        lastX = e.clientX;
        lastT = now;
        topX.set(Math.min(Math.max(e.clientX - startX, 0), width));
      };
      const end = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        const progress = topX.get() / width;
        if (progress > 0.35 || (velocity > 0.45 && progress > 0.05)) {
          haptic();
          animate(topX, width, { duration: 0.28, ease: IOS_EASE }).then(() => {
            swipedBack.current = true;
            navigate(-1);
          });
        } else {
          animate(topX, 0, { duration: 0.3, ease: IOS_EASE });
        }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
    [entries.length, leaving, navigate, topX]
  );

  useEffect(() => {
    if (!fadeKey) return;
    const timer = setTimeout(() => setFadeKey(null), 300);
    return () => clearTimeout(timer);
  }, [fadeKey]);

  const layers = leaving ? [...entries, leaving] : entries;
  const value = useMemo(() => ({ back, canGoBack: entries.length > 1, setSwipeBlocked }), [back, entries.length]);

  return (
    <StackContext.Provider value={value}>
      <div className="app-stack">
        {layers.map((entry, i) => {
          const fromTop = layers.length - 1 - i;
          const role = fromTop === 0 ? 'top' : fromTop === 1 ? 'below' : 'hidden';
          return (
            <Layer
              key={entry.key}
              location={entry}
              role={role}
              topX={topX}
              fade={entry.key === fadeKey}
              render={render}
              swipeEnabled={layers.length > 1 && !leaving && !swipeBlocked}
              onSwipeStart={onSwipeStart}
            />
          );
        })}
      </div>
    </StackContext.Provider>
  );
}
