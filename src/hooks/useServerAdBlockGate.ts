import { useSettings } from '@/hooks/useSettings';
import {
  isAdsConfigBlocked as checkAdsConfigBlocked,
  useAds,
  type AdsConfig,
} from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';

export type ServerAdBlockGateSurface = 'web' | 'pwa';

export interface ServerAdBlockGateState {
  adsConfig: AdsConfig | undefined;
  adsConfigError: boolean;
  isBlocked: boolean;
  isPendingCheck: boolean;
  isChecking: boolean;
  recheck: () => void;
}

export function useServerAdBlockGate(
  surface: ServerAdBlockGateSurface,
): ServerAdBlockGateState {
  const isPwa = surface === 'pwa';
  const { settings } = useSettings();
  const {
    adsConfig,
    isLoading: adsConfigLoading,
    isError: adsConfigError,
    isNetworkError: adsConfigNetworkError,
    refetchAdsConfig,
    isKnownAdFree,
  } = useAds();
  const {
    adBlockDetected,
    checked: adBlockChecked,
    isChecking: isCheckingAdBlock,
    recheck: recheckAdBlock,
  } = useAdBlockDetector(
    isPwa ? (adsConfig?.enabledOnPwa ? adsConfig : undefined) : adsConfig,
  );

  const adsEnabledHint = settings
    ? Boolean(
        isPwa
          ? settings.features?.adsEnabled && settings.features?.adsOnPwa
          : settings.features?.adsEnabled,
      )
    : undefined;
  const isAdsConfigBlocked =
    !isKnownAdFree &&
    checkAdsConfigBlocked(adsConfigError, !adsConfig, {
      isNetworkError: adsConfigNetworkError,
      adsEnabledHint,
    });
  const gateEnabled = Boolean(
    !isKnownAdFree &&
      adsConfig?.enabled &&
      (!isPwa || adsConfig.enabledOnPwa) &&
      adsConfig.antiAdblock?.enabled &&
      adsConfig.antiAdblock?.blockServersIfAdblock,
  );
  const isBlocked = Boolean((gateEnabled && adBlockDetected) || isAdsConfigBlocked);
  const isPendingCheck = Boolean(
    !isKnownAdFree &&
      !isBlocked &&
      ((gateEnabled && !adBlockChecked) || (adsConfigLoading && adsEnabledHint === true)),
  );

  const recheck = () => {
    if (adsConfigError) {
      void refetchAdsConfig();
    }
    void recheckAdBlock({ manual: true });
  };

  return {
    adsConfig,
    adsConfigError,
    isBlocked,
    isPendingCheck,
    isChecking: isCheckingAdBlock,
    recheck,
  };
}
