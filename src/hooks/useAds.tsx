import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { queryKeys } from '@/lib/queryKeys';
import { useSessionUserId } from '@/lib/sessionCache';

export type AdSlotKey =
  | 'vitrine_footer'
  | 'afk_banner'
  | 'afk_native'
  | 'dashboard_store_bottom'
  | 'sidebar_desktop';

export type AdFreeReason =
  | 'god_pack'
  | 'upgraded_pack'
  | 'auto_renew'
  | 'role'
  | 'manual'
  | null;

export type AdSlotConfig = components['schemas']['adsSlotConfigResponse'];
export type AdsConfig = components['schemas']['adsConfigResponse'];

export interface AdsContextValue {
  adsConfig: AdsConfig | undefined;
  isLoading: boolean;
  isTabHidden: boolean;
  canShowAds: boolean;
  refreshAdsConfig: () => Promise<void>;
}

const AdsContext = createContext<AdsContextValue | null>(null);

function isBrowserDntEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.doNotTrack === '1';
}

export function AdsProvider({ children }: { children: ReactNode }) {
  const sessionUserId = useSessionUserId();
  const queryClient = useQueryClient();
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const { data: adsConfig, isLoading } = useQuery<AdsConfig>({
    queryKey: queryKeys.ads.config(sessionUserId),
    queryFn: async () => {
      const result = await apiClient.GET('/api/ads/config');
      const data = unwrapApiResponse(result);
      if (!data) {
        throw new Error('Failed to load ads configuration');
      }
      return data;
    },
    staleTime: 60_000,
    retry: 1,
  });

  const refreshAdsConfig = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['ads', 'config'] });
  }, [queryClient]);

  const dntSuppressed = Boolean(
    adsConfig?.respectDnt && (adsConfig.dntActive || isBrowserDntEnabled()),
  );
  const canShowAds = Boolean(
    adsConfig &&
      adsConfig.enabled &&
      !adsConfig.adFree &&
      !dntSuppressed &&
      adsConfig.adsterra?.enabled,
  );

  return (
    <AdsContext.Provider
      value={{
        adsConfig,
        isLoading,
        isTabHidden,
        canShowAds,
        refreshAdsConfig,
      }}
    >
      {children}
    </AdsContext.Provider>
  );
}

export function useAds(): AdsContextValue {
  const context = useContext(AdsContext);
  if (!context) {
    throw new Error('useAds must be used within an AdsProvider');
  }
  return context;
}
