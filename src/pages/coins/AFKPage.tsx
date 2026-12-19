import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { AlertCircle, Clock, Coins, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/hooks/useSettings';
import { isAdsConfigBlocked as checkAdsConfigBlocked, useAds } from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';
import { AdBlockNotice, AdFreeBadge } from '@/components/ads/AdBlockNotice';
import { AdSlot } from '@/components/ads/AdSlot';

interface AfkWsMessage {
  type?: string;
  nextRewardIn?: number;
  coinsPerMinute?: number;
  dailyCap?: number;
  paused?: boolean;
  reason?: string;
}

export default function AFKPage() {
  const { settings } = useSettings();
  const {
    adsConfig,
    isError: adsConfigError,
    isNetworkError: adsConfigNetworkError,
    refetchAdsConfig,
    isKnownAdFree,
    effectiveAdFreeReason,
  } = useAds();
  const {
    adBlockDetected,
    checked: adBlockChecked,
    isChecking: isCheckingAdBlock,
    recheck: recheckAdBlock,
  } = useAdBlockDetector(adsConfig);

  const [connected, setConnected] = useState(false);
  const [nextReward, setNextReward] = useState(60000);
  const [coinsPerMinute, setCoinsPerMinute] = useState(1);
  const [, setTotalEarned] = useState(0);
  const [sessionTime, setSessionTime] = useState(0);
  const [serverPaused, setServerPaused] = useState(false);
  const [error, setError] = useState('');

  const { data: afkConfig, isLoading: loadingConfig } = useQuery({
    queryKey: queryKeys.economy.afk,
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/afk/config')) as { enabled?: boolean; dailyCap?: number };
    }
  });

  // If /api/afk/config loaded while /api/ads/config failed online, a content
  // blocker likely blocked the `/api/ads/config` endpoint itself.
  const isAdsConfigBlocked =
    !isKnownAdFree &&
    checkAdsConfigBlocked(adsConfigError, Boolean(afkConfig), {
      isNetworkError: adsConfigNetworkError,
      adsEnabledHint: settings ? Boolean(settings.features?.adsEnabled) : undefined,
    });
  const effectiveAdBlockDetected = isKnownAdFree ? false : adBlockDetected || isAdsConfigBlocked;
  const effectiveAdBlockChecked =
    adBlockChecked ||
    isKnownAdFree ||
    isAdsConfigBlocked ||
    Boolean(!adsConfig && adsConfigError && settings && !settings.features?.adsEnabled);

  const wsRef = useRef<WebSocket | null>(null);
  const adBlockStateRef = useRef({
    detected: effectiveAdBlockDetected,
    checked: effectiveAdBlockChecked,
  });
  adBlockStateRef.current = {
    detected: effectiveAdBlockDetected,
    checked: effectiveAdBlockChecked,
  };

  const shouldPauseOnAdBlock = Boolean(
    !isKnownAdFree &&
      adsConfig?.enabled &&
      adsConfig.antiAdblock?.enabled &&
      adsConfig.antiAdblock?.pauseAfkEarning,
  );
  const isAfkPaused = Boolean(
    !isKnownAdFree && (serverPaused || (shouldPauseOnAdBlock && adBlockDetected) || isAdsConfigBlocked),
  );
  const isAfkPausedRef = useRef(isAfkPaused);
  isAfkPausedRef.current = isAfkPaused;

  const afkConfigRef = useRef(afkConfig);
  useEffect(() => { afkConfigRef.current = afkConfig; }, [afkConfig]);

  useEffect(() => {
    const ws = new WebSocket('/ws');
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setError('');
      if (adBlockStateRef.current.checked) {
        try {
          ws.send(
            JSON.stringify({
              type: 'ad_status',
              adBlockDetected: adBlockStateRef.current.detected,
            }),
          );
        } catch {}
      }
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      let data: AfkWsMessage;
      try {
        data = JSON.parse(event.data) as AfkWsMessage;
      } catch {
        return;
      }
      if (data.type === 'afk_state') {
        const rewardIn = data.nextRewardIn ?? 0;
        const perMin = data.coinsPerMinute ?? 0;
        setNextReward(rewardIn);
        setCoinsPerMinute(perMin);
        setServerPaused(Boolean(data.paused));
        if (!data.paused) {
          setTotalEarned(prev => prev + (rewardIn === 0 ? perMin : 0));
        }
      } else if (data.type === 'afk_paused') {
        setServerPaused(true);
      } else if (data.type === 'afk_resumed') {
        setServerPaused(false);
      } else if (data.type === 'daily_cap_reached') {
        setConnected(false);
        setError(`Daily cap of ${data.dailyCap ?? 0} coins reached. Come back tomorrow!`);
        ws.close();
      }
    };

    ws.onclose = (event: CloseEvent) => {
      setConnected(false);
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (event.code === 4001) {
        setError('You must be logged in to earn AFK rewards');
      } else if (event.code === 4002) {
        setError('AFK rewards are already running in another tab');
      } else if (event.code === 4003) {
        setError('AFK is currently disabled by the administrator');
      } else if (event.code === 4004) {
        setError(`Daily cap of ${afkConfigRef.current?.dailyCap || 0} coins reached. Come back tomorrow!`);
      } else {
        setError('Connection lost. Please refresh the page.');
      }
    };

    // Track session time only while actively earning
    const interval = setInterval(() => {
      if (!isAfkPausedRef.current) {
        setSessionTime(prev => prev + 1);
      }
    }, 1000);

    return () => {
      ws.close();
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      clearInterval(interval);
    };
  }, []);

  // Synchronize Anti-AdBlock status with the backend AFK WebSocket so pausing cannot be bypassed via CSS/DOM hiding.
  useEffect(() => {
    if (!connected || !effectiveAdBlockChecked) return;
    const sendStatus = () => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'ad_status', adBlockDetected: effectiveAdBlockDetected }));
        } catch {}
      }
    };

    sendStatus();
    const intervalMs = Math.max(5000, adsConfig?.antiAdblock?.checkIntervalMs ?? 15000);
    const heartbeat = window.setInterval(sendStatus, intervalMs);
    return () => window.clearInterval(heartbeat);
  }, [
    connected,
    effectiveAdBlockChecked,
    effectiveAdBlockDetected,
    adsConfig?.antiAdblock?.checkIntervalMs,
  ]);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (loadingConfig) {
    return (
      <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-7 w-48 bg-th-raised animate-pulse rounded mb-2" />
            <div className="h-4 w-72 bg-th-raised animate-pulse rounded" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="border border-th-line rounded-lg bg-transparent p-4">
              <div className="h-4 w-24 bg-th-raised animate-pulse rounded mb-2" />
              <div className="h-8 w-32 bg-th-raised animate-pulse rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Earn coins (AFK page)</h1>
          <p className="text-th-muted">Earn coins passively by keeping this page open, up to the daily cap</p>
        </div>
        <div className="flex items-center gap-2">
          {isKnownAdFree && (adsConfig?.enabled || settings?.features?.adsEnabled) && (
            <AdFreeBadge reason={effectiveAdFreeReason} />
          )}
          <div
            className={`py-1 px-4 text-xs rounded-md ${
              !connected
                ? 'bg-red-500/10 text-red-500 border border-red-500/20'
                : isAfkPaused
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
            }`}
          >
            {!connected ? 'Connection failure' : isAfkPaused ? 'Paused' : 'Connected'}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/20 bg-red-500/10 text-red-500 p-3 flex items-start">
          <AlertCircle className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {!afkConfig?.enabled && !error && (
        <div className="rounded-md border border-yellow-500/20 bg-yellow-500/10 text-yellow-500 p-3 flex items-start">
          <Zap className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">AFK is currently disabled by the administrator.</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <Coins className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Earnings Rate</h3>
            </div>
          </div>
          <div className="p-4">
            <div className="text-2xl font-semibold">
              {coinsPerMinute.toFixed(1)} coins/min
            </div>
          </div>
        </div>

        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <Clock className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Session Time</h3>
            </div>
          </div>
          <div className="p-4">
            <div className="text-2xl font-semibold">
              {formatTime(sessionTime)}
            </div>
          </div>
        </div>
      </div>

      {(afkConfig?.dailyCap ?? 0) > 0 && (
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <Zap className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Daily Limit</h3>
            </div>
          </div>
          <div className="p-4">
            <div className="text-2xl font-semibold">
              {afkConfig?.dailyCap} coins
            </div>
            <p className="text-xs text-th-muted mt-1">
              Maximum coins you can earn per day
            </p>
          </div>
        </div>
      )}

      {isAfkPaused ? (
        <AdBlockNotice
          context="afk"
          showUpgradeCta={adsConfig?.antiAdblock?.showUpgradeCta !== false}
          exemptions={adsConfig?.exemptions}
          isChecking={isCheckingAdBlock}
          onRecheck={() => {
            if (adsConfigError) {
              void refetchAdsConfig();
            }
            void recheckAdBlock({ manual: true });
          }}
        />
      ) : (
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <h3 className="font-normal text-sm">Next Reward</h3>
          </div>
          <div className="px-4 py-3">
            <div className="h-2 bg-th-raised rounded-full overflow-hidden">
              <div
                className="h-full bg-neutral-300 rounded-full"
                style={{ width: `${((60000 - nextReward) / 60000) * 100}%` }}
              ></div>
            </div>
          </div>
          <div className="px-4 pb-4">
            <p className="text-xs text-th-muted">
              Next reward in {Math.ceil(nextReward / 1000)} seconds
            </p>
          </div>
        </div>
      )}

      <div className="border border-th-line rounded-lg bg-transparent">
        <div className="p-4 pb-3 border-b border-th-line">
          <h3 className="font-normal text-lg">How it works</h3>
        </div>
        <div className="p-4 space-y-2">
          <p className="text-sm text-th-muted">
            Earn coins automatically just by keeping this page open! You'll receive {coinsPerMinute} coins every minute.
          </p>
          <p className="text-sm text-th-muted">
            You can use the coins to purchase resources and upgrades in the store.
          </p>
        </div>
      </div>

      {/* Non-intrusive banner & native ads placed below primary content to prevent CLS */}
      <div className="flex justify-center">
        <AdSlot slot="afk_banner" className="w-full max-w-[760px]" />
      </div>

      <AdSlot slot="afk_native" className="w-full" />
    </div>
  );
}
