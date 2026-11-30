import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSettings } from './useSettings';

// Seasonal decorations, enabled by the operator through `[seasonal]` in
// config.toml (exposed as `features.christmasEffects`). Each visitor can hide
// them; the choice is remembered on the device.

const Snowfall = lazy(() => import('@/components/seasonal/Snowfall'));

const HIDE_STORAGE_KEY = 'toledo_hide_seasonal';
const SeasonalContext = createContext({ available: false, active: false, toggle: () => {} });

function readHidden() {
  try {
    return localStorage.getItem(HIDE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function SeasonalProvider({ children }) {
  const { settings } = useSettings();
  const [hidden, setHidden] = useState(readHidden);
  const reducedMotion = usePrefersReducedMotion();

  const available = settings?.features?.christmasEffects === true;
  const active = available && !hidden;

  const toggle = useCallback(() => {
    setHidden((current) => {
      const next = !current;
      try {
        localStorage.setItem(HIDE_STORAGE_KEY, String(next));
      } catch {
        // Storage unavailable: the choice lasts for this page view only.
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ available, active, toggle }), [available, active, toggle]);

  return (
    <SeasonalContext.Provider value={value}>
      {children}
      {active && !reducedMotion && (
        <Suspense fallback={null}>
          <Snowfall />
        </Suspense>
      )}
    </SeasonalContext.Provider>
  );
}

export function useSeasonal() {
  return useContext(SeasonalContext);
}
