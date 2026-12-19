import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { CheckCircle, AlertCircle, RefreshCw, FileText, Calendar, CreditCard, ArrowRight, Package } from 'lucide-react';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { clearPersistedSlotBlock } from '@/components/ads/adSlotShared';
import { parseSessionAdStatus, setSessionAdStatus } from '@/lib/sessionCache';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

interface BillingTransaction {
  id?: string;
  amount_eur?: number;
  date?: string | number;
  method?: string;
}

type VerificationStatus = 'verifying' | 'success' | 'error';

export default function BillingSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const sessionId = searchParams.get('session_id');
  const isSubscription = location.pathname.includes('subscription');
  const [status, setStatus] = useState<VerificationStatus>('verifying');
  const [message, setMessage] = useState('Verifying your payment...');
  const [transaction, setTransaction] = useState<BillingTransaction | null>(null);
  const [bundleType, setBundleType] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    if (!sessionId) {
      setStatus('error');
      setMessage('Invalid session ID');
      return;
    }

    const verifyPayment = async () => {
      try {
        if (isSubscription) {
          const data = unwrapApiResponse(await apiClient.GET('/api/bundles/verify-checkout', {
            params: { query: { session_id: sessionId } },
          }));
          setStatus('success');
          setBundleType(typeof data?.type === 'string' ? data.type : null);
          const typeName = data?.type === 'auto_renew' ? 'Auto Renew' : data?.type === 'upgraded_pack' ? 'Upgraded Pack' : 'God Pack';
          setMessage(`Your ${typeName} subscription is now active!`);
          clearPersistedSlotBlock();
          void queryClient.invalidateQueries({ queryKey: queryKeys.economy.bundles });
          void queryClient.invalidateQueries({ queryKey: ['ads', 'config'] });
          void apiClient
            .GET('/api/v5/state')
            .then((stateRes) => {
              if (!stateRes.response.ok) return;
              const nextAdStatus = parseSessionAdStatus(stateRes.data);
              if (nextAdStatus) setSessionAdStatus(nextAdStatus);
            })
            .catch(() => {});
        } else {
          const data = unwrapApiResponse(await apiClient.GET('/api/v5/billing/verify-checkout', {
            params: { query: { session_id: sessionId } },
          }));
          setStatus('success');
          setMessage('Your payment has been processed successfully! Credits have been added to your account.');
          if (data?.transaction) {
            setTransaction(data.transaction as BillingTransaction);
          }
        }
      } catch (error) {
        console.error('Payment verification failed:', error);
        const errorMessage = getApiErrorMessage(error, 'Failed to verify payment. Please contact support.');
        if (errorMessage === 'This payment has already been processed') {
          setStatus('success');
          setMessage('This payment was already processed.');
        } else {
          setStatus('error');
          setMessage(errorMessage);
        }
      }
    };

    const timeout = setTimeout(verifyPayment, 1000);
    return () => clearTimeout(timeout);
  }, [sessionId, isSubscription, queryClient]);

  useEffect(() => {
    if (status === 'success') {
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            navigate(isSubscription ? '/coins/store' : '/wallet');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [status, navigate, isSubscription]);

  return (
    <div className="min-h-screen bg-th-canvas flex items-center justify-center p-4">
      <Card className="w-full max-w-lg bg-th-panel border-th-line text-white">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-th-raised border border-white/5">
            {status === 'verifying' && <RefreshCw className="h-10 w-10 animate-spin text-th-muted" />}
            {status === 'success' && (isSubscription ? <Package className="h-10 w-10 text-green-500" /> : <CheckCircle className="h-10 w-10 text-green-500" />)}
            {status === 'error' && <AlertCircle className="h-10 w-10 text-red-500" />}
          </div>
          <CardTitle className="text-2xl font-bold">
            {status === 'verifying' && 'Processing...'}
            {status === 'success' && (isSubscription ? 'Subscription Active' : 'Payment Successful')}
            {status === 'error' && 'Payment Failed'}
          </CardTitle>
          <CardDescription className="text-th-muted text-base mt-2">
            {message}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6 pt-4">
          {status === 'success' && transaction && !isSubscription && (
            <div className="bg-th-raised border border-white/5 rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-th-muted text-sm flex items-center gap-2">
                  <CreditCard className="w-4 h-4" /> Amount Paid
                </span>
                <span className="text-xl font-bold text-white">{transaction.amount_eur?.toFixed(2)} €</span>
              </div>
              <Separator className="bg-white/5" />
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-th-muted flex items-center gap-2"><Calendar className="w-4 h-4" /> Date</span>
                  <span>{new Date(transaction.date || Date.now()).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-th-muted flex items-center gap-2"><FileText className="w-4 h-4" /> Transaction ID</span>
                  <span className="font-mono text-xs text-white/70 truncate max-w-[150px]" title={transaction.id}>{transaction.id}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-th-muted flex items-center gap-2"><CreditCard className="w-4 h-4" /> Method</span>
                  <span>{transaction.method || 'Credit Card'}</span>
                </div>
              </div>
            </div>
          )}

          {status === 'success' && isSubscription && bundleType && (
            <div className="bg-th-raised border border-emerald-500/10 rounded-lg p-6 space-y-3">
              <div className="text-center">
                <span className="text-sm text-th-muted">Active Bundle</span>
                <p className="text-xl font-bold mt-1 capitalize">
                  {bundleType === 'auto_renew' ? 'Auto Renew' : bundleType === 'upgraded_pack' ? 'Upgraded Pack' : 'God Pack'}
                </p>
                <p className="text-xs text-th-muted mt-2">Your subscription is now active. Enjoy your perks!</p>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex flex-col gap-4 pt-2">
          <Button
            onClick={() => navigate(isSubscription ? '/coins/store' : '/wallet')}
            className="w-full bg-white text-black hover:bg-white/90 font-medium h-11"
          >
            {isSubscription ? 'Return to Store' : 'Return to Wallet'} {status === 'success' && `(${countdown}s)`} <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
          {status === 'success' && (
            <p className="text-xs text-th-muted text-center">
              You will be automatically redirected in {countdown} seconds.
            </p>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
