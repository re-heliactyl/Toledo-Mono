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
  readPendingPwaFlow,
  writePendingPwaFlow,
  type PendingPwaDiscordFlow,
} from '../lib/pwaDiscordFlow';

export interface UsePwaDiscordHandoffOptions {
  ios: boolean;
  setPending: (value: 'discord' | 'passkey' | null) => void;
  setError: (value: string | null) => void;
}

export function usePwaDiscordHandoff({
  ios,
  setPending,
  setError,
}: UsePwaDiscordHandoffOptions) {
  const queryClient = useQueryClient();
  const [flow, setFlow] = useState<PendingPwaDiscordFlow | null>(null);
  const [awaitingHandoff, setAwaitingHandoff] = useState(false);
  const [checkingHandoff, setCheckingHandoff] = useState(false);
  const pollingRef = useRef(false);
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
      if (!mountedRef.current) return;
      setAwaitingHandoff(false);
      setPending(null);
      setError(message);
      void refreshFlow();
    },
    [refreshFlow, setError, setPending],
  );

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
    if (saved) {
      setFlow(saved);
      if (saved.active) {
        setAwaitingHandoff(true);
        setPending('discord');
        return;
      }
    }
    void refreshFlow();
  }, [refreshFlow, setPending]);

  const checkHandoffStatus = useCallback(
    async (activeFlow: PendingPwaDiscordFlow) => {
      if (pollingRef.current) return;
      if (Date.now() - activeFlow.createdAt > PWA_FLOW_TTL_MS) {
        resetPendingFlow('Discord sign-in expired. Please try again.');
        return;
      }

      pollingRef.current = true;
      if (mountedRef.current) setCheckingHandoff(true);
      try {
        const data = await exchangeAsyncRef.current(activeFlow.codeVerifier);
        if (data?.status === 'authenticated') {
          clearPendingPwaDiscordFlow();
          if (mountedRef.current) {
            setAwaitingHandoff(false);
            setPending(null);
          }
          await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
        }
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.status === 403) {
            resetPendingFlow('This account is suspended and cannot sign in.');
          } else if (err.status === 410 || err.status === 404 || err.status === 400) {
            resetPendingFlow('Discord sign-in expired. Please try again.');
          }
        }
        // Transient network error while returning from background; next poll will retry.
      } finally {
        pollingRef.current = false;
        if (mountedRef.current) setCheckingHandoff(false);
      }
    },
    [queryClient, resetPendingFlow, setPending],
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
    discordHref: buildPwaDiscordLoginUrl(flow, ios),
    checkHandoffStatus,
    handleDiscordClick,
    cancelHandoff,
  };
}
