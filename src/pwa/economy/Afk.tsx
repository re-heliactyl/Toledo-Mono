import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { LoaderCircle, Moon, Sun } from 'lucide-react';
import { haptic } from '../haptics';
import { usePageVisible } from '../hooks';
import { Screen } from '../nav/Screen';
import { useIsTopScreen } from '../nav/Stack';
import { Section } from '../ui';
import { fetchAfkConfig } from './api';
import { economyKey, formatCoins } from './shared';
import { useSettings } from '@/hooks/useSettings';
import { isAdsConfigBlocked as checkAdsConfigBlocked, useAds } from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';
import { PwaAdBlockNotice, PwaAdFreeBadge, PwaAdSlot } from '../ads/PwaAds';

const CYCLE_MS = 60_000;
// The server stops a session that has been silent for 30s once it has seen a ping.
const PING_MS = 10_000;

type AfkState =
  | { kind: 'connecting' }
  | { kind: 'running' }
  | { kind: 'paused' }
  | { kind: 'stopped'; reason: string; retry: boolean };

/** Close codes sent by the AFK websocket (modules/store.ts). */
function describeClose(code: number, dailyCap: number): { reason: string; retry: boolean } {
  switch (code) {
    case 4001:
      return { reason: 'Your session expired. Sign in again to keep earning.', retry: false };
    case 4002:
      return { reason: 'AFK is already running on another device or tab.', retry: true };
    case 4003:
      return { reason: 'AFK is turned off right now.', retry: false };
    case 4004:
      return { reason: `You reached today's limit of ${formatCoins(dailyCap)}. Come back tomorrow.`, retry: false };
    case 4005:
      return { reason: 'This account can no longer earn AFK coins.', retry: false };
    case 4008:
      return { reason: 'AFK stopped while the app was in the background.', retry: true };
    default:
      return { reason: 'The connection dropped.', retry: true };
  }
}

/** Keeps the phone awake while AFK runs, so iOS doesn't suspend the page. */
function useWakeLock(active: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void lock.release();
          return;
        }
        setHeld(true);
        lock.addEventListener('release', () => setHeld(false));
      } catch {
        setHeld(false);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
      setHeld(false);
    };
  }, [active]);
  return held;
}

