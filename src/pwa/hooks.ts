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
