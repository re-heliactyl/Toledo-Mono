import { useNavigate } from 'react-router-dom';
import { Bell, ChevronRight } from 'lucide-react';
import { formatGb } from '../data';
import { useDashboard, useNotifications } from '../queries';
import { Screen } from '../nav/Screen';
import { BarButton, EmptyPanel, QuotaCell, Section, SkeletonPanel } from '../ui';
import { ServerRow } from './ServerRow';
import { useServerAdBlockGate } from '@/hooks/useServerAdBlockGate';
import { PwaAdBlockNotice, PwaAdSlot } from '../ads/PwaAds';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5 || hour >= 18) return 'Good evening';
  if (hour < 12) return 'Good morning';
  return 'Good afternoon';
}

const HOME_SERVER_COUNT = 5;

export function Home() {
  const navigate = useNavigate();
  const { data, isError } = useDashboard();
  const { data: inbox } = useNotifications();
  const gate = useServerAdBlockGate('pwa');

  const q = data?.quotas;
  const coins = data ? data.coins.toLocaleString('en-US') : null;
  const owned = data?.servers.filter((s) => !s.shared) ?? [];

  return (
    <Screen
      title="Home"
      subtitle={data ? `${greeting()}, ${data.username} · ${coins} coins` : undefined}
      actions={
        <BarButton label="Notifications" onClick={() => navigate('/notifications')} badge={inbox?.unread}>
          <Bell size={20} />
        </BarButton>
      }
    >
      {isError && !data ? (
        <EmptyPanel title="Couldn't load your dashboard" text="Pull down to try again." />
      ) : (
        <>
          <Section title="Usage" aside={data?.plan ? `${data.plan} plan` : undefined}>
            {q ? (
              <div className="app-panel app-quotas">
                <QuotaCell label="Memory" used={q.ram.used} total={q.ram.total} format={formatGb} />
                <QuotaCell label="CPU" used={q.cpu.used} total={q.cpu.total} format={(n) => `${n}%`} />
                <QuotaCell label="Storage" used={q.disk.used} total={q.disk.total} format={formatGb} />
                <QuotaCell label="Servers" used={q.servers.used} total={q.servers.total} format={String} />
              </div>
            ) : (
              <SkeletonPanel rows={2} />
            )}
          </Section>

          <Section title="Servers" delayed>
            {gate.isBlocked ? (
              <PwaAdBlockNotice
                title="Server management blocked"
                description="An ad blocker was detected on this page. Non-intrusive ads help keep free servers online — disable your ad blocker here to view and manage your servers."
                showUpgradeCta={gate.adsConfig?.antiAdblock?.showUpgradeCta !== false}
                exemptions={gate.adsConfig?.exemptions}
                isChecking={gate.isChecking}
                onRecheck={gate.recheck}
              />
            ) : gate.isPendingCheck || !data ? (
              <SkeletonPanel />
            ) : owned.length === 0 ? (
              <EmptyPanel
                title="No servers yet"
                text="Create your first server in a few taps."
                action={
                  <button className="app-button app-button--primary" onClick={() => navigate('/servers/new')}>
                    New server
                  </button>
                }
              />
            ) : (
              <div className="app-panel">
                {owned.slice(0, HOME_SERVER_COUNT).map((server) => (
                  <ServerRow key={server.id} server={server} />
                ))}
                {data.servers.length > HOME_SERVER_COUNT && (
                  <button className="app-row app-row--compact" onClick={() => navigate('/servers', { replace: true })}>
                    <span className="app-row-main app-row-name">View all {data.servers.length} servers</span>
                    <ChevronRight size={16} className="app-row-chevron" />
                  </button>
                )}
              </div>
            )}
          </Section>
          <PwaAdSlot slot="dashboard_store_bottom" section />
        </>
      )}
    </Screen>
  );
}
