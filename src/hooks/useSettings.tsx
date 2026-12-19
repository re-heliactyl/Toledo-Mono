import { createContext, useContext, useRef, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { parseCachedPublicSettings, parsePublicSettings, type PublicSettings } from '@/lib/publicSettings';

export interface PromoBannersSettings {
  enabled: boolean;
  ramWarningEnabled: boolean;
  ramThresholdPercent: number;
  renewalPromptEnabled: boolean;
  veteranAccountDays: number;
}

export interface ReferralSettings {
  enabled: boolean;
  referrerCoins: number;
  claimerCoins: number;
  godPackReward: {
    enabled: boolean;
    requiredReferrals: number;
    trialDays: number;
    discountPercent: number;
    promoCodeValidDays: number;
  };
}

export type { PublicSettings, PublicSettingsFeatures } from '@/lib/publicSettings';

export interface SettingsContextValue {
  settings: PublicSettings | undefined;
  isLoading: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function readCachedSettings(): PublicSettings | undefined {
  try {
    return parseCachedPublicSettings(localStorage.getItem('site_settings'));
  } catch {
    return undefined;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const lastUsableRef = useRef<PublicSettings | undefined>(readCachedSettings());

  const { data, isLoading, isError } = useQuery<PublicSettings>({
    queryKey: ['settings'],
    queryFn: async () => {
      const fresh = parsePublicSettings(unwrapApiResponse(await apiClient.GET('/api/v5/settings')));
      if (!fresh) throw new Error('Invalid public settings response');
      lastUsableRef.current = fresh;
      try {
        localStorage.setItem('site_settings', JSON.stringify(fresh));
      } catch {
        // Ignore storage failures
      }
      return fresh;
    },
    // Cached copy renders instantly but is always revalidated, so operator
    // changes in config.toml (feature toggles) reach returning visitors.
    placeholderData: () => lastUsableRef.current,
    staleTime: 5 * 60 * 1000,
  });

  const settings = data ?? (isError ? lastUsableRef.current : undefined);

  return (
    <SettingsContext.Provider value={{ settings, isLoading }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
