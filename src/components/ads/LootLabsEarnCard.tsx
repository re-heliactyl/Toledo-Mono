import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Clock, Coins, ExternalLink, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, getApiErrorMessage, unwrapApiResponse } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { useAds } from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';

export interface LootLabsEarnCardProps {
  variant?: 'coins' | 'renewal';
  serverId?: string;
  className?: string;
}

function formatRemainingTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function getSafeLootLabsRedirect(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  try {
    const target = new URL(rawUrl);
    const hostname = target.hostname.toLowerCase();
    const isLootLabsHost =
      hostname === 'loot-link.com' ||
      hostname === 'www.loot-link.com' ||
      hostname === 'lootlabs.gg' ||
      hostname.endsWith('.lootlabs.gg');
    if (
      target.protocol === 'https:' &&
      isLootLabsHost &&
      !target.username &&
      !target.password
    ) {
      return target.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function LootLabsEarnCard({
  variant = 'coins',
  serverId,
  className = '',
}: LootLabsEarnCardProps) {
  const { adsConfig } = useAds();
  const { adBlockDetected } = useAdBlockDetector(adsConfig);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledQueryRef = useRef<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const lootlabsEnabled = Boolean(adsConfig?.enabled && adsConfig?.lootlabs?.enabled);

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
      // Redirect parameters (coins=, hours=) are client-controllable and cannot
      // be verified here, so never render them as confirmed reward amounts. Show a
      // generic confirmation and let the invalidated queries reflect server state.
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
          if (sessionData.status === 'pending' && attemptsLeft > 0) {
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

      void pollSession(4);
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
      // Only navigate to HTTPS LootLabs hosts. A scheme-only check would allow
      // an arbitrary HTTPS host if the API response or configuration is compromised.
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

  if (!lootlabsEnabled) return null;
  if (!isLoading && status && !status.enabled) return null;
  if (variant === 'renewal' && (!serverId || (status && !status.allowServerRenewalReward))) {
    return null;
  }

  const remainingToday = status?.remainingToday ?? 0;
  const dailyLimit = status?.dailyLimit ?? adsConfig?.lootlabs?.dailyLimit ?? 3;
  const rewardCoins = status?.rewardCoins ?? adsConfig?.lootlabs?.rewardCoins ?? 50;
  const extensionHours =
    status?.renewalExtensionHours ?? adsConfig?.lootlabs?.renewalExtensionHours ?? 24;
  const adblockBlocked = Boolean(status?.blockedByAdblock && adBlockDetected);
  const disabled =
    isLoading ||
    startMutation.isPending ||
    remainingToday <= 0 ||
    cooldownSeconds > 0 ||
    adblockBlocked;

  if (variant === 'renewal') {
    return (
      <div
        className={`flex flex-col gap-3 rounded-lg border border-th-line bg-th-surface/40 p-3.5 sm:flex-row sm:items-center sm:justify-between ${className}`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
            <span>Extend free via LootLabs (+{extensionHours}h)</span>
          </div>
          <p className="text-xs text-th-muted">
            {adblockBlocked
              ? 'Disable your ad blocker to use LootLabs renewal.'
              : remainingToday <= 0
                ? `Daily limit reached (${dailyLimit}/${dailyLimit} used today).`
                : cooldownSeconds > 0
                  ? `Next LootLabs task available in ${formatRemainingTime(cooldownSeconds)}.`
                  : `${remainingToday}/${dailyLimit} tasks remaining today`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => startMutation.mutate()}
          disabled={disabled}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-th-line bg-th-raised px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white hover:text-black active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        >
          {startMutation.isPending ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ExternalLink className="h-3.5 w-3.5" />
          )}
          <span>Extend +{extensionHours}h</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`border border-th-line rounded-lg bg-transparent ${className}`}>
      <div className="p-4 pb-3 border-b border-th-line flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="font-normal text-base">LootLabs Rewards</h3>
            <p className="text-xs text-th-muted">Complete a quick sponsored task</p>
          </div>
        </div>
        <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400">
          +{rewardCoins} coins
        </span>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-white/5 bg-th-raised p-3">
            <p className="text-xs text-th-muted">Remaining today</p>
            <p className="text-lg font-semibold text-white">
              {isLoading ? '...' : `${remainingToday}/${dailyLimit}`}
            </p>
          </div>
          <div className="rounded-lg border border-white/5 bg-th-raised p-3">
            <p className="text-xs text-th-muted">Cooldown</p>
            <p className="text-lg font-semibold text-white flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-th-muted" />
              {cooldownSeconds > 0 ? formatRemainingTime(cooldownSeconds) : 'Ready'}
            </p>
          </div>
        </div>

        {adblockBlocked && (
          <div className="rounded-md border border-amber-500/25 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-300">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Disable your ad blocker to start a LootLabs reward task.</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => startMutation.mutate()}
          disabled={disabled}
          className={`w-full py-2.5 px-4 rounded-md font-medium text-sm transition active:scale-95 flex items-center justify-center gap-2 ${
            disabled
              ? 'bg-white/20 text-white/60 cursor-not-allowed'
              : 'bg-white text-black hover:bg-white/90'
          }`}
        >
          {startMutation.isPending ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Coins className="w-4 h-4" />
          )}
          <span>
            {startMutation.isPending
              ? 'Creating task link...'
              : remainingToday <= 0
                ? 'Daily limit reached'
                : cooldownSeconds > 0
                  ? `Wait ${formatRemainingTime(cooldownSeconds)}`
                  : `Earn +${rewardCoins} coins via LootLabs`}
          </span>
        </button>
      </div>
    </div>
  );
}
