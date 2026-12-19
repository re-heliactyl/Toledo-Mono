import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiClient, unwrapApiResponse } from '@/lib/api/client';
import { Archive, ChartPie, CircuitBoard, Cpu, MapPin, Server, Users, Zap, type LucideIcon } from 'lucide-react';
import { FAQSection } from '../components/FAQSection';
import OvernodeAppCard from '../components/OvernodeAppCard';
import { useSettings } from '@/hooks/useSettings';
import { AdSlot } from '@/components/ads/AdSlot';

interface ResourceCardProps {
  icon: LucideIcon;
  title: string;
  used: number;
  total: number;
  unit: string;
  isBoosted?: boolean;
}

interface BoostEntry {
  boostType?: string;
}

interface ResourceValues {
  ram?: number;
  cpu?: number;
  disk?: number;
  servers?: number;
}

interface ResourcesResponse {
  current?: ResourceValues;
  limits?: ResourceValues;
}

type ActiveBoostsMap = Record<string, Record<string, BoostEntry>>;

const ResourceCard = React.memo(function ResourceCard({ icon: _Icon, title, used, total, unit, isBoosted }: ResourceCardProps) {
  const { percentage, colorClass, formattedUsed, formattedTotal } = useMemo(() => {
    const pct = total ? (used / total) * 100 : 0;
    const color = pct > 100 && !isBoosted ? 'bg-red-500' :
                  pct > 90 && !isBoosted ? 'bg-red-500' :
                  pct > 70 ? 'bg-amber-500' : 'bg-neutral-300';

    // Format values to avoid long decimals (e.g. 22.99609375GB)
    // Using Math.floor to keep digits without rounding up as requested
    const formatValue = (val: number): number => {
      if (typeof val !== 'number') return val;
      return Math.floor(val * 100) / 100;
    };

    return {
      percentage: pct,
      colorClass: color,
      formattedUsed: formatValue(used),
      formattedTotal: formatValue(total)
    };
  }, [used, total, isBoosted]);

  return (
    <div className={`border ${isBoosted ? 'border-amber-500/30 bg-amber-500/5' : 'border-th-line/50 bg-transparent'} shadow-xs rounded-lg p-4 relative overflow-hidden`}>
      <div className="flex items-center justify-between pb-2 mt-1 relative z-0">
        <div className="flex items-center gap-2">
          <h3 className={`text-sm font-medium flex items-center gap-2 ${isBoosted ? 'text-amber-500' : ''}`}>
            {title}
            {isBoosted && <Zap className="w-3.5 h-3.5 animate-pulse" />}
          </h3>
        </div>
        <span className="text-xs text-th-muted">
          {formattedUsed}{unit} / {formattedTotal}{unit}
        </span>
      </div>
      <div>
        <div className="h-1 bg-th-raised rounded-full overflow-hidden">
          <div
            className={`h-full ${isBoosted ? 'bg-gradient-to-r from-amber-600 to-amber-400' : colorClass} rounded-full`}
            style={{ width: `${Math.min(percentage, 100)}%` }}
          ></div>
        </div>
        <div className="flex justify-between items-center mt-2">
          <p className="text-xs text-th-muted">
            {percentage.toFixed(1)}% utilized
          </p>
          {isBoosted && (
            <span className="text-[0.60rem] text-amber-500/80 font-medium uppercase tracking-wider mr-1">
              ACTIVE BOOST
            </span>
          )}
        </div>
      </div>
    </div>
  );
});

