import {
  createContext,
  memo,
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
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from 'framer-motion';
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
const MAX_STACK_DEPTH = 12;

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
const TOP_LAYER_CONTEXT = { isTop: true } as const;
const HIDDEN_LAYER_CONTEXT = { isTop: false } as const;
const LayerContext = createContext<{ isTop: boolean }>(TOP_LAYER_CONTEXT);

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
  width: number;
  animating: boolean;
  fade: boolean;
  render: (location: Location) => ReactNode;
  swipeEnabled: boolean;
  onSwipeStart: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

const Layer = memo(function Layer({
  location,
  role,
  topX,
  width,
  animating,
  fade,
  render,
  swipeEnabled,
  onSwipeStart,
}: LayerProps) {
  const widthRef = useRef(width);
  widthRef.current = width;

  const belowX = useTransform(topX, (v) => {
    const w = Math.max(widthRef.current, 1);
    const progress = Math.min(Math.max(v / w, 0), 1);
    return -w * PARALLAX * (1 - progress);
  });
  const shade = useTransform(topX, (v) => {
    const w = Math.max(widthRef.current, 1);
    const progress = Math.min(Math.max(v / w, 0), 1);
    return 0.28 * (1 - progress);
  });
  const zero = useMotionValue(0);

  const x = role === 'top' ? topX : role === 'below' ? belowX : zero;
  const layerContext = role === 'top' ? TOP_LAYER_CONTEXT : HIDDEN_LAYER_CONTEXT;

  return (
    <motion.div
      className={fade ? 'app-layer app-layer--fade' : 'app-layer'}
      data-role={role}
      data-animating={animating ? 'true' : undefined}
      style={{ x, visibility: role === 'hidden' ? 'hidden' : 'visible', zIndex: role === 'top' ? 2 : 1 }}
      aria-hidden={role !== 'top'}
    >
      <LayerContext.Provider value={layerContext}>{render(location)}</LayerContext.Provider>
      {role === 'below' && <motion.div className="app-layer-shade" style={{ opacity: shade }} />}
      {role === 'top' && swipeEnabled && <div className="app-edge" onPointerDown={onSwipeStart} />}
    </motion.div>
  );
});

export function Stack({ render }: { render: (location: Location) => ReactNode }) {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const topX = useMotionValue(0);

  const [entries, setEntries] = useState<Location[]>(() => [location]);
  const [leaving, setLeaving] = useState<Location | null>(null);
  const [fadeKey, setFadeKey] = useState<string | null>(null);
  const [swipeBlocked, setSwipeBlocked] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(screenWidth);

  const swipedBack = useRef(false);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;
  const lastKey = useRef(location.key);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const animIdRef = useRef(0);
  const swipeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const updateWidth = () => setViewportWidth(screenWidth());
    window.addEventListener('resize', updateWidth);
    window.addEventListener('orientationchange', updateWidth);
    return () => {
      window.removeEventListener('resize', updateWidth);
      window.removeEventListener('orientationchange', updateWidth);
    };
  }, []);

  useEffect(() => {
    return () => {
      swipeCleanupRef.current?.();
      swipeCleanupRef.current = null;
      animRef.current?.stop();
      animRef.current = null;
    };
  }, []);

  const runTransition = useCallback(
    (target: number, duration: number, onComplete?: () => void) => {
      animRef.current?.stop();
      const id = ++animIdRef.current;
      setAnimating(true);
      const controls = animate(topX, target, { duration, ease: IOS_EASE });
      animRef.current = controls;
      void controls.then(() => {
        if (animIdRef.current !== id) return;
        animRef.current = null;
        onComplete?.();
        setAnimating(false);
      });
    },
    [topX]
  );

  // React to router changes: push, pop (button, gesture or system back) and tab switches.
  useLayoutEffect(() => {
    if (location.key === lastKey.current) return;
    lastKey.current = location.key;
    const width = screenWidth();

    if (navType === 'PUSH' && !isTabRoot(location.pathname)) {
      const next = [...entriesRef.current, location];
      setEntries(next.length > MAX_STACK_DEPTH ? next.slice(next.length - MAX_STACK_DEPTH) : next);
      topX.set(width);
      runTransition(0, PUSH_DURATION);
      return;
    }

    if (navType === 'POP') {
      const prev = entriesRef.current;
      const index = prev.findIndex((e) => e.key === location.key);
      if (index === -1) {
        // Jumped outside the known stack (e.g. a reload): start over from here.
        animRef.current?.stop();
        topX.set(0);
        setAnimating(false);
        setEntries([location]);
        return;
      }
      const popped = prev[prev.length - 1];
      if (swipedBack.current) {
        swipedBack.current = false;
        topX.set(0);
        setAnimating(false);
      } else if (popped && popped.key !== location.key) {
        setLeaving(popped);
        topX.set(0);
        runTransition(width, PUSH_DURATION, () => {
          setLeaving(null);
          topX.set(0);
        });
      }
      setEntries(prev.slice(0, index + 1));
      return;
    }

    // REPLACE, or a push to a tab root: switch tabs with a short crossfade.
    animRef.current?.stop();
    topX.set(0);
    setAnimating(false);
    setEntries([location]);
    setFadeKey(location.key);
  }, [location, navType, runTransition, topX]);

  const back = useCallback(
    (fallback = '/dashboard') => {
      if (entriesRef.current.length > 1) navigate(-1);
      else navigate(fallback, { replace: true });
    },
    [navigate]
  );

  // Edge swipe: drag from the left edge to reveal the previous screen.
  const onSwipeStart = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (entriesRef.current.length < 2 || leavingRef.current) return;
      swipeCleanupRef.current?.();
      animRef.current?.stop();

      const width = screenWidth();
      const startX = event.clientX;
      let lastX = startX;
      let lastT = performance.now();
      let velocity = 0;
      event.currentTarget.setPointerCapture(event.pointerId);
      setAnimating(true);

      const move = (e: PointerEvent) => {
        const now = performance.now();
        velocity = (e.clientX - lastX) / Math.max(now - lastT, 1);
        lastX = e.clientX;
        lastT = now;
        topX.set(Math.min(Math.max(e.clientX - startX, 0), width));
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
      };

      const end = () => {
        cleanup();
        swipeCleanupRef.current = null;
        const progress = topX.get() / Math.max(width, 1);
        if (progress > 0.35 || (velocity > 0.45 && progress > 0.05)) {
          haptic();
          runTransition(width, 0.28, () => {
            swipedBack.current = true;
            navigate(-1);
          });
        } else {
          runTransition(0, 0.3);
        }
      };

      swipeCleanupRef.current = cleanup;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    },
    [navigate, runTransition, topX]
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
              width={viewportWidth}
              animating={animating && (role === 'top' || role === 'below')}
              fade={entry.key === fadeKey}
              render={render}
              swipeEnabled={role === 'top' && layers.length > 1 && !leaving && !swipeBlocked}
              onSwipeStart={onSwipeStart}
            />
          );
        })}
      </div>
    </StackContext.Provider>
  );
}