export function AfkScreen() {
  const queryClient = useQueryClient();
  const isTop = useIsTopScreen();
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
  const config = useQuery({ queryKey: economyKey('afk'), queryFn: fetchAfkConfig });
  const adsOnPwaHint = settings
    ? Boolean(settings.features?.adsEnabled && settings.features?.adsOnPwa)
    : undefined;
  const isAdsConfigBlocked =
    !isKnownAdFree &&
    checkAdsConfigBlocked(adsConfigError, Boolean(config.data), {
      isNetworkError: adsConfigNetworkError,
      adsEnabledHint: adsOnPwaHint,
    });
  const effectiveAdBlockDetected = isKnownAdFree ? false : adBlockDetected || isAdsConfigBlocked;
  const effectiveAdBlockChecked =
    adBlockChecked ||
    isKnownAdFree ||
    isAdsConfigBlocked ||
    Boolean(!adsConfig && adsConfigError && settings && adsOnPwaHint === false);
  const pwaAdsEnabled = Boolean(
    (adsConfig?.enabled && adsConfig.enabledOnPwa) || (!isKnownAdFree && isAdsConfigBlocked),
  );
  const [serverPauseReason, setServerPauseReason] = useState<string | null>(null);
  const showAdBlockNotice = Boolean(
    !isKnownAdFree &&
      ((pwaAdsEnabled &&
        adsConfig?.antiAdblock?.enabled &&
        adsConfig.antiAdblock?.pauseAfkEarning &&
        adBlockDetected) ||
        isAdsConfigBlocked ||
        (pwaAdsEnabled && serverPauseReason === 'adblock')),
  );
  const [state, setState] = useState<AfkState>({ kind: 'connecting' });
  const [attempt, setAttempt] = useState(0);
  const [nextAt, setNextAt] = useState(() => Date.now() + CYCLE_MS);
  const [rate, setRate] = useState(0);
  const [earned, setEarned] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const capRef = useRef(0);
  capRef.current = config.data?.dailyCap ?? 0;
  const wsRef = useRef<WebSocket | null>(null);
  const adBlockRef = useRef({
    detected: effectiveAdBlockDetected,
    checked: effectiveAdBlockChecked,
  });
  adBlockRef.current = {
    detected: effectiveAdBlockDetected,
    checked: effectiveAdBlockChecked,
  };

  const enabled = config.data?.enabled !== false;
  const visible = usePageVisible();
  const awake = useWakeLock(state.kind === 'running' && isTop && visible);

  useEffect(() => {
    if (!isTop || !visible || state.kind !== 'running') return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [isTop, visible, state.kind]);

  // One AFK session while this screen is the one on screen and the app is in front.
  useEffect(() => {
    if (!isTop || !config.data || !enabled) return;
    if (!visible) {
      setState({ kind: 'paused' });
      return;
    }
    setState({ kind: 'connecting' });
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    wsRef.current = ws;
    let closedByUs = false;
    let pinger = 0;
    // Pinging opts this session into the server's liveness check: if the phone
    // sleeps before the socket closes, timers freeze, pings stop and so does AFK.
    const ping = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
        if (adBlockRef.current.checked) {
          ws.send(JSON.stringify({ type: 'ad_status', adBlockDetected: adBlockRef.current.detected }));
        }
      }
    };

    ws.onopen = () => {
      setState({ kind: 'running' });
      setStartedAt(Date.now());
      ping();
      pinger = window.setInterval(ping, PING_MS);
    };
    ws.onmessage = (event) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      if (data.type === 'afk_state') {
        const nextIn = Number(data.nextRewardIn) || 0;
        setRate(Number(data.coinsPerMinute) || 0);
        setNextAt(Date.now() + (nextIn || CYCLE_MS));
        // Total paid on this connection, kept by the server.
        if (typeof data.sessionEarned === 'number') setEarned(data.sessionEarned);
        if (data.paused === true) {
          setServerPauseReason(typeof data.pauseReason === 'string' ? data.pauseReason : 'adblock');
          setState({ kind: 'paused' });
        } else {
          setServerPauseReason(null);
        }
      } else if (data.type === 'afk_paused') {
        setServerPauseReason(typeof data.reason === 'string' ? data.reason : 'adblock');
        setState({ kind: 'paused' });
      } else if (data.type === 'afk_resumed') {
        setServerPauseReason(null);
        setState({ kind: 'running' });
      } else if (data.type === 'afk_reward') {
        const amount = Number(data.amount) || 0;
        if (typeof data.sessionEarned === 'number') setEarned(data.sessionEarned);
        else setEarned((e) => e + amount);
        haptic('success');
        void queryClient.invalidateQueries({ queryKey: ['pwa', 'dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['pwa', 'economy', 'wallet'] });
      }
    };
    ws.onclose = (event) => {
      window.clearInterval(pinger);
      if (wsRef.current === ws) wsRef.current = null;
      if (closedByUs) return;
      setState({ kind: 'stopped', ...describeClose(event.code, capRef.current) });
    };

    return () => {
      closedByUs = true;
      window.clearInterval(pinger);
      if (wsRef.current === ws) wsRef.current = null;
      ws.close();
    };
  }, [isTop, visible, config.data, enabled, attempt, queryClient]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !effectiveAdBlockChecked) return;
    try {
      ws.send(JSON.stringify({ type: 'ad_status', adBlockDetected: effectiveAdBlockDetected }));
    } catch {}
  }, [effectiveAdBlockChecked, effectiveAdBlockDetected]);

  // Network drops: try again on our own a few seconds later.
  useEffect(() => {
    if (state.kind !== 'stopped' || !state.retry || !isTop || !visible) return;
    const timer = window.setTimeout(() => setAttempt((a) => a + 1), 5000);
    return () => window.clearTimeout(timer);
  }, [state, isTop, visible]);

  const remaining = Math.max(0, nextAt - now);
  const progress = state.kind === 'running' ? 1 - remaining / CYCLE_MS : 0;
  const elapsed = Math.floor((now - startedAt) / 1000);
  const radius = 92;
  const circumference = 2 * Math.PI * radius;

  return (
    <Screen title="AFK" back="/rewards" refreshable={false}>
      {!enabled ? (
        <Section>
          <div className="app-panel app-result">
            <Moon size={36} className="app-result-icon" />
            <h2>AFK is turned off</h2>
            <p>Earning coins by staying online isn't available right now.</p>
          </div>
        </Section>
      ) : (
        <>
          <Section>
            <div className="app-afk">
              <svg viewBox="0 0 220 220" className="app-afk-ring" aria-hidden="true">
                <circle cx="110" cy="110" r={radius} className="app-afk-track" />
                <motion.circle
                  cx="110"
                  cy="110"
                  r={radius}
                  className="app-afk-progress"
                  strokeDasharray={circumference}
                  animate={{ strokeDashoffset: circumference * (1 - progress) }}
                  transition={{ duration: 0.25, ease: 'linear' }}
                />
              </svg>
              <div className="app-afk-center">
                {state.kind === 'connecting' ? (
                  <LoaderCircle size={28} className="app-spin" />
                ) : state.kind === 'stopped' || state.kind === 'paused' ? (
                  <Moon size={30} />
                ) : (
                  <>
                    <motion.strong key={earned} initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}>
                      +{earned.toLocaleString('en-US')}
                    </motion.strong>
                    <span>next in {Math.ceil(remaining / 1000)}s</span>
                  </>
                )}
              </div>
            </div>
            <p className={state.kind === 'stopped' ? 'app-afk-status app-afk-status--stopped' : 'app-afk-status'}>
              {state.kind === 'stopped'
                ? state.reason
                : state.kind === 'paused'
                  ? !isKnownAdFree &&
                    (serverPauseReason === 'adblock' ||
                      serverPauseReason === 'adblock_unverified' ||
                      isAdsConfigBlocked)
                    ? 'Paused. Disable your ad blocker to keep earning coins.'
                    : 'Paused. AFK only counts while this screen is open.'
                : state.kind === 'connecting'
                  ? 'Connecting…'
                  : awake
                    ? 'Earning. Your screen stays on while this is open.'
                    : 'Earning. Keep this screen open and the app in front.'}
            </p>
            {state.kind === 'stopped' && state.retry && (
              <button className="app-button app-button--outline app-button--block" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
            )}
            {isKnownAdFree && (adsConfig?.enabledOnPwa || adsOnPwaHint === true) && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
                <PwaAdFreeBadge reason={effectiveAdFreeReason} />
              </div>
            )}
          </Section>

          <Section delayed>
            <div className="app-panel app-quotas">
              <div className="app-quota">
                <div className="app-quota-label">Rate</div>
                <div className="app-quota-value"><strong>{rate || '—'}</strong><span>coins / min</span></div>
              </div>
              <div className="app-quota">
                <div className="app-quota-label">This session</div>
                <div className="app-quota-value">
                  <strong>{state.kind === 'running' ? Math.floor(elapsed / 60) : 0}</strong>
                  <span>min</span>
                </div>
              </div>
              <div className="app-quota">
                <div className="app-quota-label">Daily limit</div>
                <div className="app-quota-value"><strong>{config.data?.dailyCap ? config.data.dailyCap.toLocaleString('en-US') : '∞'}</strong><span>coins</span></div>
              </div>
              <div className="app-quota">
                <div className="app-quota-label">Screen</div>
                <div className="app-quota-value">
                  <strong className="app-quota-icon">{awake ? <Sun size={18} /> : <Moon size={18} />}</strong>
                  <span>{awake ? 'Kept on' : 'May sleep'}</span>
                </div>
              </div>
            </div>
          </Section>

          {showAdBlockNotice && (
            <Section delayed>
              <PwaAdBlockNotice
                context="afk"
                title="AFK coin earning paused"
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
            </Section>
          )}

          <PwaAdSlot slot="afk_banner" section />
          <PwaAdSlot slot="afk_native" section />
        </>
      )}
    </Screen>
  );
}