function LoadingSkeleton() {
  return (
    <div className="space-y-8 p-6 max-w-screen-2xl mx-auto">
      <div>
        <div className="h-8 w-32 bg-th-raised rounded-md animate-pulse"></div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={`dashboard-skeleton-${i + 1}`} className="border border-th-line/50 bg-transparent shadow-xs rounded-lg p-4 relative overflow-hidden">
            <div className="flex items-center justify-between pb-2 mt-1 relative z-0">
              <div className="h-5 w-20 bg-th-raised rounded animate-pulse"></div>
              <div className="h-4 w-24 bg-th-raised rounded animate-pulse"></div>
            </div>
            <div>
              <div className="h-1 w-full bg-th-raised rounded-full overflow-hidden">
                <div className="h-full bg-th-raised rounded-full animate-pulse"></div>
              </div>
              <div className="flex justify-between items-center mt-2">
                <div className="h-4 w-20 bg-th-raised rounded animate-pulse"></div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop App Card skeleton placeholder */}
      <div className="border border-th-line/50 rounded-lg p-5 bg-th-surface/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-th-raised animate-pulse" />
            <div>
              <div className="h-5 w-36 bg-th-raised rounded animate-pulse" />
              <div className="h-3 w-72 bg-th-raised rounded animate-pulse mt-2" />
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-48 bg-th-raised rounded-lg animate-pulse" />
            <div className="h-9 w-32 bg-th-raised rounded-lg animate-pulse" />
          </div>
        </div>
      </div>

      {/* FAQ skeleton placeholder */}
      <div className="space-y-6 mt-12">
        <div className="h-7 w-20 bg-th-raised rounded animate-pulse"></div>
        <div className="relative overflow-hidden" style={{ height: 320 }}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <div key={`faq-skeleton-${i + 1}`} className="border border-th-line/50 rounded-lg p-5 bg-transparent">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-6 h-6 rounded-lg bg-th-raised animate-pulse"></div>
                  <div className="h-5 w-32 bg-th-raised rounded animate-pulse"></div>
                </div>
                <div className="space-y-2">
                  <div className="h-4 w-full bg-th-raised rounded animate-pulse"></div>
                  <div className="h-4 w-5/6 bg-th-raised rounded animate-pulse"></div>
                  <div className="h-4 w-4/6 bg-th-raised rounded animate-pulse"></div>
                </div>
              </div>
            ))}
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-th-deep-5 to-transparent pointer-events-none" />
        </div>
        <div className="flex justify-center">
          <div className="h-10 w-32 bg-th-raised rounded-full animate-pulse"></div>
        </div>
      </div>

      {/* Platform Statistics skeleton */}
      <div className="mt-8">
        <div className="h-7 w-40 bg-th-raised rounded animate-pulse mb-4"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={`stat-skeleton-${i + 1}`} className="border border-th-line/50 bg-transparent rounded-lg p-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-th-raised rounded-lg animate-pulse"></div>
                <div>
                  <div className="h-3.5 w-16 bg-th-raised rounded animate-pulse mb-1"></div>
                  <div className="h-[26px] w-14 bg-th-raised rounded animate-pulse"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { settings } = useSettings();

  const { data: resources, isLoading: loadingResources } = useQuery<ResourcesResponse>({
    queryKey: ['resources'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/v5/resources')) as unknown as ResourcesResponse;
    },
    staleTime: 30000,
  });

  const { data: activeBoosts } = useQuery<ActiveBoostsMap | null>({
    queryKey: ['active-boosts'],
    queryFn: async () => {
      try {
        return unwrapApiResponse(await apiClient.GET('/api/boosts/active')) as unknown as ActiveBoostsMap | null;
      } catch (error) {
        if (
          error instanceof ApiClientError &&
          error.status === 403 &&
          typeof error.data === 'object' &&
          error.data !== null &&
          'error' in error.data &&
          error.data.error === 'Server boosts are currently disabled'
        ) {
          return null;
        }
        throw error;
      }
    },
    // Don't block loading
    enabled: settings?.features?.boosts !== false,
    retry: false,
    staleTime: 30000,
  });

  const { data: platformStats } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: async () => {
      return unwrapApiResponse(await apiClient.GET('/api/stats'));
    },
    retry: false,
    staleTime: 30000,
  });

  // Calculate boosted resources
  const boostedResources = {
    ram: false,
    cpu: false,
    disk: false
  };

  if (activeBoosts) {
    Object.values(activeBoosts).forEach(serverBoosts => {
      Object.values(serverBoosts).forEach(boost => {
        if (boost.boostType === 'memory' || boost.boostType === 'performance' || boost.boostType === 'extreme') {
          boostedResources.ram = true;
        }
        if (boost.boostType === 'cpu' || boost.boostType === 'performance' || boost.boostType === 'extreme') {
          boostedResources.cpu = true;
        }
        if (boost.boostType === 'storage' || boost.boostType === 'performance' || boost.boostType === 'extreme') {
          boostedResources.disk = true;
        }
      });
    });
  }

  if (loadingResources) {
    return <LoadingSkeleton />;
  }

  return (
    <div className="space-y-8 p-6 max-w-screen-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <ResourceCard
          icon={ChartPie}
          title="Memory"
          used={(resources?.current?.ram ?? 0) / 1024}
          total={(resources?.limits?.ram ?? 0) / 1024}
          unit="GB"
          isBoosted={boostedResources.ram}
        />
        <ResourceCard
          icon={Cpu}
          title="CPU"
          used={resources?.current?.cpu || 0}
          total={resources?.limits?.cpu || 0}
          unit="%"
          isBoosted={boostedResources.cpu}
        />
        <ResourceCard
          icon={Archive}
          title="Storage"
          used={(resources?.current?.disk ?? 0) / 1024}
          total={(resources?.limits?.disk ?? 0) / 1024}
          unit="GB"
          isBoosted={boostedResources.disk}
        />
        <ResourceCard
          icon={Server}
          title="Servers"
          used={resources?.current?.servers || 0}
          total={resources?.limits?.servers || 0}
          unit=""
        />
      </div>

      {/* Desktop App Integration */}
      <OvernodeAppCard />

      {/* FAQ Section */}
      <FAQSection />

      {/* Platform Statistics */}
      <div className="mt-8">
        <h2 className="text-lg font-medium mb-4">Platform Statistics</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="border border-th-line/50 bg-transparent rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-th-raised rounded-lg">
                <Users className="w-5 h-5 text-th-muted" />
              </div>
              <div>
                <p className="text-xs text-th-muted">Total Users</p>
                <p className="text-xl font-semibold text-white">
                  {platformStats?.totalUsers?.toLocaleString() || '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="border border-th-line/50 bg-transparent rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-th-raised rounded-lg">
                <Server className="w-5 h-5 text-th-muted" />
              </div>
              <div>
                <p className="text-xs text-th-muted">Active Servers</p>
                <p className="text-xl font-semibold text-white">
                  {platformStats?.totalServers?.toLocaleString() || '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="border border-th-line/50 bg-transparent rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-th-raised rounded-lg">
                <CircuitBoard className="w-5 h-5 text-th-muted" />
              </div>
              <div>
                <p className="text-xs text-th-muted">Nodes</p>
                <p className="text-xl font-semibold text-white">
                  {platformStats?.totalNodes?.toLocaleString() || '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="border border-th-line/50 bg-transparent rounded-lg p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-th-raised rounded-lg">
                <MapPin className="w-5 h-5 text-th-muted" />
              </div>
              <div>
                <p className="text-xs text-th-muted">Locations</p>
                <p className="text-xl font-semibold text-white">
                  {platformStats?.totalLocations?.toLocaleString() || '-'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <AdSlot slot="dashboard_store_bottom" />
    </div>
  );
}
