import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api';
import { applyTheme, getCachedTheme, DEFAULT_THEME_ID, THEME_STORAGE_KEY, type ThemeId } from '@/lib/themes';
import { queryKeys } from '@/lib/queryKeys';

export interface ThemePreviewPalette {
  layout: 'classic' | 'inset';
  background: string;
  surface: string;
  border: string;
  accent: string;
  muted: string;
}

export interface ThemeDescriptor {
  id: ThemeId;
  name?: string;
  description?: string;
  preview?: ThemePreviewPalette;
}

export interface ThemeUserState {
  selectedTheme?: ThemeId | null;
  canCustomize?: boolean;
}

export interface ThemeApiPayload {
  themes?: ThemeDescriptor[];
  defaultTheme?: ThemeId;
  allowUserThemes?: boolean;
  effectiveTheme?: ThemeId;
  user?: ThemeUserState | null;
}

export interface ThemeContextValue {
  isLoading: boolean;
  themes: ThemeDescriptor[];
  defaultTheme: ThemeId;
  allowUserThemes: boolean;
  effectiveTheme: ThemeId;
  selectedTheme: ThemeId | null;
  canCustomize: boolean;
  setUserTheme: (theme: ThemeId | null) => Promise<ThemeApiPayload & { success?: boolean }>;
  isSaving: boolean;
  syncSession: () => void;
  resetSession: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<ThemeApiPayload>({
    queryKey: queryKeys.theme(),
    queryFn: async () => {
      const result = await apiClient.GET('/api/v5/theme');
      return (unwrapApiResponse(result, 'Failed to load theme settings') ?? {}) as ThemeApiPayload;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const effectiveTheme: ThemeId = data?.effectiveTheme || getCachedTheme() || DEFAULT_THEME_ID;

  useEffect(() => {
    applyTheme(effectiveTheme);
  }, [effectiveTheme]);

  const mutation = useMutation<ThemeApiPayload & { success?: boolean }, Error, ThemeId | null>({
    mutationFn: async (theme) => {
      const result = await apiClient.PUT('/api/v5/account/theme', {
        body: { theme },
      });
      return (unwrapApiResponse(result, 'Failed to update theme') ?? {}) as ThemeApiPayload & { success?: boolean };
    },
    onSuccess: (payload) => {
      const { success: _success, ...themeState } = payload;
      queryClient.setQueryData<ThemeApiPayload>(queryKeys.theme(), themeState);
    },
  });

  // Called by the authenticated shell: a theme resolved while anonymous
  // (before login) must be re-resolved for the signed-in user.
  const syncSession = useCallback(() => {
    const current = queryClient.getQueryData<ThemeApiPayload>(queryKeys.theme());
    if (!current || current.user === null) {
      queryClient.invalidateQueries({ queryKey: queryKeys.theme() });
    }
  }, [queryClient]);

  const resetSession = useCallback(() => {
    try {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    queryClient.setQueryData<ThemeApiPayload | undefined>(queryKeys.theme(), (prev) =>
      prev ? { ...prev, user: null } : prev
    );
    queryClient.invalidateQueries({ queryKey: queryKeys.theme() });
  }, [queryClient]);

  const value = useMemo<ThemeContextValue>(() => ({
    isLoading,
    themes: data?.themes || [],
    defaultTheme: data?.defaultTheme || DEFAULT_THEME_ID,
    allowUserThemes: data?.allowUserThemes ?? false,
    effectiveTheme,
    selectedTheme: data?.user?.selectedTheme ?? null,
    canCustomize: data?.user?.canCustomize === true,
    setUserTheme: mutation.mutateAsync,
    isSaving: mutation.isPending,
    syncSession,
    resetSession,
  }), [data, isLoading, effectiveTheme, mutation.mutateAsync, mutation.isPending, syncSession, resetSession]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
