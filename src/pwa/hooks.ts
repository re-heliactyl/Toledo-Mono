import { useEffect, useState } from 'react';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { resolveErrorDetails } from '@/lib/errorCatalog';
import { haptic } from './haptics';

/**
 * Mutation wrapper for user actions: success haptic + optional toast,
 * readable error toast, and refresh of the affected queries.
 */
export function useAction<TInput = void, TResult = unknown>(
  fn: (input: TInput) => Promise<TResult>,
  options: {
    success?: string | ((result: TResult, input: TInput) => string | null);
    error?: string;
    invalidate?: QueryKey[];
    onSuccess?: (result: TResult, input: TInput) => void;
  } = {}
) {
  const queryClient = useQueryClient();
  return useMutation<TResult, unknown, TInput>({
    mutationFn: fn,
    onSuccess: async (result, input) => {
      haptic('success');
      const message = typeof options.success === 'function' ? options.success(result, input) : options.success;
      if (message) toast.success(message);
      options.onSuccess?.(result, input);
      await Promise.all((options.invalidate ?? []).map((key) => queryClient.invalidateQueries({ queryKey: key })));
    },
    onError: (error) => {
      haptic('warning');
      toast.error(resolveErrorDetails(error, options.error ?? 'Something went wrong').message);
    },
  });
}

/**
 * Returns a debounced copy of `value` that updates after `delayMs` of inactivity.
 */
export function useDebouncedValue<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);

  return debounced;
}

/**
 * True while the app is on screen. Locking the phone, switching apps, or going
 * to the home screen all flip it to false so polling/AFK work can pause.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === 'visible');
    const hide = () => setVisible(false);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  return visible;
}
