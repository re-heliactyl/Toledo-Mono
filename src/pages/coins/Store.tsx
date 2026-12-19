import type { components } from '@/lib/api/schema';
import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Server,
  Cpu,
  MemoryStick,
  HardDrive,
  Plus,
  RefreshCw,
  Coins,
  X,
  Check,
  Zap,
  Rocket,
  Clock,
  Calendar,
  ChevronDown,
  Package,
  Shield,
  Star,
  CreditCard,
  Infinity as InfinityIcon,
  type LucideIcon
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import { useSettings } from '../../hooks/useSettings';
import { useTheme } from '@/hooks/useTheme';
import { usePromotions, PromotionsBanner, PromoCodeInput, DiscountedPrice, type PromoQuote } from '@/components/Promotions';
import { TosModal, useTosGate } from '@/components/TosModal';
import { AdSlot } from '@/components/ads/AdSlot';

type BoostType = components['schemas']['boostApply']['boostType'];
type BoostDuration = components['schemas']['boostApply']['duration'];
const isBoostType = (value: string): value is BoostType => ['performance', 'cpu', 'memory', 'storage', 'extreme'].includes(value);
const isBoostDuration = (value: string): value is BoostDuration => ['1h', '3h', '6h', '12h', '24h'].includes(value);

type StoreTab = 'bundles' | 'resources' | 'boosts';
type ResourceType = 'ram' | 'disk' | 'cpu' | 'servers';
type BundleType = 'auto_renew' | 'upgraded_pack' | 'god_pack';

interface ResourceMultipliers {
  ram: number;
  cpu: number;
  disk: number;
}

interface BoostTypeInfo {
  name: string;
  description: string;
  icon?: string;
  resourceMultiplier: ResourceMultipliers;
  prices: Record<string, number>;
}

interface StoreConfig {
  userBalance?: number;
  prices?: {
    resources?: Partial<Record<ResourceType, number>>;
  };
  multipliers?: Partial<Record<ResourceType, number>>;
  limits?: Partial<Record<ResourceType, number>>;
  canAfford?: Partial<Record<ResourceType, boolean>>;
  error?: string;
  message?: string;
}

interface BundleStatus {
  subscriptionDays?: number;
  prices?: Partial<Record<BundleType, number>>;
  activePacks?: Record<
    string,
    {
      daysRemaining?: number;
      hasStripeSubscription?: boolean;
      expiresAt?: string;
    }
  >;
  hasAutoRenew?: boolean;
  hasUpgradedPack?: boolean;
  hasGodPack?: boolean;
  hasPaidGodPack?: boolean;
  mantleBundleCard?: boolean;
  perks?: {
    appAfkAccess?: boolean;
    godPackVpnAccess?: boolean;
  };
}

interface ServerOption {
  attributes: {
    id: string | number;
    name: string;
  };
}

type ConfirmDialogState =
  | {
      type: 'resource';
      resourceType: ResourceType;
      amount: number;
      resourceAmount: number;
      totalPrice: number;
      title: string;
      unit: string;
    }
  | {
      type: 'boost';
      server: string;
      serverId: string;
      boostType: string;
      boostName: string;
      duration: string;
      price: number;
      isScheduled: boolean;
      scheduledTime: string | null;
      resourceMultipliers: ResourceMultipliers;
    }
  | {
      type: 'subscription';
      bundleType: BundleType;
    };

function PerkItem({ title, children }: { title?: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
      <span className="text-th-muted">
        {title && <strong className="text-white font-medium">{title}</strong>}
        {title && children ? ' ' : null}
        {children}
      </span>
    </li>
  );
}

