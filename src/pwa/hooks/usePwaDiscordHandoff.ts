import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiClient, unwrapApiResponse } from '@/lib/api/client';
import { clearPrivateSession, sessionQueryKey } from '@/lib/sessionCache';
import {
  PWA_FLOW_TTL_MS,
  PWA_POLL_INTERVAL_MS,
  buildPwaDiscordLoginUrl,
  clearPendingPwaDiscordFlow,
  createPwaDiscordFlow,
  formatPairingCode,
  isBackForwardNavigation,
  readPendingPwaFlow,
  shouldRestorePendingPwaFlow,
  writePendingPwaFlow,
  type PendingPwaDiscordFlow,
} from '../lib/pwaDiscordFlow';

const RATE_LIMIT_BACKOFF_MS = 30_000;

export interface CheckHandoffOptions {
  manual?: boolean;
}

export interface UsePwaDiscordHandoffOptions {
  ios: boolean;
  hasInitialError?: boolean;
  setPending: (value: 'discord' | 'passkey' | null) => void;
  setError: (value: string | null) => void;
}

async function isBrowserSessionAuthenticated(): Promise<boolean> {
  try {
    const stateRes = await apiClient.GET('/api/v5/state');
    if (!stateRes.response.ok || !stateRes.data) return false;
    return (
      stateRes.data.authenticated === true &&
      stateRes.data.banned !== true &&
      stateRes.data.twoFactorPending !== true
    );
  } catch {
    return false;
  }
}

function isVpnBlocked(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'code' in data && data.code === 'VPN_BLOCKED';
}

