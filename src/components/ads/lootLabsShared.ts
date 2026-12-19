import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { apiClient, getApiErrorMessage, unwrapApiResponse } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { AdsConfig } from '@/hooks/useAds';

export function formatRemainingTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function getSafeLootLabsRedirect(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  try {
    const target = new URL(rawUrl);
    // The backend validates LootLabs and configured redirect hosts. The client
    // additionally rejects executable schemes and embedded credentials.
    if (target.protocol === 'https:' && !target.username && !target.password) {
      return target.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function useLootLabsEarn(params: {
  adsConfig: AdsConfig | undefined;
  variant: 'coins' | 'renewal';
  serverId?: string;
  requirePwaEnabled?: boolean;
}) {
  const { adsConfig, variant, serverId, requirePwaEnabled } = params;
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledQueryRef = useRef<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const pwaAllowed = !requirePwaEnabled || Boolean(adsConfig?.enabledOnPwa);
  const lootlabsEnabled = Boolean(
    pwaAllowed && adsConfig?.enabled && adsConfig?.lootlabs?.enabled,
  );

  const { data: status, isLoading } = useQuery({
    queryKey: queryKeys.ads.lootlabsStatus,
    queryFn: async () => {
      const result = await apiClient.GET('/api/ads/lootlabs/status');
      return unwrapApiResponse(result);
    },
    enabled: lootlabsEnabled,
    staleTime: 15_000,
    retry: 1,
  });

  useEffect(() => {
    setCooldownSeconds(status?.cooldownRemainingSeconds ?? 0);
  }, [status?.cooldownRemainingSeconds]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.ads.lootlabsStatus });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds, queryClient]);

  // Handle redirect completion feedback (?lootlabs=success or ?lootlabs_session=<token>)
  useEffect(() => {
    if (!lootlabsEnabled) return;
    const resultFlag = searchParams.get('lootlabs');
    const sessionToken = searchParams.get('lootlabs_session');
    const marker = `${resultFlag ?? ''}:${sessionToken ?? ''}`;
    if (!resultFlag && !sessionToken) return;
    if (handledQueryRef.current === marker) return;
    handledQueryRef.current = marker;

    const clearParams = () => {
      const next = new URLSearchParams(searchParams);
      next.delete('lootlabs');
      next.delete('lootlabs_session');
      next.delete('coins');
      next.delete('hours');
      setSearchParams(next, { replace: true });
    };

    if (resultFlag === 'success') {
      toast.success(
        variant === 'renewal'
          ? 'LootLabs task completed — your server extension is being processed.'
          : 'LootLabs task completed — your reward is being credited.',
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.ads.lootlabsStatus });
      if (serverId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.servers.renewal(serverId) });
      }
      clearParams();
      return;
    }

    if (sessionToken && /^[a-f0-9]{64}$/i.test(sessionToken)) {
      let cancelled = false;
      const pollSession = async (attemptsLeft: number) => {
        if (cancelled) return;
        try {
          const sessionData = unwrapApiResponse(
            await apiClient.GET('/api/ads/lootlabs/session/{token}', {
              params: { path: { token: sessionToken } },
            }),
          );
          if (!sessionData || cancelled) return;
          if (sessionData.status === 'completed') {
            if (sessionData.purpose === 'server_renewal') {
              toast.success(
                `Server extended by +${sessionData.renewalExtensionHours}h via LootLabs!`,
              );
              if (serverId) {
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.servers.renewal(serverId),
                });
              }
            } else {
              toast.success(`Reward credited: +${sessionData.rewardCoins} coins!`);
            }
            void queryClient.invalidateQueries({ queryKey: queryKeys.ads.lootlabsStatus });
            clearParams();
            return;
          }
          if (
            (sessionData.status === 'pending' || sessionData.status === 'verified') &&
            attemptsLeft > 0
          ) {
            window.setTimeout(() => {
              void pollSession(attemptsLeft - 1);
            }, 1500);
            return;
          }
          if (sessionData.status === 'expired' || sessionData.status === 'rejected') {
            toast.error('LootLabs session expired or could not be verified.');
            clearParams();
          }
        } catch {
          clearParams();
        }
      };

      void pollSession(10);
      return () => {
        cancelled = true;
      };
    }
  }, [
    lootlabsEnabled,
    searchParams,
    setSearchParams,
    queryClient,
    serverId,
    variant,
  ]);

  const startMutation = useMutation({
    mutationFn: async () => {
      const body =
        variant === 'renewal' && serverId
          ? { purpose: 'server_renewal' as const, serverId }
          : { purpose: 'coins' as const };
      const result = await apiClient.POST('/api/ads/lootlabs/start', { body });
      return unwrapApiResponse(result);
    },
    onSuccess: (data) => {
      const target = getSafeLootLabsRedirect(data?.url);
      if (target) {
        window.location.href = target;
        return;
      }
      toast.error('Unable to start LootLabs task right now.');
      void queryClient.invalidateQueries({ queryKey: queryKeys.ads.lootlabsStatus });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Unable to start LootLabs task right now.'));
      void queryClient.invalidateQueries({ queryKey: queryKeys.ads.lootlabsStatus });
    },
  });

  return {
    lootlabsEnabled,
    status,
    isLoading,
    cooldownSeconds,
    startMutation,
    remainingToday: status?.remainingToday ?? 0,
    dailyLimit: status?.dailyLimit ?? adsConfig?.lootlabs?.dailyLimit ?? 3,
    rewardCoins: status?.rewardCoins ?? adsConfig?.lootlabs?.rewardCoins ?? 50,
    extensionHours:
      status?.renewalExtensionHours ?? adsConfig?.lootlabs?.renewalExtensionHours ?? 24,
  };
}
