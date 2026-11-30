import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { applyTheme, getCachedTheme, DEFAULT_THEME_ID, THEME_STORAGE_KEY } from '@/lib/themes';
import { queryKeys } from '@/lib/queryKeys';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.theme(),
    queryFn: async () => {
      const { data } = await axios.get('/api/v5/theme');
      return data;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const effectiveTheme = data?.effectiveTheme || getCachedTheme() || DEFAULT_THEME_ID;

  useEffect(() => {
    applyTheme(effectiveTheme);
  }, [effectiveTheme]);

  const mutation = useMutation({
    mutationFn: async (theme) => {
      const { data } = await axios.put('/api/v5/account/theme', { theme });
      return data;
    },
    onSuccess: (payload) => {
      const { success: _success, ...themeState } = payload;
      queryClient.setQueryData(queryKeys.theme(), themeState);
    },
  });

  // Called by the authenticated shell: a theme resolved while anonymous
  // (before login) must be re-resolved for the signed-in user.
  const syncSession = useCallback(() => {
    const current = queryClient.getQueryData(queryKeys.theme());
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
    queryClient.setQueryData(queryKeys.theme(), (prev) => (
      prev ? { ...prev, user: null } : prev
    ));
    queryClient.invalidateQueries({ queryKey: queryKeys.theme() });
  }, [queryClient]);

  const value = useMemo(() => ({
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

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
