import { TosModal, useTosGate } from '@/components/TosModal';
import { useState, useEffect } from 'react';
import {
  AlertCircle,
  CoinsIcon,
  Clock,
  TrendingUp,
  Percent,
  RefreshCw,
  Check,
  BarChart4,
  ArrowRight,
  HelpCircle,
  Calculator,
  ChevronDown,
  Wallet
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import { useSettings } from '../../hooks/useSettings';

interface StakingPlan {
  name: string;
  apy: number;
  minAmount: number;
  minDuration: number;
  penaltyPercent: number;
}

interface StakingCalculation {
  dailyReward: number;
  monthlyReward: number;
  yearlyReward: number;
  totalReturn: number;
}

interface StakeItem {
  id: string;
  status: string;
  createdAt: string | number;
  claimedAt?: string | number;
  amount: number;
  accruedRewards: number;
  endTime?: number;
  penalty?: number;
  returnedAmount?: number;
  planDetails?: StakingPlan;
}

interface StakingSummary {
  availableBalance?: number;
  totalStaked?: number;
  activeStakesCount?: number;
  totalRewards?: number;
  error?: string;
}

interface StakingHistoryItem {
  id: string;
  type: string;
  timestamp: string | number;
}

type StakingTab = 'active' | 'history';

type ConfirmDialogState =
  | { type: 'stake'; plan: StakingPlan; amount: number; calculatedReward?: number }
  | { type: 'claim'; stake: StakeItem };

export default function StakingPage({ embedded = false }: { embedded?: boolean }) {
  const queryClient = useQueryClient();
  const { tosOpen, withTosGate, handleTosAccept, handleTosCancel } = useTosGate();
  const { settings } = useSettings();
  const isStakingEnabled = settings?.features?.staking !== false;
  // Initialize all state variables with proper defaults
  const [selectedPlan, setSelectedPlan] = useState('');
  const [stakeAmount, setStakeAmount] = useState('');
  const [calculationDays, setCalculationDays] = useState('30');
  const [calculation, setCalculation] = useState<StakingCalculation | null>(null);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isDialogVisible, setIsDialogVisible] = useState(false);
  const [dialogAnimation, setDialogAnimation] = useState('');
  const [showCalculator, setShowCalculator] = useState(false);
  const [activeTab, setActiveTab] = useState<StakingTab>('active');

  // Fetch staking plans
  const { data: plans, isLoading: loadingPlans, error: plansError } = useQuery({
    queryKey: ['staking-plans'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/staking/plans')) as unknown as Record<string, StakingPlan>;
    },
    enabled: isStakingEnabled
  });

  // Fetch user's stakes
  const { data: stakes, isLoading: loadingStakes, error: stakesError } = useQuery({
    queryKey: ['staking-stakes'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/staking/stakes')) as unknown as StakeItem[] & { error?: string };
    },
    enabled: isStakingEnabled
  });

  // Fetch staking summary
  const { data: summary, isLoading: loadingSummary, error: summaryError } = useQuery({
    queryKey: ['staking-summary'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/staking/summary')) as unknown as StakingSummary;
    },
    enabled: isStakingEnabled
  });

  // Fetch transaction history
  const { data: history, isLoading: loadingHistory } = useQuery({
    queryKey: ['staking-history'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/staking/history')) as unknown as StakingHistoryItem[];
    },
    enabled: isStakingEnabled && activeTab === 'history'
  });

  // Set default selected plan when plans are loaded
  useEffect(() => {
    if (plans && Object.keys(plans).length > 0 && !selectedPlan) {
      setSelectedPlan(Object.keys(plans)[0]);
    }
  }, [plans, selectedPlan]);

  // Handle dialog animation
  useEffect(() => {
    if (confirmDialog) {
      setIsDialogVisible(true);
      setTimeout(() => setDialogAnimation('opacity-100 scale-100'), 10);
    } else {
      setDialogAnimation('opacity-0 scale-95');
      setTimeout(() => setIsDialogVisible(false), 300);
    }
  }, [confirmDialog]);

  // Calculate potential earnings when values change
  useEffect(() => {
    if (selectedPlan && stakeAmount && !isNaN(Number(stakeAmount)) && plans) {
      calculateEarnings();
    } else {
      setCalculation(null);
    }
  }, [selectedPlan, stakeAmount, calculationDays, plans]);

  const calculateEarnings = async () => {
    try {
      const amount = parseFloat(stakeAmount);
      const days = parseInt(calculationDays) || 30;

      if (isNaN(amount) || amount <= 0) return;

      const data = unwrapApiResponse(await apiClient.GET('/api/staking/calculate', {
        params: {
          query: {
            planId: selectedPlan,
            amount,
            duration: days
          }
        }
      })) as unknown as StakingCalculation;

      setCalculation(data);
    } catch (err) {
      console.error('Failed to calculate earnings:', err);
    }
  };

  const createStake = async () => {
    if (!selectedPlan || !stakeAmount) return;

    try {
      setLoading(prev => ({ ...prev, stake: true }));
      setError('');
      setSuccess('');

      unwrapApiResponse(await apiClient.POST('/api/staking/stakes', {
        body: {
          planId: selectedPlan,
          amount: parseFloat(stakeAmount),
          tosAccepted: true
        }
      }));

      setSuccess('Stake created successfully!');
      setStakeAmount('');

      // Invalidate related queries to refresh data
      await queryClient.invalidateQueries({ queryKey: ['staking-stakes'] });
      await queryClient.invalidateQueries({ queryKey: ['staking-summary'] });
      await queryClient.invalidateQueries({ queryKey: ['staking-history'] });

      setConfirmDialog(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create stake'));
    } finally {
      setLoading(prev => ({ ...prev, stake: false }));
    }
  };

  const handleStake = () => withTosGate(createStake);

  const handleClaim = async (stakeId: string) => {
    try {
      setLoading(prev => ({ ...prev, [`claim-${stakeId}`]: true }));
      setError('');
      setSuccess('');

      unwrapApiResponse(await apiClient.POST('/api/staking/stakes/{stakeId}/claim', {
        params: { path: { stakeId } }
      }));

      setSuccess('Stake claimed successfully!');

      // Invalidate related queries to refresh data
      await queryClient.invalidateQueries({ queryKey: ['staking-stakes'] });
      await queryClient.invalidateQueries({ queryKey: ['staking-summary'] });
      await queryClient.invalidateQueries({ queryKey: ['staking-history'] });

      setConfirmDialog(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to claim stake'));
    } finally {
      setLoading(prev => ({ ...prev, [`claim-${stakeId}`]: false }));
    }
  };

  const handleStakeDialogOpen = () => {
    if (!selectedPlan || !stakeAmount || !plans) return;

    const amount = parseFloat(stakeAmount);
    if (isNaN(amount) || amount <= 0) return;

    const plan = plans[selectedPlan];
    if (!plan) return;
    const calculatedReward = calculation?.totalReturn;

    setConfirmDialog({
      type: 'stake',
      plan,
      amount,
      calculatedReward
    });
  };

  const handleClaimDialogOpen = (stake: StakeItem) => {
    setConfirmDialog({
      type: 'claim',
      stake
    });
  };

  const formatDateFromNow = (timestamp: string | number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diff < 60) return `${diff} sec${diff !== 1 ? 's' : ''} ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)} min${Math.floor(diff / 60) !== 1 ? 's' : ''} ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hour${Math.floor(diff / 3600) !== 1 ? 's' : ''} ago`;
    return `${Math.floor(diff / 86400)} day${Math.floor(diff / 86400) !== 1 ? 's' : ''} ago`;
  };

  if (!isStakingEnabled) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <CoinsIcon className="w-12 h-12 text-th-muted mx-auto opacity-60" />
          <h2 className="text-xl font-medium text-white">Saving Unavailable</h2>
          <p className="text-th-muted text-sm max-w-md">
            Coin saving is currently disabled by the administrator. Any active stakes have been refunded to your wallet.
          </p>
        </div>
      </div>
    );
  }

  const isActuallyLoading = loadingPlans || loadingSummary || loadingStakes;
  const hasError = plansError || summaryError || stakesError || plans?.error || summary?.error || (!loadingPlans && !plans);

  if (isActuallyLoading && !hasError) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
        </div>
      </div>
    );
  }

  if (hasError && !plans) {
    return (
      <div className="p-6">
        <div className="rounded-md border border-red-500/20 bg-red-500/10 text-red-500 p-4 flex items-start">
          <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0" />
          <div>
            <h3 className="font-medium">Error loading staking</h3>
            <p className="text-sm mt-1">
              {getApiErrorMessage(plansError, 'Failed to load staking configuration. Please try again later.')}
            </p>
            <button
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ['staking-plans'] });
                queryClient.invalidateQueries({ queryKey: ['staking-summary'] });
                queryClient.invalidateQueries({ queryKey: ['staking-stakes'] });
              }}
              className="mt-3 px-3 py-1 bg-red-500 text-white rounded text-xs font-medium hover:bg-red-600 transition"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeStakes = Array.isArray(stakes) ? stakes.filter(stake => stake.status === 'active') : [];
  const claimedStakes = Array.isArray(stakes) ? stakes.filter(stake => stake.status === 'claimed') : [];
  const selectedPlanObj = selectedPlan && plans ? plans[selectedPlan] : undefined;

  return (
    <div className={`space-y-6 ${embedded ? '' : 'p-6 max-w-screen-2xl mx-auto'}`}>
      {/* Header section - only show if not embedded */}
      {!embedded && (
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Staking</h1>
            <p className="text-th-muted">Stake your coins and earn high APY rewards over time</p>
          </div>
          <div className="flex items-center gap-4 hidden">
            <div className="py-2 px-4 border border-th-line rounded-md flex items-center">
              <Wallet className="w-4 h-4 mr-2 text-th-muted" />
              <span>{(summary?.availableBalance || 0).toLocaleString()} coins</span>
            </div>
          </div>
        </div>
      )}

      {/* Alert messages */}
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

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <CoinsIcon className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Total Staked</h3>
            </div>
          </div>
          <div className="p-4">
            <p className="text-2xl font-medium">{(summary?.totalStaked || 0).toLocaleString()} coins</p>
            <p className="text-sm text-th-muted mt-1">Across {summary?.activeStakesCount || 0} active stake{summary?.activeStakesCount !== 1 ? 's' : ''}</p>
          </div>
        </div>

        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <TrendingUp className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Accrued Rewards</h3>
            </div>
          </div>
          <div className="p-4">
            <p className="text-2xl font-medium">{(summary?.totalRewards || 0).toLocaleString()} coins</p>
            <p className="text-sm text-th-muted mt-1">Ready to claim</p>
          </div>
        </div>

        <div className="border border-th-line rounded-lg bg-transparent">
          <div className="p-4 pb-3 border-b border-th-line">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                <Percent className="w-4 h-4 text-th-muted" />
              </div>
              <h3 className="font-normal text-sm">Returns</h3>
            </div>
          </div>
          <div className="p-4">
            <p className="text-2xl font-medium">15-80% APY</p>
            <p className="text-sm text-th-muted mt-1">Depending on stake duration</p>
          </div>
        </div>
      </div>

      {/* Main content area - two columns on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Staking form */}
        <div className="lg:col-span-1 space-y-6">
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line">
              <h3 className="font-normal text-lg">Start saving</h3>
            </div>
            <div className="p-4 space-y-4">
              <div className="space-y-2">
                <label className="text-sm text-th-muted block">Saving Plan</label>
                <div className="relative">
                  <select
                    value={selectedPlan}
                    onChange={(e) => setSelectedPlan(e.target.value)}
                    className="w-full appearance-none bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors pr-10"
                  >
                    {plans && typeof plans === 'object' && Object.entries(plans).map(([id, plan]) => (
                      <option key={id} value={id}>{plan.name} ({plan.apy}% APY)</option>
                    ))}
                  </select>
                  <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                    <ChevronDown className="w-4 h-4 text-th-muted" />
                  </div>
                </div>
                {selectedPlanObj && (
                  <div className="text-xs text-th-muted mt-1">
                    Min amount: {selectedPlanObj.minAmount} coins
                    {selectedPlanObj.minDuration > 0 && (
                      <> · Min duration: {Math.floor(selectedPlanObj.minDuration / (24 * 60 * 60 * 1000))} days</>
                    )}
                    {selectedPlanObj.penaltyPercent > 0 && (
                      <> · Early withdrawal fee: {selectedPlanObj.penaltyPercent}%</>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm text-th-muted block">Amount to Save</label>
                <input
                  type="number"
                  placeholder="Enter amount"
                  value={stakeAmount}
                  onChange={(e) => setStakeAmount(e.target.value)}
                  className="w-full bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors"
                />
              </div>

              {calculation && (
                <div className="space-y-3 p-3 border border-th-line rounded-md bg-th-raised">
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Daily reward:</span>
                    <span>{calculation.dailyReward.toFixed(2)} coins</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Monthly reward:</span>
                    <span>{calculation.monthlyReward.toFixed(2)} coins</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Yearly reward:</span>
                    <span>{calculation.yearlyReward.toFixed(2)} coins</span>
                  </div>
                  <div className="flex justify-between text-sm font-medium pt-2 border-t border-th-line">
                    <span>Total after {calculationDays} days:</span>
                    <span>{calculation.totalReturn.toFixed(2)} coins</span>
                  </div>
                </div>
              )}

              <div className="flex justify-between items-center">
                <button
                  onClick={() => setShowCalculator(!showCalculator)}
                  className="text-sm text-th-muted hover:text-white flex items-center gap-1"
                >
                  <Calculator className="w-3 h-3" />
                  {showCalculator ? 'Hide calculator' : 'Show calculator'}
                </button>
              </div>

              {showCalculator && (
                <div className="space-y-2">
                  <label className="text-sm text-th-muted block">Calculate for (days)</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 sm:grid-cols-4 gap-2">
                    {[7, 14, 30, 60].map(days => (
                      <button
                        key={days}
                        className={`py-1 rounded-md font-medium text-sm transition active:scale-95 ${parseInt(calculationDays) === days
                            ? 'bg-white text-black'
                            : 'border border-th-line text-th-muted hover:text-white hover:bg-white/5'
                          }`}
                        onClick={() => setCalculationDays(days.toString())}
                      >
                        {days}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    placeholder="Custom days"
                    value={calculationDays}
                    onChange={(e) => setCalculationDays(e.target.value)}
                    className="w-full bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors"
                  />
                </div>
              )}
            </div>
            <div className="p-4 pt-2">
              <button
                className={`w-full py-2 flex items-center justify-center rounded-md font-medium text-sm transition active:scale-95 ${loading.stake || !selectedPlan || !stakeAmount || parseFloat(stakeAmount) <= 0 || ((selectedPlanObj?.minAmount ?? 0) > parseFloat(stakeAmount))
                    ? 'bg-white/20 text-white/60 cursor-not-allowed'
                    : 'bg-white text-black hover:bg-white/90'
                  }`}
                onClick={handleStakeDialogOpen}
                disabled={loading.stake || !selectedPlan || !stakeAmount || parseFloat(stakeAmount) <= 0 || ((selectedPlanObj?.minAmount ?? 0) > parseFloat(stakeAmount))}
              >
                {loading.stake ? (
                  <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <CoinsIcon className="w-4 h-4 mr-2" />
                )}
                Save Coins
              </button>
            </div>
          </div>

          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-th-muted" />
                <h3 className="font-normal text-sm">How saving works</h3>
              </div>
            </div>
            <div className="p-4 space-y-4">
              <div className="text-sm text-th-muted space-y-3">
                <p>1. Choose a saving plan based on your preferred duration and APY.</p>
                <p>2. Save your coins to start earning rewards immediately.</p>
                <p>3. Rewards are calculated and added daily to your savings.</p>
                <p>4. Claim your original amount plus rewards at any time.</p>
                <p>5. Early withdrawal may incur a penalty fee based on the plan.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Active stakes and history */}
        <div className="lg:col-span-2 space-y-6">
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="border-b border-th-line">
              <div className="flex space-x-2">
                <button
                  onClick={() => setActiveTab('active')}
                  className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'active'
                      ? 'border-white text-white'
                      : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                    }`}
                >
                  <CoinsIcon className="w-4 h-4" />
                  Active Savings
                </button>
                <button
                  onClick={() => setActiveTab('history')}
                  className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'history'
                      ? 'border-white text-white'
                      : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                    }`}
                >
                  <BarChart4 className="w-4 h-4" />
                  History
                </button>
              </div>
            </div>

            {activeTab === 'active' && (
              <div className="p-4">
                {Array.isArray(activeStakes) && activeStakes.length > 0 ? (
                  <div className="space-y-4">
                    {activeStakes.map(stake => (
                      <div
                        key={stake.id}
                        className="flex flex-col md:flex-row md:items-center justify-between p-4 border border-th-line rounded-lg bg-th-raised"
                      >
                        <div className="space-y-3 mb-4 md:mb-0">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-panel border border-white/5">
                              <CoinsIcon className="w-4 h-4 text-th-muted" />
                            </div>
                            <div>
                              <p className="font-medium">{stake.planDetails?.name} Plan</p>
                              <p className="text-xs text-th-muted">
                                Staked {formatDateFromNow(stake.createdAt)}
                              </p>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-sm">
                            <div>
                              <p className="text-th-muted">Staked Amount:</p>
                              <p>{(stake.amount || 0).toLocaleString()} coins</p>
                            </div>
                            <div>
                              <p className="text-th-muted">Current Rewards:</p>
                              <p className="text-green-500">+{stake.accruedRewards.toFixed(2)} coins</p>
                            </div>
                            <div>
                              <p className="text-th-muted">APY Rate:</p>
                              <p>{stake.planDetails?.apy}%</p>
                            </div>
                            <div>
                              <p className="text-th-muted">Total Value:</p>
                              <p>{(stake.amount + stake.accruedRewards).toFixed(2)} coins</p>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <button
                            className={`py-2 px-4 rounded-md font-medium text-sm transition active:scale-95 ${loading[`claim-${stake.id}`]
                                ? 'bg-white/20 text-white/60 cursor-not-allowed'
                                : 'bg-white text-black hover:bg-white/90'
                              }`}
                            onClick={() => handleClaimDialogOpen(stake)}
                            disabled={loading[`claim-${stake.id}`]}
                          >
                            {loading[`claim-${stake.id}`] ? (
                              <RefreshCw className="w-4 h-4 animate-spin mx-auto" />
                            ) : (
                              <span>Claim Stake</span>
                            )}
                          </button>

                          {stake.planDetails?.minDuration && stake.endTime && (
                            <div className="text-xs text-center">
                              {Date.now() < stake.endTime ? (
                                <span className="text-amber-500 flex items-center justify-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {Math.ceil((stake.endTime - Date.now()) / (24 * 60 * 60 * 1000))} days until penalty-free
                                </span>
                              ) : (
                                <span className="text-green-500 flex items-center justify-center gap-1">
                                  <Check className="w-3 h-3" />
                                  Penalty-free withdrawal available
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <CoinsIcon className="w-12 h-12 text-th-muted mb-3 opacity-50" />
                    <p className="text-th-muted">You don't have any active stakes yet</p>
                    <p className="text-sm text-th-muted mt-1">Use the form on the left to start staking and earning rewards</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div className="p-4">
                {loadingHistory ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="w-6 h-6 animate-spin text-th-muted" />
                  </div>
                ) : (Array.isArray(claimedStakes) && claimedStakes.length > 0) || (Array.isArray(history) && history.length > 0) ? (
                  <div className="space-y-4">
                    {claimedStakes.map(stake => (
                      <div
                        key={stake.id}
                        className="p-4 border border-th-line rounded-lg bg-th-raised"
                      >
                        <div className="flex items-center gap-2">
                          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-panel border border-white/5">
                            <Check className="w-4 h-4 text-green-500" />
                          </div>
                          <div>
                            <p className="font-medium">Stake Claimed</p>
                            <p className="text-xs text-th-muted">
                              {stake.claimedAt ? formatDateFromNow(stake.claimedAt) : 'Date unknown'}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-sm mt-3">
                          <div>
                            <p className="text-th-muted">Plan:</p>
                            <p>{stake.planDetails?.name || 'Unknown plan'}</p>
                          </div>
                          <div>
                            <p className="text-th-muted">Initial Amount:</p>
                            <p>{(stake.amount || 0).toLocaleString()} coins</p>
                          </div>
                          <div>
                            <p className="text-th-muted">Earned Rewards:</p>
                            <p className="text-green-500">+{stake.accruedRewards.toFixed(2)} coins</p>
                          </div>
                          {(stake.penalty ?? 0) > 0 && (
                            <div>
                              <p className="text-th-muted">Early Withdrawal Fee:</p>
                              <p className="text-red-500">-{(stake.penalty ?? 0).toFixed(2)} coins</p>
                            </div>
                          )}
                          <div className="col-span-2 pt-2 border-t border-th-line mt-2">
                            <p className="text-th-muted">Total Returned:</p>
                            <p className="font-medium">{stake.returnedAmount?.toFixed(2) || (stake.amount + stake.accruedRewards - (stake.penalty || 0)).toFixed(2)} coins</p>
                          </div>
                        </div>
                      </div>
                    ))}

                    {Array.isArray(history) && history.map(transaction => (
                      <div
                        key={transaction.id}
                        className="p-4 border border-th-line rounded-lg bg-th-raised"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-panel border border-white/5">
                              {transaction.type === 'claim' ? (
                                <Check className="w-4 h-4 text-green-500" />
                              ) : (
                                <CoinsIcon className="w-4 h-4 text-th-muted" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium">
                                {transaction.type === 'claim' ? 'Stake Claimed' : 'Stake Created'}
                              </p>
                              <p className="text-xs text-th-muted">
                                {formatDateFromNow(transaction.timestamp)}
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-th-muted" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <BarChart4 className="w-12 h-12 text-th-muted mb-3 opacity-50" />
                    <p className="text-th-muted">No staking history yet</p>
                    <p className="text-sm text-th-muted mt-1">Your claimed stakes and transactions will appear here</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog */}
      {isDialogVisible && (
        <div className="fixed inset-0 flex items-center justify-center z-50">
          <div
            className={`fixed inset-0 transition-opacity duration-300 ${dialogAnimation ? 'opacity-100' : 'opacity-0'
              }`}
            onClick={() => setConfirmDialog(null)}
          ></div>
          <div
            className={`relative bg-th-raised border border-white/5 rounded-lg w-full max-w-md p-6 transition-all duration-300 ${dialogAnimation}`}
          >
            <div className="mb-4">
              <h2 className="text-lg font-medium">
                {confirmDialog?.type === 'stake' ? 'Confirm Saving' : 'Confirm Claim'}
              </h2>
              <p className="text-th-muted mt-1">
                {confirmDialog?.type === 'stake'
                  ? 'Are you sure you want to save your coins?'
                  : 'Are you sure you want to claim this savings?'}
              </p>
            </div>

            <div className="space-y-4 py-4">
              {confirmDialog?.type === 'stake' && (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Saving Plan:</span>
                    <span>{confirmDialog.plan?.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Amount:</span>
                    <span>{confirmDialog.amount?.toLocaleString()} coins</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">APY Rate:</span>
                    <span>{confirmDialog.plan?.apy}%</span>
                  </div>
                  {confirmDialog.calculatedReward && (
                    <div className="flex justify-between text-sm">
                      <span className="text-th-muted">Projected return:</span>
                      <span>{confirmDialog.calculatedReward.toFixed(2)} coins</span>
                    </div>
                  )}
                  {confirmDialog.plan?.minDuration > 0 && (
                    <div className="pt-3 border-t border-th-line text-sm">
                      <span className="text-amber-500 flex items-center gap-1">
                        <AlertCircle className="w-4 h-4" />
                        {confirmDialog.plan.penaltyPercent}% penalty for withdrawals before {Math.floor(confirmDialog.plan.minDuration / (24 * 60 * 60 * 1000))} days
                      </span>
                    </div>
                  )}
                </div>
              )}

              {confirmDialog?.type === 'claim' && (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Saving Plan:</span>
                    <span>{confirmDialog.stake?.planDetails?.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Original Amount:</span>
                    <span>{(confirmDialog.stake?.amount || 0).toLocaleString()} coins</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Earned Rewards:</span>
                    <span className="text-green-500">+{confirmDialog.stake?.accruedRewards.toFixed(2)} coins</span>
                  </div>

                  {(confirmDialog.stake?.planDetails?.minDuration ?? 0) > 0 &&
                    confirmDialog.stake?.endTime &&
                    Date.now() < confirmDialog.stake.endTime && (
                      <div className="pt-3 border-t border-th-line text-sm">
                        <span className="text-amber-500 flex items-center gap-1">
                          <AlertCircle className="w-4 h-4" />
                          Early withdrawal will incur a {confirmDialog.stake.planDetails?.penaltyPercent}% fee on the staked amount
                        </span>
                      </div>
                    )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-md border border-white/5 text-th-muted hover:text-white hover:bg-white/5 font-medium text-sm transition active:scale-95"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmDialog?.type === 'stake' ? handleStake() : handleClaim(confirmDialog?.stake?.id || '')}
                className="px-4 py-2 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95 flex items-center justify-center gap-2"
              >
                {loading.stake || loading[`claim-${confirmDialog?.type === 'claim' ? confirmDialog.stake.id : ''}`] ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Confirm {confirmDialog?.type === 'stake' ? 'Save' : 'Claim'}
              </button>
            </div>
          </div>
        </div>
      )}
      <TosModal open={tosOpen} onAccept={handleTosAccept} onCancel={handleTosCancel} />
    </div>
  );
}
