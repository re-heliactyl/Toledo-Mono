import { memo, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import type { ServerSummary } from '../data';
import { useDashboard } from '../queries';
import { useDebouncedValue } from '../hooks';
import { Screen } from '../nav/Screen';
import { BarButton, EmptyPanel, Section, SkeletonPanel } from '../ui';
import { ServerRow } from './ServerRow';
import { useSettings } from '@/hooks/useSettings';
import { isAdsConfigBlocked as checkAdsConfigBlocked, useAds } from '@/hooks/useAds';
import { useAdBlockDetector } from '@/hooks/useAdBlockDetector';
import { PwaAdBlockNotice, PwaAdSlot } from '../ads/PwaAds';

const ServerGroup = memo(function ServerGroup({
  title,
  delayed,
  servers,
}: {
  title: string;
  delayed?: boolean;
  servers: ServerSummary[];
}) {
  if (servers.length === 0) return null;
  return (
    <Section title={title} delayed={delayed}>
      <div className="app-panel">
        {servers.map((server) => (
          <ServerRow key={server.id} server={server} />
        ))}
      </div>
    </Section>
  );
});

export function Servers() {
  const navigate = useNavigate();
  const { data, isError } = useDashboard();
  const { settings } = useSettings();
  const {
    adsConfig,
    isError: adsConfigError,
    isNetworkError: adsConfigNetworkError,
    refetchAdsConfig,
  } = useAds();
  const { adBlockDetected, isChecking: isCheckingAdBlock, recheck: recheckAdBlock } =
    useAdBlockDetector(adsConfig?.enabledOnPwa ? adsConfig : undefined);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 200);

  const adsOnPwaHint = settings
    ? Boolean(settings.features?.adsEnabled && settings.features?.adsOnPwa)
    : undefined;
  const isAdsConfigBlocked = checkAdsConfigBlocked(adsConfigError, !adsConfig, {
    isNetworkError: adsConfigNetworkError,
    adsEnabledHint: adsOnPwaHint,
  });

  const shouldGateServers = Boolean(
    (adsConfig?.enabled &&
      adsConfig.enabledOnPwa &&
      !adsConfig.adFree &&
      adsConfig.antiAdblock?.enabled &&
      adsConfig.antiAdblock?.blockServersIfAdblock &&
      adBlockDetected) ||
      isAdsConfigBlocked,
  );

  const { owned, shared } = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const match = (name: string, id: string) => !q || name.toLowerCase().includes(q) || id.toLowerCase().includes(q);
    const all = data?.servers ?? [];
    return {
      owned: all.filter((s) => !s.shared && match(s.name, s.id)),
      shared: all.filter((s) => s.shared && match(s.name, s.id)),
    };
  }, [data, debouncedQuery]);

  const total = data?.servers.length ?? 0;

  return (
    <Screen
      title="Servers"
      subtitle={data ? `${total} server${total === 1 ? '' : 's'}` : undefined}
      actions={
        <BarButton label="New server" onClick={() => !shouldGateServers && navigate('/servers/new')}>
          <Plus size={21} />
        </BarButton>
      }
    >
      {shouldGateServers ? (
        <Section>
          <PwaAdBlockNotice
            title="Server management blocked"
            description="An ad blocker was detected on this page. Non-intrusive ads help keep free servers online — disable your ad blocker here to view and manage your servers."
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
      ) : (
        <>
      {total > 3 && (
        <label className="app-search app-appear">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by name or identifier"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoCorrect="off"
            autoCapitalize="off"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
              <X size={14} />
            </button>
          )}
        </label>
      )}

      {isError && !data ? (
        <EmptyPanel title="Couldn't load your servers" text="Pull down to try again." />
      ) : !data ? (
        <Section>
          <SkeletonPanel />
        </Section>
      ) : total === 0 ? (
        <Section>
          <EmptyPanel
            title="No servers yet"
            text="Create your first server in a few taps."
            action={
              <button className="app-button app-button--primary" onClick={() => navigate('/servers/new')}>
                <Plus size={16} /> New server
              </button>
            }
          />
        </Section>
      ) : owned.length === 0 && shared.length === 0 ? (
        <Section>
          <EmptyPanel title="No match" text={`Nothing matches "${debouncedQuery.trim()}".`} />
        </Section>
      ) : (
        <>
          <ServerGroup title="Your servers" servers={owned} />
          <ServerGroup title="Shared with you" delayed servers={shared} />
        </>
      )}
      <PwaAdSlot slot="dashboard_store_bottom" section />
        </>
      )}
    </Screen>
  );
}
