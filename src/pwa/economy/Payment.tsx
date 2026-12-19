import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import { resolveErrorDetails } from '@/lib/errorCatalog';
import { apiClient } from '@/lib/api';
import { clearPersistedSlotBlock } from '@/components/ads/adSlotShared';
import { parseSessionAdStatus, setSessionAdStatus } from '@/lib/sessionCache';
import { haptic } from '../haptics';
import { Screen } from '../nav/Screen';
import { Section } from '../ui';
import { verifyCheckout } from './api';

/** Where Stripe sends the user back after a top-up or a pack subscription. */
export function PaymentResult() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const sessionId = params.get('session_id') ?? '';
  const subscription = pathname.includes('subscription');
  const done = subscription ? '/store?tab=packs' : '/wallet';

  const result = useQuery({
    queryKey: ['pwa', 'payment', sessionId],
    queryFn: () => verifyCheckout(sessionId, subscription),
    enabled: Boolean(sessionId),
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (result.isSuccess) {
      haptic('success');
      void queryClient.invalidateQueries({ queryKey: ['pwa', 'economy'] });
      void queryClient.invalidateQueries({ queryKey: ['pwa', 'dashboard'] });
      if (subscription) {
        clearPersistedSlotBlock();
        void queryClient.invalidateQueries({ queryKey: ['ads', 'config'] });
        void apiClient
          .GET('/api/v5/state')
          .then((stateRes) => {
            if (!stateRes.response.ok) return;
            const nextAdStatus = parseSessionAdStatus(stateRes.data);
            if (nextAdStatus) setSessionAdStatus(nextAdStatus);
          })
          .catch(() => {});
      }
    } else if (result.isError) {
      haptic('warning');
    }
  }, [result.isSuccess, result.isError, subscription, queryClient]);

  const failed = !sessionId || result.isError;

  return (
    <Screen title="Payment" refreshable={false}>
      <Section>
        <div className="app-panel app-result app-appear">
          {failed ? (
            <CircleAlert size={44} className="app-result-icon app-result-icon--error" />
          ) : result.isSuccess ? (
            <CircleCheck size={44} className="app-result-icon app-result-icon--ok" />
          ) : (
            <LoaderCircle size={40} className="app-spin app-result-icon" />
          )}
          <h2>{failed ? "We couldn't confirm this payment" : result.isSuccess ? 'Payment complete' : 'Confirming your payment…'}</h2>
          <p>
            {!sessionId
              ? 'This link is missing its payment reference.'
              : result.isError
                ? resolveErrorDetails(result.error, 'If you were charged, contact support with the time of the payment.').message
                : result.data ?? 'This only takes a moment.'}
          </p>
          {(failed || result.isSuccess) && (
            <button className="app-button app-button--primary app-button--block" onClick={() => navigate(done, { replace: true })}>
              {subscription ? 'Back to the store' : 'Back to wallet'}
            </button>
          )}
        </div>
      </Section>
    </Screen>
  );
}