export default function StorePage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { allowUserThemes } = useTheme();
  const { settings } = useSettings();
  const [activeTab, setActiveTab] = useState<StoreTab>('bundles');
  const highlightedBundle = searchParams.get('highlight') as BundleType | null;
  const autoAppliedPromoRef = useRef<string | null>(null);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isDialogVisible, setIsDialogVisible] = useState(false);
  const [dialogAnimation, setDialogAnimation] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoQuote | null>(null);
  const { data: promotionsData } = usePromotions();
  const { tosOpen, withTosGate, handleTosAccept, handleTosCancel } = useTosGate();

  // For boost purchases
  const [selectedServer, setSelectedServer] = useState('');
  const [selectedBoostType, setSelectedBoostType] = useState('');
  const [selectedDuration, setSelectedDuration] = useState('');
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledTime, setScheduledTime] = useState('');

  // Get store configuration
  const { data: storeConfig, isLoading: loadingConfig, error: configError } = useQuery({
    queryKey: ['storeConfig'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/store/config')) as unknown as StoreConfig;
    },
    retry: false
  });

  // Get bundle subscriptions status
  const { data: bundleStatus } = useQuery({
    queryKey: ['bundleStatus'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/bundles/status')) as unknown as BundleStatus;
    },
    retry: false
  });

  // Get available boost types
  const { data: boostTypes, isLoading: loadingBoosts } = useQuery({
    queryKey: ['boostTypes'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/boosts/types')) as unknown as Record<string, BoostTypeInfo>;
    },
    retry: false,
    enabled: activeTab === 'boosts'
  });

  // Get user servers
  const { data: servers, isLoading: loadingServers } = useQuery({
    queryKey: queryKeys.servers.list(),
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/v5/servers')) as unknown as ServerOption[] & { error?: string };
    },
    retry: false,
    enabled: activeTab === 'boosts'
  });

  // Auto-apply promo code passed via ?promo=CODE (e.g. from referral milestone reward)
  useEffect(() => {
    const promoParam = searchParams.get('promo')?.trim();
    if (!promoParam || autoAppliedPromoRef.current === promoParam) return;
    autoAppliedPromoRef.current = promoParam;
    setActiveTab('bundles');

    let cancelled = false;
    (async () => {
      try {
        const quote = unwrapApiResponse(
          await apiClient.POST('/api/v5/discounts/quote', { body: { code: promoParam } }),
        ) as PromoQuote;
        if (!cancelled) {
          setAppliedPromo(quote);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, 'Promo code could not be applied'));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Handle dialog animations
  useEffect(() => {
    if (confirmDialog) {
      setIsDialogVisible(true);
      setTimeout(() => setDialogAnimation('opacity-100 scale-100'), 10);
    } else {
      setDialogAnimation('opacity-0 scale-95');
      setTimeout(() => setIsDialogVisible(false), 300);
    }
  }, [confirmDialog]);

  // Set default values when data is loaded
  useEffect(() => {
    if (boostTypes && Object.keys(boostTypes).length > 0 && !selectedBoostType) {
      setSelectedBoostType(Object.keys(boostTypes)[0]);
    }

    if (Array.isArray(servers) && servers.length > 0 && !selectedServer) {
      setSelectedServer(String(servers[0]?.attributes?.id ?? ''));
    }

    if (boostTypes && selectedBoostType && !selectedDuration) {
      // Set default duration to 1h
      setSelectedDuration('1h');
    }
  }, [boostTypes, servers, selectedBoostType, selectedServer, selectedDuration]);

  // Configure initial scheduled time (1 hour from now) when scheduled mode is enabled
  useEffect(() => {
    if (isScheduled) {
      const oneHourFromNow = new Date();
      oneHourFromNow.setHours(oneHourFromNow.getHours() + 1);

      // Format to YYYY-MM-DDThh:mm
      const year = oneHourFromNow.getFullYear();
      const month = String(oneHourFromNow.getMonth() + 1).padStart(2, '0');
      const day = String(oneHourFromNow.getDate()).padStart(2, '0');
      const hours = String(oneHourFromNow.getHours()).padStart(2, '0');
      const minutes = String(oneHourFromNow.getMinutes()).padStart(2, '0');

      setScheduledTime(`${year}-${month}-${day}T${hours}:${minutes}`);
    }
  }, [isScheduled]);

  const resourceLabels: Record<ResourceType, string> = {
    ram: 'MB RAM',
    disk: 'MB Storage',
    cpu: '% CPU',
    servers: 'Server Slots'
  };

  // Resource purchase handler
  const buyResource = async (type: ResourceType, amount: number) => {
    try {
      setLoading(prev => ({ ...prev, [type]: true }));
      setError('');
      setSuccess('');

      unwrapApiResponse(await apiClient.POST('/api/store/buy', {
        body: {
          resourceType: type,
          amount,
          tosAccepted: true
        }
      }));

      setSuccess(`Successfully purchased ${amount} units of ${type}!`);
      await queryClient.invalidateQueries({ queryKey: ['storeConfig'] });
      setConfirmDialog(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to make purchase'));
    } finally {
      setLoading(prev => ({ ...prev, [type]: false }));
    }
  };

  // Boost purchase handler
  const purchaseBoost = async () => {
    if (!selectedServer || !isBoostType(selectedBoostType) || !isBoostDuration(selectedDuration)) {
      setError('Please select a server, boost type, and duration');
      return;
    }

    try {
      setLoading(prev => ({ ...prev, boost: true }));
      setError('');
      setSuccess('');

      if (isScheduled) {
        if (!scheduledTime) {
          setError('Please select a scheduled time');
          setLoading(prev => ({ ...prev, boost: false }));
          return;
        }

        const scheduledTimeMs = new Date(scheduledTime).getTime();

        if (isNaN(scheduledTimeMs) || scheduledTimeMs <= Date.now()) {
          setError('Scheduled time must be in the future');
          setLoading(prev => ({ ...prev, boost: false }));
          return;
        }

        unwrapApiResponse(await apiClient.POST('/api/boosts/schedule', {
          body: {
            serverId: selectedServer,
            boostType: selectedBoostType,
            duration: selectedDuration,
            startTime: scheduledTimeMs,
            tosAccepted: true
          }
        }));

        setSuccess(`Successfully scheduled a ${boostTypes?.[selectedBoostType]?.name ?? 'server'} boost for your server!`);
      } else {
        unwrapApiResponse(await apiClient.POST('/api/boosts/apply', {
          body: {
            serverId: selectedServer,
            boostType: selectedBoostType,
            duration: selectedDuration,
            tosAccepted: true
          }
        }));

        setSuccess(`Successfully applied a ${boostTypes?.[selectedBoostType]?.name ?? 'server'} boost to your server!`);
      }

      await queryClient.invalidateQueries({ queryKey: ['storeConfig'] });
      setConfirmDialog(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to purchase boost'));
    } finally {
      setLoading(prev => ({ ...prev, boost: false }));
    }
  };

  const subscriptionDays = bundleStatus?.subscriptionDays ?? 30;
  const BUNDLE_FALLBACK_PRICES: Record<BundleType, number> = { auto_renew: 2.99, upgraded_pack: 3.99, god_pack: 5.49 };

  // Price of a bundle after the applied promo code, or the best automatic promotion.
  const getBundlePricing = (type: BundleType) => {
    const price = bundleStatus?.prices?.[type] ?? BUNDLE_FALLBACK_PRICES[type] ?? 0;
    const promoBundles = promotionsData?.bundles as Record<string, { finalPrice: number }> | undefined;
    const auto = promoBundles?.[type];
    const autoPrice = auto ? auto.finalPrice : price;
    const promoPricing = appliedPromo?.pricing as Record<string, { finalPrice: number }> | undefined;
    const fromCode = promoPricing?.[type];
    // A code replaces the automatic promotion, so only use it when it is cheaper.
    if (fromCode && fromCode.finalPrice < autoPrice && appliedPromo) {
      return { price, finalPrice: fromCode.finalPrice, code: appliedPromo.discount.code };
    }
    return { price, finalPrice: autoPrice, code: null };
  };

  // Subscription bundle purchase handler - redirects to Stripe
  const _doPurchaseSubscription = async (type: BundleType) => {
    try {
      setLoading(prev => ({ ...prev, [type]: true }));
      setError('');
      setSuccess('');

      const { code } = getBundlePricing(type);
      const data = unwrapApiResponse(await apiClient.POST('/api/bundles/create-checkout', {
        body: code ? { type, discount_code: code, tosAccepted: true } : { type, tosAccepted: true }
      }));

      // Redirect to Stripe Checkout
      if (typeof data?.url === 'string') {
        window.location.href = data.url;
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to initiate purchase'));
      setLoading(prev => ({ ...prev, [type]: false }));
    }
  };

  const purchaseSubscription = (type: BundleType) => {
    withTosGate(() => _doPurchaseSubscription(type));
  };

  // Open confirmation dialog for resource purchase
  const handleResourcePurchaseClick = (
    type: ResourceType,
    amount: number,
    resourceAmount: number,
    totalPrice: number,
    title: string,
    unit: string
  ) => {
    withTosGate(() => {
      setConfirmDialog({
        type: 'resource',
        resourceType: type,
        amount,
        resourceAmount,
        totalPrice,
        title,
        unit
      });
    });
  };

  // Open confirmation dialog for boost purchase
  const handleBoostPurchaseClick = () => {
    if (!selectedServer || !isBoostType(selectedBoostType) || !isBoostDuration(selectedDuration)) {
      setError('Please select a server, boost type, and duration');
      return;
    }

    const selectedServerObj = Array.isArray(servers) ? servers.find(s => String(s.attributes.id) === selectedServer) : null;
    const boostTypeObj = boostTypes?.[selectedBoostType];
    if (!boostTypeObj) return;
    const price = boostTypeObj?.prices?.[selectedDuration] || 0;

    if (isScheduled && (!scheduledTime || new Date(scheduledTime).getTime() <= Date.now())) {
      setError('Scheduled time must be in the future');
      return;
    }

    withTosGate(() => {
      setConfirmDialog({
        type: 'boost',
        server: selectedServerObj?.attributes?.name || 'Unknown server',
        serverId: selectedServer,
        boostType: selectedBoostType,
        boostName: boostTypeObj.name,
        duration: selectedDuration,
        price,
        isScheduled,
        scheduledTime: isScheduled ? new Date(scheduledTime).toLocaleString() : null,
        resourceMultipliers: boostTypeObj.resourceMultiplier
      });
    });
  };

  // Resource card component
  const ResourceCard = ({
    title,
    icon: Icon,
    type,
    description,
    pricePerUnit
  }: {
    title: string;
    icon: LucideIcon;
    type: ResourceType;
    description: string;
    pricePerUnit: number;
  }) => {
    const [amount, setAmount] = useState(1);
    const totalPrice = amount * pricePerUnit;
    const canAfford = Boolean(storeConfig?.canAfford?.[type]) && (storeConfig?.userBalance || 0) >= totalPrice;
    const resourceAmount = amount * (storeConfig?.multipliers?.[type] || 0);
    const maxAmount = storeConfig?.limits?.[type] || 10;

    return (
      <div className="border border-th-line rounded-lg bg-transparent">
        <div className="p-4 pb-3 border-b border-th-line">
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
              <Icon className="w-4 h-4 text-th-muted" />
            </div>
            <h3 className="font-normal text-sm">{title}</h3>
          </div>
        </div>
        <div className="p-4 pb-3 space-y-4">
          <p className="text-sm text-th-muted">{description}</p>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max={maxAmount}
              value={amount}
              onChange={(e) => setAmount(Math.max(1, Math.min(maxAmount, parseInt(e.target.value) || 1)))}
              className="flex-1 px-2 py-1 bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md text-sm focus:outline-none transition-colors"
            />
            <span className="text-sm text-th-muted">units</span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-th-muted">Amount:</span>
              <span className="text-white">{resourceAmount} {resourceLabels[type]}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-th-muted">Price:</span>
              <span className="text-white">{totalPrice} coins</span>
            </div>
          </div>
        </div>
        <div className="p-4 pt-2">
          <button
            className={`w-full py-2 flex items-center justify-center rounded-md font-medium text-sm transition active:scale-95 ${!canAfford || loading[type]
                ? 'bg-white/20 text-white/60 cursor-not-allowed'
                : 'bg-white text-black hover:bg-white/90'
              }`}
            onClick={() => handleResourcePurchaseClick(type, amount, resourceAmount, totalPrice, title, resourceLabels[type])}
            disabled={!canAfford || loading[type]}
          >
            {loading[type] ? (
              <RefreshCw className="w-4 h-4 animate-spin mr-2" />
            ) : (
              canAfford ? (
                <Plus className="w-4 h-4 mr-2" />
              ) : null
            )}
            {canAfford ? 'Purchase' : 'Insufficient balance'}
          </button>
        </div>
      </div>
    );
  };

  // Boost type card
  const BoostCard = ({
    boostType,
    isSelected,
    onClick
  }: {
    boostType: BoostTypeInfo;
    isSelected: boolean;
    onClick: () => void;
  }) => {
    return (
      <div
        className={`border rounded-lg p-4 cursor-pointer transition-all ${isSelected
            ? 'border-white/30 bg-white/5'
            : 'border-th-line hover:bg-th-raised/50'
          }`}
        onClick={onClick}
      >
        <h1 className="font-medium text-white text-sm">{boostType.name}</h1>
        <p className="text-xs text-th-muted min-h-[40px]">{boostType.description}</p>
        <div className="mt-3 grid grid-cols-3 gap-1 text-xs">
          <div className="flex flex-col items-center p-1 rounded bg-th-raised/70">
            <span className="text-th-muted">RAM</span>
            <span className="text-white">{boostType.resourceMultiplier.ram}x</span>
          </div>
          <div className="flex flex-col items-center p-1 rounded bg-th-raised/70">
            <span className="text-th-muted">CPU</span>
            <span className="text-white">{boostType.resourceMultiplier.cpu}x</span>
          </div>
          <div className="flex flex-col items-center p-1 rounded bg-th-raised/70">
            <span className="text-th-muted">Disk</span>
            <span className="text-white">{boostType.resourceMultiplier.disk}x</span>
          </div>
        </div>
      </div>
    );
  };

  // Loading state
  const isActuallyLoading = loadingConfig || (activeTab === 'boosts' && (loadingBoosts || loadingServers));
  const hasError = configError || storeConfig?.error || (activeTab === 'boosts' && (boostTypes?.error || (!Array.isArray(servers) && servers))) || (!loadingConfig && !storeConfig?.prices);

  if (isActuallyLoading && !hasError) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
        </div>
      </div>
    );
  }

  if (hasError && !storeConfig?.prices) {
    return (
      <div className="p-6">
        <div className="rounded-md border border-red-500/20 bg-red-500/10 text-red-500 p-4 flex items-start">
          <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0" />
          <div>
            <h3 className="font-medium">Error loading store</h3>
            <p className="text-sm mt-1">
              {getApiErrorMessage(configError, storeConfig?.error || storeConfig?.message || "Failed to load store configuration. Please try again later.")}
            </p>
            <button
              onClick={() => queryClient.invalidateQueries({ queryKey: ['storeConfig'] })}
              className="mt-3 px-3 py-1 bg-red-500 text-white rounded text-xs font-medium hover:bg-red-600 transition"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const appliedPricingMap = appliedPromo?.pricing as Record<string, unknown> | undefined;

  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      {/* Header section */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Store</h1>
          <p className="text-th-muted">Purchase resources and boosts for your servers</p>
        </div>
        <div className="hidden flex items-center gap-4">
          <div className="py-2 px-4 border border-th-line rounded-md flex items-center">
            <Coins className="w-4 h-4 mr-2 text-th-muted" />
            <span>{storeConfig?.userBalance || 0} coins</span>
          </div>
        </div>
      </div>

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

      {/* Tab navigation */}
      <div className="border-b border-th-line overflow-x-auto">
        <div className="flex space-x-2 w-max pb-px">
          <button
            onClick={() => setActiveTab('bundles')}
            className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'bundles'
                ? 'border-white text-white'
                : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
              }`}
          >
            <Package className="w-4 h-4" />
            Bundles
          </button>
          <button
            onClick={() => setActiveTab('resources')}
            className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'resources'
                ? 'border-white text-white'
                : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
              }`}
          >
            <Server className="w-4 h-4" />
            Resources
          </button>
          {settings?.features?.boosts !== false && (
            <button
              onClick={() => setActiveTab('boosts')}
              className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'boosts'
                  ? 'border-white text-white'
                  : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                }`}
            >
              <Rocket className="w-4 h-4" />
              Boosts
            </button>
          )}
        </div>
      </div>

      {/* Bundles Tab Content */}
      {activeTab === 'bundles' && (
        <div className="space-y-6">
          <PromotionsBanner promotions={promotionsData?.promotions} target={['auto_renew', 'upgraded_pack', 'god_pack']} />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-th-muted">
              Discounts apply to the first {subscriptionDays} days; renewals are billed at the regular price.
            </p>
            <div className="w-full sm:w-80">
              <PromoCodeInput applied={appliedPromo} onApplied={setAppliedPromo} />
            </div>
          </div>
          {appliedPromo && !['auto_renew', 'upgraded_pack', 'god_pack'].some((t) => appliedPricingMap?.[t]) && (
            <p className="text-sm text-yellow-500/80">This code only applies to coin packages. Use it from your wallet.</p>
          )}
          {/* Bundle product cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Auto Renew Card */}
            <div className={`border rounded-lg bg-transparent flex flex-col ${highlightedBundle === 'auto_renew' ? 'border-blue-500/60 ring-1 ring-blue-500/40' : 'border-th-line'}`}>
              <div className="p-4 pb-3 border-b border-th-line">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                      <InfinityIcon className="w-4 h-4 text-blue-400" />
                    </div>
                    <h3 className="font-normal text-sm">Auto Renew</h3>
                  </div>
                  {highlightedBundle === 'auto_renew' && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-500/20 text-blue-200 border border-blue-500/30">
                      Recommended
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4 pb-3 space-y-4 flex-1">
                <DiscountedPrice {...getBundlePricing('auto_renew')} suffix={` / ${subscriptionDays} days`} />
                <p className="text-sm text-th-muted">
                  Never worry about renewing your servers again. Your servers will be automatically renewed for the entire subscription period.
                </p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Automatic renewal for all your servers</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">30 days of hassle-free hosting</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Servers stay online automatically</span>
                  </li>
                </ul>
              </div>
              <div className="p-4 pt-2">
                {bundleStatus?.hasAutoRenew ? (
                  <div className="w-full py-2 text-center rounded-md bg-emerald-500/10 text-emerald-400 text-sm font-medium">
                    Currently Active
                  </div>
                ) : (
                  <button
                    className={`w-full py-2 flex items-center justify-center rounded-md font-medium text-sm transition active:scale-95 ${
                      loading.auto_renew
                        ? 'bg-white/20 text-white/60 cursor-not-allowed'
                        : 'bg-white text-black hover:bg-white/90'
                    }`}
                    onClick={() => purchaseSubscription('auto_renew')}
                    disabled={loading.auto_renew}
                  >
                    {loading.auto_renew ? (
                      <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <CreditCard className="w-4 h-4 mr-2" />
                    )}
                    Subscribe Now
                  </button>
                )}
              </div>
            </div>

            {/* Upgraded Pack Card */}
            <div className={`border rounded-lg bg-transparent flex flex-col ${highlightedBundle === 'upgraded_pack' ? 'border-purple-500/60 ring-1 ring-purple-500/40' : 'border-th-line'}`}>
              <div className="p-4 pb-3 border-b border-th-line">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                      <Star className="w-4 h-4 text-purple-400" />
                    </div>
                    <h3 className="font-normal text-sm">Upgraded Pack</h3>
                  </div>
                  {highlightedBundle === 'upgraded_pack' && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-500/30">
                      Recommended
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4 pb-3 space-y-4 flex-1">
                <DiscountedPrice {...getBundlePricing('upgraded_pack')} suffix={` / ${subscriptionDays} days`} />
                <p className="text-sm text-th-muted">
                  Boost your experience with 1.5x multipliers on AFK earnings and increased resource limits.
                </p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">1.5x coins on the AFK page</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">1.5x RAM & Disk purchase limits per server</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">
                      <strong className="text-white font-medium">No ads:</strong> Zero ads across the dashboard and bypass Anti-AdBlock
                    </span>
                  </li>
                  {bundleStatus?.perks?.appAfkAccess && (
                    <PerkItem title="AFK from the app:">Earn AFK coins from the official app, not only the browser</PerkItem>
                  )}
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Valid for 30 days</span>
                  </li>
                </ul>
              </div>
              <div className="p-4 pt-2">
                {bundleStatus?.hasUpgradedPack ? (
                  <div className="w-full py-2 text-center rounded-md bg-emerald-500/10 text-emerald-400 text-sm font-medium">
                    Currently Active
                  </div>
                ) : (
                  <button
                    className={`w-full py-2 flex items-center justify-center rounded-md font-medium text-sm transition active:scale-95 ${
                      loading.upgraded_pack
                        ? 'bg-white/20 text-white/60 cursor-not-allowed'
                        : 'bg-white text-black hover:bg-white/90'
                    }`}
                    onClick={() => purchaseSubscription('upgraded_pack')}
                    disabled={loading.upgraded_pack}
                  >
                    {loading.upgraded_pack ? (
                      <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <CreditCard className="w-4 h-4 mr-2" />
                    )}
                    Subscribe Now
                  </button>
                )}
              </div>
            </div>

            {/* God Pack Card */}
            <div className={`border rounded-lg bg-transparent flex flex-col ${highlightedBundle === 'god_pack' ? 'border-amber-500/60 ring-1 ring-amber-500/40' : 'border-th-line'}`}>
              <div className="p-4 pb-3 border-b border-th-line">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-th-raised border border-white/5">
                      <Shield className="w-4 h-4 text-amber-400" />
                    </div>
                    <h3 className="font-normal text-sm">God Pack</h3>
                  </div>
                  {highlightedBundle === 'god_pack' && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/30">
                      Recommended
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4 pb-3 space-y-4 flex-1">
                <DiscountedPrice {...getBundlePricing('god_pack')} suffix={` / ${subscriptionDays} days`} />
                <p className="text-sm text-th-muted">
                  The ultimate package. Everything from Auto Renew and Upgraded Pack, plus exclusive custom games, dedicated high-performance nodes, and full app customization.
                </p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Everything in Auto Renew</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Everything in Upgraded Pack</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">
                      <strong className="text-white font-medium">No ads:</strong> Zero ads across the dashboard and bypass Anti-AdBlock
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">
                      <strong className="text-white font-medium">Exclusive custom games:</strong> Access to custom game eggs (FiveM, PocketMine-MP, GMod, etc.)
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">
                      <strong className="text-white font-medium">Exclusive dedicated nodes:</strong> High-performance nodes & dedicated network
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">
                      <strong className="text-white font-medium">Desktop App Customization:</strong> full custom themes, background & colors
                    </span>
                  </li>
                  {allowUserThemes && (
                    <PerkItem title="Dashboard themes:">Pick your own dashboard theme from your account settings</PerkItem>
                  )}
                  {bundleStatus?.perks?.godPackVpnAccess && (
                    <PerkItem title="VPN access:">Sign in and use the dashboard while connected to a VPN</PerkItem>
                  )}
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Exclusive Discord role</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
                    <span className="text-th-muted">Priority support on Discord</span>
                  </li>
                </ul>
              </div>
              <div className="p-4 pt-2 space-y-2">
                {bundleStatus?.hasPaidGodPack ? (
                  <div className="w-full py-2 text-center rounded-md bg-emerald-500/10 text-emerald-400 text-sm font-medium">
                    Currently Active
                  </div>
                ) : (
                  <>
                    {bundleStatus?.hasGodPack && (
                      <div className="w-full py-1.5 px-3 text-center rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-medium">
                        Free Trial Active
                        {typeof bundleStatus.activePacks?.god_pack?.daysRemaining === 'number'
                          ? ` (${bundleStatus.activePacks.god_pack.daysRemaining}d left)`
                          : ''}
                      </div>
                    )}
                    <button
                      className={`w-full py-2 flex items-center justify-center rounded-md font-medium text-sm transition active:scale-95 ${
                        loading.god_pack
                          ? 'bg-white/20 text-white/60 cursor-not-allowed'
                          : 'bg-white text-black hover:bg-white/90'
                      }`}
                      onClick={() => purchaseSubscription('god_pack')}
                      disabled={loading.god_pack}
                    >
                      {loading.god_pack ? (
                        <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                      ) : (
                        <CreditCard className="w-4 h-4 mr-2" />
                      )}
                      {bundleStatus?.hasGodPack ? 'Subscribe & Renew Now' : 'Subscribe Now'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Purchase rules info */}
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line">
              <h3 className="font-normal text-lg">Purchase rules</h3>
            </div>
            <div className="p-4 space-y-2 text-sm text-th-muted">
              <p>
                <span className="text-white font-medium">God Pack</span> includes everything from Auto Renew and Upgraded Pack.
                If you already own God Pack, you cannot purchase Auto Renew or Upgraded Pack separately.
              </p>
              <p>
                <span className="text-white font-medium">Auto Renew</span> — if you already have it, you can still purchase
                Upgraded Pack to add its perks on top. However, you cannot purchase God Pack.
              </p>
              <p>
                <span className="text-white font-medium">Upgraded Pack</span> — if you already have it, you can still purchase
                Auto Renew to add its perks on top. However, you cannot purchase God Pack.
              </p>
              <p className="text-xs text-th-muted pt-2 border-t border-th-line">
                Bundle subscriptions are 30-day passes. At the end of the period, the subscription expires and benefits are removed.
                Stripe handles recurring billing automatically each month.
              </p>
            </div>
          </div>

          {/* Mantle promotion card */}
          {bundleStatus?.mantleBundleCard === true && (
          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-th-muted">
                  Looking for more performance? <strong className="text-white">Mantle</strong> offers
                  dedicated French infrastructure with native Intel Xeon performance and NVMe storage.
                </p>
                <a
                  href="https://mantle.overnode.fr"
                  target="_blank"
                  rel="noreferrer"
                  className="flex-shrink-0 px-4 py-2 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95 text-center whitespace-nowrap"
                >
                  See offers
                </a>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Resources Tab Content */}
      {activeTab === 'resources' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ResourceCard
              title="Memory"
              icon={MemoryStick}
              type="ram"
              description="Purchase additional RAM for your servers"
              pricePerUnit={storeConfig?.prices?.resources?.ram || 0}
            />
            <ResourceCard
              title="Storage"
              icon={HardDrive}
              type="disk"
              description="Purchase additional storage space"
              pricePerUnit={storeConfig?.prices?.resources?.disk || 0}
            />
            <ResourceCard
              title="CPU"
              icon={Cpu}
              type="cpu"
              description="Purchase additional CPU power"
              pricePerUnit={storeConfig?.prices?.resources?.cpu || 0}
            />
            <ResourceCard
              title="Server Slots"
              icon={Server}
              type="servers"
              description="Purchase additional server slots"
              pricePerUnit={storeConfig?.prices?.resources?.servers || 0}
            />
          </div>

          <div className="border border-th-line rounded-lg bg-transparent">
            <div className="p-4 pb-3 border-b border-th-line">
              <h3 className="font-normal text-lg">More information</h3>
            </div>
            <div className="p-4 space-y-2">
              <p className="text-sm text-th-muted">
                Purchase additional resources for your servers using coins. Maximum limits per resource type:
                {storeConfig?.limits && Object.entries(storeConfig.limits).map(([type, limit]) => (
                  <span key={type} className="ml-1">
                    {type}: {limit},
                  </span>
                ))}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Boosts Tab Content */}
      {settings?.features?.boosts !== false && activeTab === 'boosts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Boost selection section */}
            <div className="lg:col-span-2 space-y-6">
              <div className="border border-th-line rounded-lg bg-transparent">
                <div className="p-4 pb-3 border-b border-th-line">
                  <h3 className="font-normal text-lg">Choose Boost Type</h3>
                </div>
                <div className="p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {boostTypes && typeof boostTypes === 'object' && Object.entries(boostTypes).map(([id, boostType]) => (
                      <BoostCard
                        key={id}
                        boostType={boostType}
                        isSelected={selectedBoostType === id}
                        onClick={() => setSelectedBoostType(id)}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="border border-th-line rounded-lg bg-transparent">
                <div className="p-4 pb-3 border-b border-th-line">
                  <h3 className="font-normal text-lg">Server & Duration</h3>
                </div>
                <div className="p-4 space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm text-th-muted block">Select Server</label>
                    <div className="relative">
                      <select
                        value={selectedServer}
                        onChange={(e) => setSelectedServer(e.target.value)}
                        className="w-full appearance-none bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors pr-10"
                      >
                        {Array.isArray(servers) && servers.map(server => (
                          <option key={server.attributes.id} value={server.attributes.id}>
                            {server.attributes.name}
                          </option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                        <ChevronDown className="w-4 h-4 text-th-muted" />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-th-muted block">Duration</label>
                    <div className="grid grid-cols-1 md:grid-cols-3 sm:grid-cols-5 gap-2">
                      {selectedBoostType && boostTypes?.[selectedBoostType]?.prices && Object.keys(boostTypes[selectedBoostType].prices).map(duration => (
                        <button
                          key={duration}
                          className={`py-2 rounded-md font-medium text-sm transition active:scale-95 ${selectedDuration === duration
                              ? 'bg-white text-black'
                              : 'border border-th-line text-th-muted hover:text-white hover:bg-white/5'
                            }`}
                          onClick={() => setSelectedDuration(duration)}
                        >
                          {duration}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-4">
                    <input
                      type="checkbox"
                      id="schedule-boost"
                      checked={isScheduled}
                      onChange={(e) => setIsScheduled(e.target.checked)}
                      className="rounded-sm bg-th-line-strong border-white/5 focus:ring-white/20 focus:ring-offset-0 text-white"
                    />
                    <label htmlFor="schedule-boost" className="text-sm">Schedule for later</label>
                  </div>

                  {isScheduled && (
                    <div className="space-y-2">
                      <label className="text-sm text-th-muted block">Scheduled Time</label>
                      <input
                        type="datetime-local"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="w-full bg-th-line-strong focus:bg-th-line-strong/50 border border-white/5 focus:border-white/5 focus:ring-1 focus:ring-white/20 rounded-md p-2 text-sm focus:outline-none transition-colors"
                        min={new Date().toISOString().slice(0, 16)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Boost summary and purchase section */}
            <div className="lg:col-span-1 space-y-6">
              <div className="border border-th-line rounded-lg bg-transparent">
                <div className="p-4 pb-3 border-b border-th-line">
                  <h3 className="font-normal text-lg">Boost Summary</h3>
                </div>
                <div className="p-4 space-y-4">
                  {selectedBoostType && boostTypes?.[selectedBoostType] ? (
                    <>
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="font-medium">{boostTypes[selectedBoostType].name}</p>
                          <p className="text-xs text-th-muted">{boostTypes[selectedBoostType].description}</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-th-muted">Server:</span>
                          <span>
                            {Array.isArray(servers) && selectedServer
                              ? servers.find(s => String(s.attributes.id) === selectedServer)?.attributes?.name || 'Unknown'
                              : 'Select a server'}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-th-muted">Duration:</span>
                          <span>{selectedDuration || 'Select duration'}</span>
                        </div>
                        {isScheduled && (
                          <div className="flex justify-between text-sm">
                            <span className="text-th-muted">Scheduled for:</span>
                            <span>
                              {scheduledTime
                                ? new Date(scheduledTime).toLocaleString()
                                : 'Select time'}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm">
                          <span className="text-th-muted">Price:</span>
                          <span>
                            {selectedBoostType && selectedDuration
                              ? `${boostTypes?.[selectedBoostType]?.prices?.[selectedDuration] || 0} coins`
                              : '0 coins'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-th-line">
                        <div className="space-y-3">
                          <p className="text-sm font-medium">Resource Multipliers:</p>
                          <div className="grid grid-cols-3 gap-3">
                            <div className="flex flex-col items-center p-2 rounded bg-th-raised">
                              <MemoryStick className="w-4 h-4 text-th-muted mb-1" />
                              <span className="text-xs text-th-muted">RAM</span>
                              <span className="text-sm font-medium">{boostTypes[selectedBoostType].resourceMultiplier.ram}x</span>
                            </div>
                            <div className="flex flex-col items-center p-2 rounded bg-th-raised">
                              <Cpu className="w-4 h-4 text-th-muted mb-1" />
                              <span className="text-xs text-th-muted">CPU</span>
                              <span className="text-sm font-medium">{boostTypes[selectedBoostType].resourceMultiplier.cpu}x</span>
                            </div>
                            <div className="flex flex-col items-center p-2 rounded bg-th-raised">
                              <HardDrive className="w-4 h-4 text-th-muted mb-1" />
                              <span className="text-xs text-th-muted">Disk</span>
                              <span className="text-sm font-medium">{boostTypes[selectedBoostType].resourceMultiplier.disk}x</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-th-muted text-center py-4">Select a boost type to see details</p>
                  )}
                </div>
                <div className="p-4 pt-2">
                  <button
                    className={`w-full py-2 flex items-center justify-center rounded-md font-medium text-sm transition active:scale-95 ${!selectedServer || !selectedBoostType || !selectedDuration ||
                        (isScheduled && (!scheduledTime || new Date(scheduledTime).getTime() <= Date.now())) ||
                        loading.boost ||
                        (selectedBoostType && selectedDuration && boostTypes?.[selectedBoostType]?.prices?.[selectedDuration] !== undefined &&
                          (storeConfig?.userBalance || 0) < boostTypes[selectedBoostType].prices[selectedDuration])
                        ? 'bg-white/20 text-white/60 cursor-not-allowed'
                        : 'bg-white text-black hover:bg-white/90'
                      }`}
                    onClick={handleBoostPurchaseClick}
                    disabled={!selectedServer || !selectedBoostType || !selectedDuration ||
                      (isScheduled && (!scheduledTime || new Date(scheduledTime).getTime() <= Date.now())) ||
                      loading.boost ||
                      Boolean(selectedBoostType && selectedDuration && boostTypes?.[selectedBoostType]?.prices?.[selectedDuration] !== undefined &&
                        (storeConfig?.userBalance || 0) < boostTypes[selectedBoostType].prices[selectedDuration])}
                  >
                    {loading.boost ? (
                      <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                    ) : isScheduled ? (
                      <Calendar className="w-4 h-4 mr-2" />
                    ) : (
                      <Zap className="w-4 h-4 mr-2" />
                    )}
                    {!(boostTypes?.[selectedBoostType]?.prices?.[selectedDuration]) ? 'Select options' :
                      (storeConfig?.userBalance || 0) < boostTypes[selectedBoostType].prices[selectedDuration] ? 'Insufficient balance' :
                        isScheduled ? 'Schedule Boost' : 'Apply Boost Now'}
                  </button>
                </div>
              </div>

              <div className="border border-th-line rounded-lg bg-transparent">
                <div className="p-4 pb-3 border-b border-th-line">
                  <h3 className="font-normal text-lg">How boosts work</h3>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-start gap-2">
                    <Zap className="w-4 h-4 text-th-muted mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-th-muted">Server boosts temporarily multiply your server's resources for the selected duration.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-th-muted mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-th-muted">Boosts are active immediately or at your scheduled time and automatically expire after the duration.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <X className="w-4 h-4 text-th-muted mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-th-muted">You can cancel active boosts for a partial refund proportional to remaining time.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-th-muted mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-th-muted">Only one boost type can be active per server at a time.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {isDialogVisible && (
        <div className="fixed inset-0 flex items-center justify-center z-50">
          <div
            className={`fixed inset-0 transition-opacity duration-300 ${dialogAnimation ? 'opacity-100' : 'opacity-0'
              }`}
            onClick={() => setConfirmDialog(null)}
          ></div>
          <div
            className={`relative bg-th-raised border border-white/5 rounded-lg w-full max-w-xs md:max-w-md p-6 transition-all duration-300 ${dialogAnimation}`}
          >
            <div className="mb-4">
              <h2 className="text-lg font-medium">
                {confirmDialog?.type === 'resource' ? 'Confirm Purchase' : confirmDialog?.type === 'subscription' ? 'Confirm Subscription' : 'Confirm Boost'}
              </h2>
              <p className="text-th-muted mt-1">
                {confirmDialog?.type === 'resource'
                  ? 'Are you sure you want to purchase:'
                  : confirmDialog?.type === 'subscription'
                    ? 'Are you sure you want to purchase this subscription?'
                    : confirmDialog?.isScheduled
                      ? 'Are you sure you want to schedule this boost?'
                      : 'Are you sure you want to apply this boost?'}
              </p>
            </div>

            <div className="space-y-4 py-4">
              {confirmDialog?.type === 'resource' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Resource:</span>
                    <span>{confirmDialog?.title}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Amount:</span>
                    <span>{confirmDialog?.resourceAmount} {confirmDialog?.unit}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Cost:</span>
                    <span>{confirmDialog?.totalPrice} coins</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Balance after purchase:</span>
                    <span>{(storeConfig?.userBalance || 0) - (confirmDialog?.totalPrice || 0)} coins</span>
                  </div>
                </div>
              )}

              {confirmDialog?.type === 'boost' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Boost Type:</span>
                    <span>{confirmDialog?.boostName}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Server:</span>
                    <span>{confirmDialog?.server}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Duration:</span>
                    <span>{confirmDialog?.duration}</span>
                  </div>
                  {confirmDialog?.isScheduled && (
                    <div className="flex justify-between text-sm">
                      <span className="text-th-muted">Scheduled Time:</span>
                      <span>{confirmDialog?.scheduledTime}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Cost:</span>
                    <span>{confirmDialog?.price} coins</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-th-muted">Balance after purchase:</span>
                    <span>{(storeConfig?.userBalance || 0) - (confirmDialog?.price || 0)} coins</span>
                  </div>

                  <div className="pt-3 border-t border-th-line mt-2">
                    <p className="text-sm font-medium mb-2">Resource Multipliers:</p>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="flex flex-col items-center p-2 rounded bg-th-panel text-center">
                        <span className="text-xs text-th-muted">RAM</span>
                        <span className="text-sm">{confirmDialog?.resourceMultipliers?.ram}x</span>
                      </div>
                      <div className="flex flex-col items-center p-2 rounded bg-th-panel text-center">
                        <span className="text-xs text-th-muted">CPU</span>
                        <span className="text-sm">{confirmDialog?.resourceMultipliers?.cpu}x</span>
                      </div>
                      <div className="flex flex-col items-center p-2 rounded bg-th-panel text-center">
                        <span className="text-xs text-th-muted">Disk</span>
                        <span className="text-sm">{confirmDialog?.resourceMultipliers?.disk}x</span>
                      </div>
                    </div>
                  </div>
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
                onClick={() => confirmDialog?.type === 'resource'
                  ? buyResource(confirmDialog.resourceType, confirmDialog.amount)
                  : confirmDialog?.type === 'subscription'
                    ? purchaseSubscription(confirmDialog.bundleType)
                    : purchaseBoost()
                }
                className="px-4 py-2 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95 flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                Confirm {confirmDialog?.type === 'resource' ? 'Purchase' : confirmDialog?.type === 'subscription' ? 'Subscription' : 'Boost'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ToS Acceptance Modal */}
      <TosModal
        open={tosOpen}
        onAccept={handleTosAccept}
        onCancel={handleTosCancel}
      />

      <AdSlot slot="dashboard_store_bottom" className="mt-6" />
    </div>
  );
}