export function usePwaDiscordHandoff({
  ios,
  hasInitialError = false,
  setPending,
  setError,
}: UsePwaDiscordHandoffOptions) {
  const queryClient = useQueryClient();
  const [flow, setFlow] = useState<PendingPwaDiscordFlow | null>(null);
  const [awaitingHandoff, setAwaitingHandoff] = useState(false);
  const [checkingHandoff, setCheckingHandoff] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const pollingRef = useRef(false);
  const rateLimitedUntilRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshFlow = useCallback(async () => {
    const next = await createPwaDiscordFlow().catch(() => null);
    if (mountedRef.current) {
      setFlow(next);
    }
  }, []);

  const resetPendingFlow = useCallback(
    (message: string | null) => {
      clearPendingPwaDiscordFlow();
      rateLimitedUntilRef.current = 0;
      if (!mountedRef.current) return;
      setAwaitingHandoff(false);
      setPending(null);
      setStatusMessage(null);
      setError(message);
      void refreshFlow();
    },
    [refreshFlow, setError, setPending],
  );

  const completeSignIn = useCallback(async () => {
    clearPendingPwaDiscordFlow();
    rateLimitedUntilRef.current = 0;
    if (mountedRef.current) {
      setAwaitingHandoff(false);
      setPending(null);
      setStatusMessage(null);
      setError(null);
    }
    await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  }, [queryClient, setError, setPending]);

  const exchangeMutation = useMutation({
    mutationFn: async (codeVerifier: string) =>
      unwrapApiResponse(
        await apiClient.POST('/api/v5/auth/pwa/exchange', {
          body: { codeVerifier },
        }),
        'Discord sign-in expired. Please try again.',
      ),
  });
  const exchangeAsyncRef = useRef(exchangeMutation.mutateAsync);
  exchangeAsyncRef.current = exchangeMutation.mutateAsync;

  // Restore an in-progress handoff (e.g. returning from an external browser) or prepare a fresh PKCE flow.
  useEffect(() => {
    const saved = readPendingPwaFlow();
    if (
      shouldRestorePendingPwaFlow(saved, {
        ios,
        isBackForward: isBackForwardNavigation(),
        hasInitialError,
      }) &&
      saved
    ) {
      setFlow(saved);
      setAwaitingHandoff(true);
      setPending('discord');
      return;
    }
    if (saved?.active) {
      clearPendingPwaDiscordFlow();
    }
    void refreshFlow();
  }, [hasInitialError, ios, refreshFlow, setPending]);

  const checkHandoffStatus = useCallback(
    async (activeFlow: PendingPwaDiscordFlow, options?: CheckHandoffOptions) => {
      const manual = Boolean(options?.manual);
      if (pollingRef.current) return;
      if (!manual && Date.now() < rateLimitedUntilRef.current) return;
      if (Date.now() - activeFlow.createdAt > PWA_FLOW_TTL_MS) {
        resetPendingFlow('Discord sign-in expired. Please try again.');
        return;
      }

      pollingRef.current = true;
      if (mountedRef.current) {
        setCheckingHandoff(true);
        if (manual) {
          setError(null);
          setStatusMessage(null);
        }
      }
      try {
        const data = await exchangeAsyncRef.current(activeFlow.codeVerifier);
        if (data?.status === 'authenticated') {
          await completeSignIn();
          return;
        }
        if (rateLimitedUntilRef.current > 0) {
          rateLimitedUntilRef.current = 0;
          if (mountedRef.current) setError(null);
        }

        // Shared-cookie browsers (common on Android Chrome/Samsung Internet) complete
        // OAuth directly without creating a PKCE handoff token; check session state too.
        if ((manual || !ios) && (await isBrowserSessionAuthenticated())) {
          await completeSignIn();
          return;
        }

        if (manual && mountedRef.current) {
          setStatusMessage(
            `Still waiting for Discord confirmation. Approve the sign-in in your browser (code ${formatPairingCode(activeFlow.pairingCode)}), or tap Cancel to start over.`,
          );
        }
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.status === 403 && isVpnBlocked(err.data)) {
            resetPendingFlow('VPN detected. Please disable your VPN or proxy and try again.');
          } else if (err.status === 403) {
            resetPendingFlow('This account is suspended and cannot sign in.');
          } else if (err.status === 410 || err.status === 404 || err.status === 400) {
            resetPendingFlow('Discord sign-in expired. Please try again.');
          } else if (err.status === 429) {
            rateLimitedUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
            if (mountedRef.current) {
              setStatusMessage(null);
              setError('Too many sign-in checks. Wait a moment and try again, or tap Cancel to start over.');
            }
          } else if (manual && mountedRef.current) {
            setError('Could not verify your sign-in right now. Please try again.');
          }
        } else if (manual && mountedRef.current) {
          setError('Network error while checking sign-in. Check your connection and try again.');
        }
      } finally {
        pollingRef.current = false;
        if (mountedRef.current) setCheckingHandoff(false);
      }
    },
    [completeSignIn, ios, resetPendingFlow, setError],
  );

  useEffect(() => {
    if (!awaitingHandoff || !flow) return;

    const triggerCheck = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void checkHandoffStatus(flow);
    };

    triggerCheck();
    const timer = window.setInterval(triggerCheck, PWA_POLL_INTERVAL_MS);
    window.addEventListener('focus', triggerCheck);
    document.addEventListener('visibilitychange', triggerCheck);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', triggerCheck);
      document.removeEventListener('visibilitychange', triggerCheck);
    };
  }, [awaitingHandoff, flow, checkHandoffStatus]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !awaitingHandoff) {
        setPending(null);
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [awaitingHandoff, setPending]);

  const handleDiscordClick = useCallback(() => {
    setError(null);
    setStatusMessage(null);
    rateLimitedUntilRef.current = 0;
    setPending('discord');
    clearPrivateSession();
    if (flow) {
      const activeFlow: PendingPwaDiscordFlow = {
        ...flow,
        createdAt: Date.now(),
        active: true,
      };
      writePendingPwaFlow(activeFlow);
      setFlow(activeFlow);
      if (ios) {
        setAwaitingHandoff(true);
      }
    }
  }, [flow, ios, setError, setPending]);

  const cancelHandoff = useCallback(() => {
    resetPendingFlow(null);
  }, [resetPendingFlow]);

  return {
    flow,
    awaitingHandoff,
    setAwaitingHandoff,
    checkingHandoff,
    statusMessage,
    discordHref: buildPwaDiscordLoginUrl(flow, ios),
    checkHandoffStatus,
    handleDiscordClick,
    cancelHandoff,
  };
}
