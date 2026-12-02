import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { queryKeys } from '@/lib/queryKeys';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  Activity,
  AlertCircle,
  ArrowDownLeft,
  Check,
  Coins,
  Download,
  ExternalLink,
  FileText,
  History,
  LayoutDashboard,
  PiggyBank,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Trophy,
  Wallet
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSettings } from '../../hooks/useSettings';
import StakingPage from './Staking';
import { PromoCodeInput } from '@/components/Promotions';

const SESSION_TOS_KEY = 'ov_tos_accepted';
const COIN_PROMO_STORAGE_KEY = 'toledo_coin_promo_code';

function TosModal({ open, onAccept, onCancel }) {
  const [checked, setChecked] = useState(false);
  const checkboxRef = useRef(null);

  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="bg-th-raised border border-white/5 text-white sm:max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base">Accept Terms & Conditions</DialogTitle>
          <DialogDescription className="text-th-muted text-xs mt-1">
            Required before any purchase on Overnode Hosting
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <p className="text-sm text-th-muted leading-relaxed">
            Before proceeding with a purchase (credit or coins), you must accept
            the Terms of Service and Terms of Sale of Overnode Hosting.
          </p>

          <div className="flex flex-col gap-2">
            <a
              href="https://overnode.fr/hosting-cgu.html"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-3 rounded-lg border border-th-line hover:border-white/20 hover:bg-white/5 transition-all group"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-th-muted" />
                <span className="text-sm font-medium">Terms of Service (ToS)</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-th-muted group-hover:text-white transition-colors" />
            </a>
            <a
              href="https://overnode.fr/hosting-cgv.html"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-3 rounded-lg border border-th-line hover:border-white/20 hover:bg-white/5 transition-all group"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-th-muted" />
                <span className="text-sm font-medium">Terms of Sale</span>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-th-muted group-hover:text-white transition-colors" />
            </a>
          </div>

          {/* Big easy-click checkbox row — entire row is clickable */}
          <button
            type="button"
            onClick={() => setChecked(v => !v)}
            className={`w-full flex items-center gap-4 p-4 rounded-lg border transition-all text-left ${
              checked
                ? 'border-white/30 bg-white/5'
                : 'border-th-line hover:border-white/20 hover:bg-white/[0.03]'
            }`}
          >
            <div className={`flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
              checked ? 'bg-white border-white' : 'bg-transparent border-white/30'
            }`}>
              {checked && <Check className="w-3 h-3 text-black" strokeWidth={3} />}
            </div>
            <span className="text-sm text-th-muted leading-relaxed">
              I have read and agree to the{' '}
              <a href="https://overnode.fr/hosting-cgu.html" target="_blank" rel="noreferrer" className="text-white hover:underline" onClick={e => e.stopPropagation()}>Terms of Service</a>
              {' '}and the{' '}
              <a href="https://overnode.fr/hosting-cgv.html" target="_blank" rel="noreferrer" className="text-white hover:underline" onClick={e => e.stopPropagation()}>Terms of Sale</a>
              {' '}of Overnode Hosting.
            </span>
          </button>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={onCancel}
            className="text-th-muted hover:text-white hover:bg-white/5"
          >
            Cancel
          </Button>
          <Button
            onClick={() => { if (checked) onAccept(); }}
            disabled={!checked}
            className="bg-white text-black hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4 mr-2" />
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function WalletPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const { settings } = useSettings();
  const [activeTab, setActiveTab] = useState('overview');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState({ checkout: false, purchase: false, transfer: false });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ToS modal state
  const [tosOpen, setTosOpen] = useState(false);
  const pendingActionRef = useRef(null);

  // Remaining balance dialog state
  const [topupRemainingOpen, setTopupRemainingOpen] = useState(false);
  const [topupRemainingData, setTopupRemainingData] = useState({ packageId: null, priceEur: 0, remainingAmount: 0 });
  const [coinPromo, setCoinPromo] = useState(null);

  const handleCoinPromoApplied = (promo) => {
    setCoinPromo(promo);
    try {
      const code = promo?.discount?.code;
      if (code) {
        sessionStorage.setItem(COIN_PROMO_STORAGE_KEY, code);
      } else {
        sessionStorage.removeItem(COIN_PROMO_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    let savedCode = null;
    try {
      savedCode = sessionStorage.getItem(COIN_PROMO_STORAGE_KEY);
    } catch {
      savedCode = null;
    }
    if (!savedCode) return;

    let cancelled = false;
    axios.post('/api/v5/discounts/quote', { code: savedCode })
      .then(({ data }) => {
        if (!cancelled && data?.discount?.code) {
          setCoinPromo(data);
        }
      })
      .catch(() => {
        try {
          sessionStorage.removeItem(COIN_PROMO_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
      });
    return () => { cancelled = true; };
  }, []);

  // Transfer State
  const [isSendOpen, setIsSendOpen] = useState(false);
  const [isReceiveOpen, setIsReceiveOpen] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');

  // Fetch user info for Receive ID (uses consolidated init endpoint)
  const { data: userInfo } = useQuery({
    queryKey: ['user'],
    queryFn: async () => {
      const response = await axios.get('/api/v5/init');
      return response.data.user;
    }
  });

  const isSavingEnabled = settings?.features?.staking !== false;

  // Handle query param for tab selection
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    const action = params.get('action');

    const allowedTabs = isSavingEnabled
      ? ['overview', 'saving', 'activity', 'invoices', 'leaderboards']
      : ['overview', 'activity', 'invoices', 'leaderboards'];

    if (tab && allowedTabs.includes(tab)) {
      setActiveTab(tab);
    } else if (!isSavingEnabled && activeTab === 'saving') {
      setActiveTab('overview');
    }

    // Handle actions from sidebar
    if (action === 'send') {
      setActiveTab('overview');
      setIsSendOpen(true);
    } else if (action === 'receive') {
      setActiveTab('overview');
      setIsReceiveOpen(true);
    }
  }, [location.search, isSavingEnabled, activeTab]);

  // Fetch billing info
  const { data: billingInfo, isLoading: loadingInfo } = useQuery({
    queryKey: ['billingInfo'],
    queryFn: async () => {
      const response = await axios.get('/api/v5/billing/info');
      return response.data;
    }
  });

  // Fetch bundle subscriptions
  const { data: bundleStatus } = useQuery({
    queryKey: ['bundleStatus'],
    queryFn: async () => {
      const response = await axios.get('/api/bundles/status');
      return response.data;
    }
  });

  const handleManageSubscription = async () => {
    try {
      const response = await axios.get('/api/bundles/portal');
      if (response.data.url) {
        window.location.href = response.data.url;
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to open subscription manager');
    }
  };

  // Fetch transactions
  const { data: transactions, isLoading: loadingTxns } = useQuery({
    queryKey: ['transactions'],
    queryFn: async () => {
      const response = await axios.get('/api/v5/billing/transactions');
      return response.data;
    }
  });

  // Fetch invoices
  const { data: invoices, isLoading: loadingInvoices } = useQuery({
    queryKey: queryKeys.economy.invoices(),
    queryFn: async () => {
      const response = await axios.get('/api/v5/billing/invoices');
      return response.data;
    },
    enabled: activeTab === 'invoices'
  });

  // Fetch leaderboard
  const { data: leaderboardData, isLoading: loadingLeaderboard } = useQuery({
    queryKey: queryKeys.economy.leaderboard(),
    queryFn: async () => {
      const response = await axios.get('/api/v5/billing/leaderboard');
      return response.data;
    },
    enabled: activeTab === 'leaderboards'
  });

  const formatTransactionDetails = (txn) => {
    if (!txn.details) return 'No details available';
    if (typeof txn.details === 'string') return txn.details;

    const { type, details } = txn;

    if (type === 'credit_purchase') return 'Stripe Top-up';
    if (type === 'coin_purchase') return `${details.package_amount || 'Unknown'} Coins`;
    if (type === 'transfer_sent') return `Sent to ${details.to || 'Unknown'}`;
    if (type === 'transfer_received') return `Received from ${details.from || 'Unknown'}`;
    
    if (type === 'store_purchase' || type === 'store purchase') {
      return `Bought ${details.amount || 1}x ${details.resource || 'resource'}`;
    }
    
    if (type === 'advent_reward') {
      return details.description || 'Advent calendar reward';
    }

    if (type === 'daily_claim' || type === 'daily claim') {
      return `Daily reward (Streak: ${details.streak || 0})`;
    }
    
    if (type === 'purchase') {
      if (details.package_amount) {
        const pPrice = details.price_eur;
        return `Package of ${details.package_amount} Coins (${pPrice} €)`;
      }
      if (details.amount_eur) {
        const val = details.amount_eur;
        return (
          <span className="flex items-center gap-2">
            Stripe Top-up ({(val / 100).toFixed(2)} €)
            {details.invoice_url && (
              <a href={details.invoice_url} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white transition-colors" title="View Invoice">
                <FileText className="w-3 h-3" />
              </a>
            )}
          </span>
        );
      }
    }

    if (type === 'stake_refund') {
      return details.description || `Saving disabled refund (${details.totalReturned ?? txn.amount} coins)`;
    }

    if (type === 'spend') {
      return details.description || 'Spend';
    }

    return details.description || JSON.stringify(details);
  };

  const formatTransactionAmount = (txn) => {
    let isCurrency = false;
    let isCoins = false;

    if (['credit_purchase', 'bundle_purchase', 'credit_spend', 'spend'].includes(txn.type)) {
      isCurrency = true;
    } else if (txn.type === 'purchase' && txn.details?.amount_eur) {
      isCurrency = true;
    } else if (
      ['coin_purchase', 'transfer_sent', 'transfer_received', 'daily_claim', 'daily claim', 'advent_reward', 'stake_create', 'stake_claim', 'stake_refund', 'store_purchase', 'store purchase', 'boost_purchase', 'boost_refund', 'boost_extend'].includes(txn.type) ||
      (txn.type === 'purchase' && txn.details?.package_amount)
    ) {
      isCoins = true;
    }

    const isNegative = txn.amount < 0 || txn.type === 'spend' || txn.type === 'credit_spend';
    const sign = txn.amount === 0 ? '' : (isNegative ? '-' : '+');
    const rawAmount = Math.abs(txn.amount);

    if (isCurrency) {
      return `${sign}${(rawAmount / 100).toFixed(2)} €`;
    } else if (isCoins) {
      return `${sign}${rawAmount} Coins`;
    } else {
      return `${sign}${rawAmount}`;
    }
  };

  // Wrap an action behind the ToS gate. If already accepted this session, run immediately.
  const withTosGate = (action) => {
    if (sessionStorage.getItem(SESSION_TOS_KEY) === 'true') {
      action();
    } else {
      pendingActionRef.current = action;
      setTosOpen(true);
    }
  };

  const handleTosAccept = () => {
    sessionStorage.setItem(SESSION_TOS_KEY, 'true');
    setTosOpen(false);
    if (pendingActionRef.current) {
      pendingActionRef.current();
      pendingActionRef.current = null;
    }
  };

  const handleTosCancel = () => {
    setTosOpen(false);
    pendingActionRef.current = null;
  };

  const handleTopUp = () => {
    if (!amount || parseFloat(amount) < 1) {
      setError('Minimum top-up amount is 1.00 €');
      return;
    }
    withTosGate(() => _doTopUp());
  };

  const _doTopUp = async () => {
    try {
      setLoading(prev => ({ ...prev, checkout: true }));
      setError('');
      
      const parsedAmount = parseFloat(amount);
      const response = await axios.post('/api/v5/billing/checkout', {
        amount_eur: parsedAmount
      });

      if (response.data.url) {
        window.location.href = response.data.url;
      } else {
        setError('Failed to initiate checkout: No redirect URL provided');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to initiate checkout');
    } finally {
      setLoading(prev => ({ ...prev, checkout: false }));
    }
  };
  
  const handlePurchaseCoins = (packageId, priceEur) => {
    withTosGate(() => _doPurchaseCoins(packageId, priceEur));
  };

  const _doPurchaseCoins = async (packageId, priceEur) => {
    try {
      const currentCredit = billingInfo?.balances?.credit_eur || 0;

      // If user doesn't have enough credit, check if they have some credit balance
      if (currentCredit < priceEur) {
        if (currentCredit > 0) {
          const remainingAmount = priceEur - currentCredit;
          setTopupRemainingData({ packageId, priceEur, remainingAmount });
          setTopupRemainingOpen(true);
          return;
        }

        // If credit balance is 0 or less, redirect to Stripe checkout directly
        setLoading(prev => ({ ...prev, checkout: true }));
        setError('');
        
        const response = await axios.post('/api/v5/billing/checkout', {
          amount_eur: priceEur
        });

        if (response.data.url) {
          window.location.href = response.data.url;
          return;
        } else {
          throw new Error('No redirect URL provided');
        }
      }

      // Normal purchase if credit is sufficient
      setLoading(prev => ({ ...prev, purchase: true }));
      setError('');
      setSuccess('');

      const coinPromoCode = coinPromo?.pricing?.coins ? coinPromo.discount.code : undefined;
      await axios.post('/api/v5/billing/purchase-coins', {
        package_id: packageId,
        ...(coinPromoCode ? { discount_code: coinPromoCode } : {})
      });

      handleCoinPromoApplied(null);
      setSuccess('Coins purchased successfully!');
      queryClient.invalidateQueries(['billingInfo']);
      queryClient.invalidateQueries(['transactions']);
      queryClient.invalidateQueries(['storeConfig']); // Update header balance
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to process purchase');
    } finally {
      setLoading(prev => ({ ...prev, purchase: false, checkout: false }));
    }
  };

  const handleTopupRemainingChoice = (choiceAmount) => {
    setTopupRemainingOpen(false);
    withTosGate(() => _doTopUpRemaining(choiceAmount));
  };

  const _doTopUpRemaining = async (choiceAmount) => {
    try {
      setLoading(prev => ({ ...prev, checkout: true }));
      setError('');
      
      const response = await axios.post('/api/v5/billing/checkout', {
        amount_eur: choiceAmount
      });

      if (response.data.url) {
        window.location.href = response.data.url;
      } else {
        setError('Failed to initiate checkout: No redirect URL provided');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to initiate checkout');
    } finally {
      setLoading(prev => ({ ...prev, checkout: false }));
    }
  };

  const handleTransfer = async () => {
    try {
      if (!recipientId || !transferAmount || parseInt(transferAmount) <= 0) {
        setError('Please enter a valid recipient ID and amount');
        return;
      }

      setLoading(prev => ({ ...prev, transfer: true }));
      setError('');
      
      await axios.post('/api/v5/billing/transfer-coins', {
        recipientEmail: recipientId, // Using ID as email field for now based on backend logic
        amount: parseInt(transferAmount)
      });

      setSuccess(`Successfully sent ${transferAmount} coins to ${recipientId}`);
      setIsSendOpen(false);
      setRecipientId('');
      setTransferAmount('');
      queryClient.invalidateQueries(['billingInfo']);
      queryClient.invalidateQueries(['transactions']);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to transfer coins');
    } finally {
      setLoading(prev => ({ ...prev, transfer: false }));
    }
  };

  const prefetchTab = (tabId) => {
    if (tabId === 'activity') {
      queryClient.prefetchQuery({
        queryKey: ['transactions'],
        queryFn: async () => {
          const response = await axios.get('/api/v5/billing/transactions');
          return response.data;
        },
        staleTime: 30_000,
      }).catch(() => {});
    } else if (tabId === 'invoices') {
      queryClient.prefetchQuery({
        queryKey: queryKeys.economy.invoices(),
        queryFn: async () => {
          const response = await axios.get('/api/v5/billing/invoices');
          return response.data;
        },
        staleTime: 30_000,
      }).catch(() => {});
    } else if (tabId === 'leaderboards') {
      queryClient.prefetchQuery({
        queryKey: queryKeys.economy.leaderboard(),
        queryFn: async () => {
          const response = await axios.get('/api/v5/billing/leaderboard');
          return response.data;
        },
        staleTime: 30_000,
      }).catch(() => {});
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    ...(isSavingEnabled ? [{ id: 'saving', label: 'Saving', icon: PiggyBank }] : []),
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'leaderboards', label: 'Leaderboards', icon: Trophy },
  ];

  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      {/* Header section */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Wallet</h1>
          <p className="text-th-muted">
            {isSavingEnabled ? 'Manage your credits, savings and activity' : 'Manage your credits and activity'}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-th-line overflow-x-auto">
        <div className="flex space-x-2 w-max pb-px">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onMouseEnter={() => prefetchTab(tab.id)}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-white text-white'
                    : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/20 bg-red-500/10 text-red-500 p-3 flex items-start">
          <AlertCircle className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {success && (
        <div className="rounded-md border border-green-500/20 bg-green-500/10 text-green-500 p-3 flex items-start">
          <Check className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" />
          <span className="text-sm">{success}</span>
        </div>
      )}

      {/* Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left column: Coin Balance + Active Bundles stacked */}
          <div className="flex flex-col gap-6">
          {/* Coin Balance Card */}
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                  <Coins className="w-4 h-4 text-th-muted" />
                </div>
                <h3 className="font-normal text-sm">Coin Balance</h3>
              </div>
            </div>
            <div className="p-4">
              <div className="text-3xl font-bold text-white">
                {(billingInfo?.balances?.coins || 0).toLocaleString()} <span className="text-sm text-th-muted font-normal">coins</span>
              </div>
              {settings?.features?.coinTransfer !== false && (
              <div className="flex gap-2 mt-4 pt-4 border-t border-th-line">
                <button 
                  onClick={() => setIsSendOpen(true)}
                  className="flex-1 py-2 px-3 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95 flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
                <button 
                  onClick={() => setIsReceiveOpen(true)}
                  className="flex-1 py-2 px-3 bg-th-raised text-white hover:bg-th-raised/80 border border-white/10 rounded-md font-medium text-sm transition active:scale-95 flex items-center justify-center gap-2"
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  Receive
                </button>
              </div>
              )}
            </div>
          </div>

          {/* Active Bundles Card - below Coin Balance */}
          {bundleStatus?.activePacks && Object.keys(bundleStatus.activePacks).length > 0 && (
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                  <Shield className="w-4 h-4 text-th-muted" />
                </div>
                <h3 className="font-normal text-sm">Active Bundles</h3>
              </div>
            </div>
            <div className="p-4 space-y-2">
              {Object.entries(bundleStatus.activePacks).map(([type, pack]) => (
                <div
                  key={type}
                  className="flex items-center justify-between p-3 rounded-lg bg-th-raised/50 border border-th-line"
                >
                  <div>
                    <p className="text-sm font-medium text-white capitalize">
                      {type === 'auto_renew' ? 'Auto Renew' : type === 'upgraded_pack' ? 'Upgraded Pack' : 'God Pack'}
                    </p>
                    <p className="text-xs text-th-muted mt-0.5">
                      {pack.daysRemaining} day{pack.daysRemaining !== 1 ? 's' : ''} remaining
                    </p>
                  </div>
                  <button
                    onClick={handleManageSubscription}
                    className="px-3 py-1.5 text-xs font-medium bg-white text-black rounded-md hover:bg-white/90 transition active:scale-95"
                  >
                    Manage
                  </button>
                </div>
              ))}
            </div>
          </div>
          )}
          </div>

          {/* Balance Card */}
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                  <Wallet className="w-4 h-4 text-th-muted" />
                </div>
                <h3 className="font-normal text-sm">Credit Balance</h3>
              </div>
            </div>
            <div className="p-4">
              <div className="text-3xl font-bold text-white mb-4">
                {(billingInfo?.balances?.credit_eur || 0).toFixed(2)} €
              </div>
              <div className="space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-th-muted">€</span>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full pl-6 bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md py-2 text-sm focus:outline-none transition-colors text-white placeholder-white/30"
                    />
                  </div>
                  <button 
                    onClick={handleTopUp}
                    disabled={loading.checkout || !amount}
                    className="px-4 py-2 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading.checkout ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    Add Funds
                  </button>
                </div>
                <p className="text-xs text-th-muted">
                  Payments are processed securely via Stripe.
                </p>
              </div>
            </div>
          </div>

          {/* Coin Exchange Card */}
          <div className="border border-th-line rounded-lg bg-transparent lg:col-span-1">
            <div className="p-4 pb-3 border-b border-th-line">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                  <RefreshCw className="w-4 h-4 text-th-muted" />
                </div>
                <div>
                  <h3 className="font-normal text-sm">Purchase Coins</h3>
                </div>
              </div>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-1 gap-3">
                <PromoCodeInput applied={coinPromo} onApplied={handleCoinPromoApplied} compact />
                {coinPromo && !coinPromo.pricing?.coins && (
                  <p className="text-xs text-yellow-500/80">This code does not apply to coin packages.</p>
                )}
                {billingInfo?.coin_packages?.slice(0, 3).map((pkg) => {
                  const codePrice = coinPromo?.pricing?.coins?.find((c) => c.amount === pkg.amount)?.finalPrice;
                  const pkgPrice = codePrice ?? pkg.discounted_price_eur ?? pkg.price_eur;
                  const isDiscounted = pkgPrice < pkg.price_eur;
                  const currentCredit = billingInfo?.balances?.credit_eur || 0;
                  const hasEnough = currentCredit >= pkgPrice;
                  return (
                    <button
                      key={pkg.amount}
                      onClick={() => handlePurchaseCoins(pkg.amount, pkgPrice)}
                      disabled={loading.purchase || loading.checkout}
                      className={`
                        relative group flex items-center justify-between p-3 rounded-lg border transition-all
                        border-th-line hover:bg-th-raised/50 hover:border-white/20 cursor-pointer active:scale-95
                      `}
                    >
                      <div className="flex flex-col items-start">
                        <span className="font-medium text-white">{pkg.amount} Coins</span>
                        {!hasEnough && <span className="text-[10px] text-yellow-500/80">Buy directly via Stripe</span>}
                      </div>
                      <span className="text-xs px-2 py-1 rounded bg-th-raised text-white border border-white/10 flex items-center gap-2">
                        {loading.checkout && (currentCredit < pkgPrice) ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : null}
                        {isDiscounted && <span className="line-through text-th-muted">{pkg.price_eur} €</span>}
                        <span className={isDiscounted ? 'text-emerald-400' : ''}>{isDiscounted ? pkgPrice.toFixed(2) : pkgPrice} €</span>
                      </span>
                    </button>
                  );
                })}
                <button 
                  onClick={() => window.location.href = '/coins/store'}
                  className="w-full py-2 text-xs text-th-muted hover:text-white transition-colors text-center"
                >
                  View all packages
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isSavingEnabled && activeTab === 'saving' && (
        <StakingPage embedded={true} />
      )}

      {activeTab === 'activity' && (
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <History className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Transaction History</h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-th-muted bg-th-raised/50 border-b border-th-line">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-th-line">
                {transactions?.transactions?.length > 0 ? (
                  transactions.transactions.map((txn) => (
                    <tr key={txn.id} className="hover:bg-th-raised/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-white/70">
                        {new Date(txn.timestamp).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-th-raised text-white border border-white/10 capitalize">
                          {txn.type.replace('_', ' ')}
                        </span>
                      </td>
                       <td className="px-4 py-3 text-th-muted">
                        {formatTransactionDetails(txn)}
                      </td>
                      <td className={`px-4 py-3 text-right font-medium ${
                        (txn.amount < 0 || (txn.amount > 0 && (txn.type === 'spend' || txn.type === 'credit_spend'))) ? 'text-red-400' : 'text-emerald-400'
                      }`}>
                        {formatTransactionAmount(txn)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-th-muted">
                      No transactions found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'invoices' && (
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <FileText className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Invoices</h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-th-muted bg-th-raised/50 border-b border-th-line">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-th-line">
                {invoices?.invoices?.length > 0 ? (
                  invoices.invoices.map((inv) => {
                    const shortId = inv.id.substring(0, 13).toUpperCase();
                    return (
                      <tr key={inv.id} className="hover:bg-th-raised/30 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-white/70">
                          {new Date(inv.date).toLocaleDateString('en-US')}
                        </td>
                        <td className="px-4 py-3 text-xs text-th-muted max-w-[200px] truncate">
                          {inv.description}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-white">
                          €{inv.amount.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-th-muted hover:text-white"
                            onClick={() => window.open(`/api/v5/billing/invoices/${inv.id}/download`, '_blank')}
                          >
                            <Download className="w-4 h-4 mr-2" />
                            PDF
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-th-muted">
                      No invoices found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'leaderboards' && (
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <Trophy className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Top 25 Leaderboard</h3>
            </div>
          </div>
          {loadingLeaderboard ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="w-6 h-6 text-th-muted animate-spin" />
            </div>
          ) : leaderboardData?.leaderboard?.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-th-muted bg-th-raised/50 border-b border-th-line">
                    <tr>
                      <th className="px-4 py-3 font-medium">Rank</th>
                      <th className="px-4 py-3 font-medium">Username</th>
                      <th className="px-4 py-3 font-medium text-right">Coins</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-th-line">
                    {leaderboardData.leaderboard.map((user) => {
                      const isCurrentUser = leaderboardData.userRank?.username === user.username;
                      const rankColor = user.rank === 1 ? 'text-[#FFD700]' : user.rank === 2 ? 'text-[#C0C0C0]' : user.rank === 3 ? 'text-[#CD7F32]' : '';
                      return (
                        <tr key={user.rank} className={`hover:bg-th-raised/30 transition-colors ${isCurrentUser ? 'bg-white/5' : ''}`}>
                          <td className={`px-4 py-3 font-medium ${rankColor}`}>
                            #{user.rank}
                          </td>
                          <td className="px-4 py-3 text-white">
                            {user.username}
                          </td>
                          <td className="px-4 py-3 text-right text-white">
                            {user.coins.toLocaleString()} <span className="text-th-muted text-xs">coins</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {leaderboardData?.userRank && !leaderboardData.userRank.inTop && (
                <div className="p-4 border-t border-th-line border-dashed">
                  <p className="text-xs text-th-muted mb-2">Your Rank</p>
                  <div className="flex items-center justify-between bg-white/5 rounded-lg px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="text-white font-medium">#{leaderboardData.userRank.rank}</span>
                      <span className="text-white">{leaderboardData.userRank.username}</span>
                    </div>
                    <span className="text-white">
                      {leaderboardData.userRank.coins.toLocaleString()} <span className="text-th-muted text-xs">coins</span>
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center py-12 text-th-muted">
              No data available
            </div>
          )}
        </div>
      )}

      {/* Send Dialog */}
{settings?.features?.coinTransfer !== false && (
<Dialog open={isSendOpen} onOpenChange={setIsSendOpen}>
  <DialogContent className="bg-th-raised border border-white/5 text-white sm:max-w-md">
    <DialogHeader>
      <DialogTitle>Send Coins</DialogTitle>
      <DialogDescription className="text-th-muted">
        Transfer coins to another user immediately.
      </DialogDescription>
    </DialogHeader>
    <div className="space-y-4 py-4">
      <div className="space-y-2">
        <label className="text-sm font-medium text-th-muted">Recipient ID</label>
        <input
          placeholder="Enter user ID"
          value={recipientId}
          onChange={(e) => setRecipientId(e.target.value)}
          className="w-full bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors text-white placeholder-white/30"
        />
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium text-th-muted">Amount</label>
        <input
          type="number"
          placeholder="Amount to send"
          value={transferAmount}
          onChange={(e) => setTransferAmount(e.target.value)}
          className="w-full bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors text-white placeholder-white/30"
        />
      </div>
    </div>
    <DialogFooter>
      <Button variant="ghost" onClick={() => setIsSendOpen(false)} className="text-th-muted hover:text-white hover:bg-white/5">Cancel</Button>
      <Button 
        onClick={handleTransfer} 
        disabled={loading.transfer || !recipientId || !transferAmount}
        className="bg-white text-black hover:bg-white/90"
      >
        {loading.transfer ? <RefreshCw className="w-4 h-4 animate-spin mr-2" /> : <Send className="w-4 h-4 mr-2" />}
        Send Coins
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
)}

      {/* Receive Dialog */}
{settings?.features?.coinTransfer !== false && (
<Dialog open={isReceiveOpen} onOpenChange={setIsReceiveOpen}>
  <DialogContent className="bg-th-raised border border-white/5 text-white sm:max-w-md">
    <DialogHeader>
      <DialogTitle>Receive Coins</DialogTitle>
      <DialogDescription className="text-th-muted">
        Share your User ID with others to receive coins.
      </DialogDescription>
    </DialogHeader>
    <div className="flex flex-col items-center justify-center py-6 space-y-4">
      <div className="p-4 bg-th-panel rounded-lg border border-dashed border-th-line w-full text-center">
        <p className="text-xs text-th-muted mb-1">Your User ID</p>
        <p className="text-lg md:text-2xl overflow-auto font-mono font-bold tracking-wider select-all">{userInfo?.id || 'Loading...'}</p>
      </div>
      <p className="text-xs text-th-muted text-center max-w-xs">
        Transactions are irreversible. Only share this ID with trusted users.
      </p>
    </div>
    <DialogFooter>
      <Button onClick={() => setIsReceiveOpen(false)} className="w-full bg-white text-black hover:bg-white/90">
        Close
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
)}

      {/* Topup Remaining Proposal Dialog */}
      <Dialog open={topupRemainingOpen} onOpenChange={setTopupRemainingOpen}>
        <DialogContent className="bg-th-raised border border-white/5 text-white sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Insufficient Credit Balance</DialogTitle>
            <DialogDescription className="text-th-muted text-xs mt-1">
              You do not have enough credit to purchase this package.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-th-muted leading-relaxed">
              Your current balance is <span className="text-white font-medium">{(billingInfo?.balances?.credit_eur || 0).toFixed(2)} €</span>.
              The package costs <span className="text-white font-medium">{(topupRemainingData.priceEur || 0).toFixed(2)} €</span>.
            </p>
            <p className="text-sm text-th-muted leading-relaxed">
              Would you like to top up only the remaining <span className="text-white font-semibold">{(topupRemainingData.remainingAmount || 0).toFixed(2)} €</span>, or pay the full price of <span className="text-white font-semibold">{(topupRemainingData.priceEur || 0).toFixed(2)} €</span>?
            </p>
          </div>
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="ghost"
              onClick={() => setTopupRemainingOpen(false)}
              className="text-th-muted hover:text-white hover:bg-white/5 sm:mr-auto"
            >
              Cancel
            </Button>
            <Button
              onClick={() => handleTopupRemainingChoice(topupRemainingData.priceEur)}
              className="bg-th-line hover:bg-[#3e4449] text-white border border-white/5"
            >
              Pay in Full ({(topupRemainingData.priceEur || 0).toFixed(2)} €)
            </Button>
            <Button
              onClick={() => handleTopupRemainingChoice(topupRemainingData.remainingAmount)}
              className="bg-white text-black hover:bg-white/90"
            >
              Pay Remaining ({(topupRemainingData.remainingAmount || 0).toFixed(2)} €)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ToS Acceptance Modal */}
      <TosModal
        open={tosOpen}
        onAccept={handleTosAccept}
        onCancel={handleTosCancel}
      />
    </div>
  );
}
