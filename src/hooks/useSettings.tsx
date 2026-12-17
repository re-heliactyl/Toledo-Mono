import { createContext, useContext, useRef, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';

export interface PublicSettingsFeatures {
  adventCalendar?: boolean;
  boosts?: boolean;
  christmasEffects?: boolean;
  coinTransfer?: boolean;
  desktopApp?: boolean;
  godPackVpnAccess?: boolean;
  promoBanners?: boolean;
  referrals?: boolean;
  referralGodPackReward?: boolean;
  staking?: boolean;
  [key: string]: boolean | undefined;
}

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

export interface PublicSettings {
  name?: string;
  logo?: string;
  domain?: string;
  console?: string;
  skyport?: string;
  panelUrl?: string;
  pterodactyl?: string;
  features?: PublicSettingsFeatures;
  promotions?: {
    banners?: PromoBannersSettings;
  };
  referrals?: ReferralSettings;
  [key: string]: unknown;
}

export interface SettingsContextValue {
  settings: PublicSettings | undefined;
  isLoading: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function readCachedSettings(): PublicSettings | undefined {
  try {
    const cached = localStorage.getItem('site_settings');
    return cached ? (JSON.parse(cached) as PublicSettings) : undefined;
  } catch {
    return undefined;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const lastUsableRef = useRef<PublicSettings | undefined>(readCachedSettings());

  const { data, isLoading, isError } = useQuery<PublicSettings>({
    queryKey: ['settings'],
    queryFn: async () => {
      const fresh = (unwrapApiResponse(await apiClient.GET('/api/v5/settings')) ?? {}) as PublicSettings;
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
