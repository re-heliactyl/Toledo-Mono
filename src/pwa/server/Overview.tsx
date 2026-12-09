import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Archive,
  ChevronRight,
  Copy,
  Database,
  Ellipsis,
  FolderOpen,
  Network,
  Play,
  RotateCw,
  Settings2,
  Square,
  SquareTerminal,
  Users,
  Zap,
} from 'lucide-react';
import { formatBytes, formatGb, ratio, sendPowerSignal, type PowerSignal } from '../data';
import { useServerSocket } from '../socket';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ActionSheet, ConfirmSheet } from '../nav/Sheet';
import { useIsTopScreen } from '../nav/Stack';
import { BarButton, copyText, describeState, EmptyPanel, Section, SkeletonPanel, Status, UsageBar } from '../ui';
import { useDashboard } from '../queries';
import { fetchMinecraftStatus, fetchRenewal, renewServer, writeFile } from './api';
import { formatRemaining, isMinecraft, serverKey, Sparkline, useServerDetail, useServerId } from './shared';

const SECTIONS = [
  { path: 'console', label: 'Console', icon: SquareTerminal },
  { path: 'files', label: 'Files', icon: FolderOpen },
  { path: 'network', label: 'Network', icon: Network },
  { path: 'backups', label: 'Backups', icon: Archive },
  { path: 'databases', label: 'Databases', icon: Database },
  { path: 'users', label: 'Users', icon: Users },
  { path: 'settings', label: 'Settings', icon: Settings2 },
  { path: 'activity', label: 'Activity', icon: Activity },
];

function StatCell({ label, value, limit, fill, history, historyMax }: {
  label: string;
  value: string;
  limit?: string;
  fill?: number;
  history?: number[];
  historyMax?: number;
}) {
  return (
    <div className="app-quota">
      <div className="app-quota-label">{label}</div>
      <div className="app-quota-value">
        <strong>{value}</strong>
        {limit && <span>/ {limit}</span>}
      </div>
      {history ? <Sparkline values={history} max={historyMax} /> : fill !== undefined ? <UsageBar value={fill} /> : null}
    </div>
  );
}

function RenewalCard({ id }: { id: string }) {
  const { data } = useQuery({ queryKey: serverKey(id, 'renewal'), queryFn: () => fetchRenewal(id), retry: false });
  const renew = useAction(() => renewServer(id), {
    success: 'Server renewed',
    error: 'Failed to renew the server',
    invalidate: [serverKey(id, 'renewal')],
  });
  if (!data || !data.enabled) return null;

  const label = data.expired ? 'Expired' : data.requiresRenewal ? 'Renew now' : 'Active';
  const tone = data.expired ? 'danger' : data.requiresRenewal ? 'warning' : 'success';
  const remaining = formatRemaining(data.expiresAt);

  return (
    <Section title="Renewal">
      <div className="app-panel">
        <div className="app-row">
          <div className="app-row-main">
            <div className="app-row-name">
              {data.expired ? 'This server has expired' : remaining ? `Expires in ${remaining}` : 'Renewal'}
            </div>
            <div className="app-row-meta">
              {data.periodDays ? `Each renewal adds ${data.periodDays} days` : 'Keep it active by renewing'}
              {data.autoDeleteAt ? ` · Deleted in ${formatRemaining(data.autoDeleteAt)} if not renewed` : ''}
            </div>
          </div>
          <Status info={{ label, tone }} />
        </div>
        {data.canRenew && (
          <div className="app-row">
            <button className="app-button app-button--primary app-button--block" disabled={renew.isPending} onClick={() => renew.mutate()}>
              {renew.isPending ? 'Renewing…' : 'Renew server'}
            </button>
          </div>
        )}
      </div>
    </Section>
  );
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === 'visible');
    const hide = () => setVisible(false);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  return visible;
}

function PlayersCard({ id }: { id: string }) {
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const { data } = useQuery({
    queryKey: serverKey(id, 'minecraft'),
    queryFn: () => fetchMinecraftStatus(id),
    refetchInterval: isTop && visible ? 30_000 : false,
    retry: false,
  });
  if (!data || !data.online) return null;
  return (
    <Section title="Players" aside={data.version || undefined}>
      <div className="app-panel">
        <div className="app-row">
          <div className="app-row-main">
            <div className="app-row-name">
              {data.players} / {data.max} online
            </div>
            {data.names.length > 0 && <div className="app-row-meta app-row-name--wrap">{data.names.slice(0, 12).join(', ')}</div>}
          </div>
        </div>
      </div>
    </Section>
  );
}

export function ServerOverview() {
  const id = useServerId();
  const { data: server, isError } = useServerDetail(id);
  const { data: dashboard } = useDashboard();
  const live = useServerSocket(id);
  const [confirm, setConfirm] = useState<PowerSignal | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const status = describeState(live.state ?? (live.error ? 'unreachable' : null), {
    suspended: server?.suspended,
    installing: live.installing || server?.installing,
  });
  const offline = live.state === null || ['offline', 'stopped'].includes(live.state.toLowerCase());
  const running = status.tone === 'success';
  const blocked = !server || server.suspended || live.installing;

  const power = useAction((signal: PowerSignal) => sendPowerSignal(id, signal), {
    error: 'Failed to change the power state',
    invalidate: [['pwa', 'server-state', id]],
  });
  const acceptEula = useAction(
    async () => {
      await writeFile(id, '/eula.txt', 'eula=true\n');
      await sendPowerSignal(id, 'restart');
    },
    { success: 'EULA accepted, restarting', error: 'Failed to accept the EULA', onSuccess: () => live.dismissEula() }
  );

  if (isError && !server) {
    return (
      <Screen title="Server" back="/servers">
        <EmptyPanel title="Server unavailable" text="It may have been deleted, or you no longer have access to it." />
      </Screen>
    );
  }

  const stats = live.stats;
  const limits = server?.limits;
  const sftpUser = server && dashboard ? `${dashboard.email || dashboard.username}.${server.id}` : '';

  return (
    <Screen
      title={server?.name ?? 'Server'}
      back="/servers"
      subtitle={
        <span className="app-server-subtitle">
          <Status info={status} />
          {server?.node && <span>{server.node}</span>}
          {stats?.uptime && running && <span>Up {stats.uptime}</span>}
        </span>
      }
      actions={
        <BarButton label="More power actions" onClick={() => setMoreOpen(true)}>
          <Ellipsis size={20} />
        </BarButton>
      }
    >
      {server?.suspended && (
        <div className="app-banner app-banner--danger app-appear">
          <AlertTriangle size={16} />
          This server is suspended. Power actions and the console are disabled.
        </div>
      )}

      <div className="app-power app-appear">
        <button className="app-button app-button--primary" disabled={blocked || !offline || power.isPending} onClick={() => power.mutate('start')}>
          <Play size={16} /> Start
        </button>
        <button className="app-button app-button--outline" disabled={blocked || offline || power.isPending} onClick={() => setConfirm('restart')}>
          <RotateCw size={16} /> Restart
        </button>
        <button className="app-button app-button--danger" disabled={blocked || offline || power.isPending} onClick={() => setConfirm('stop')}>
          <Square size={16} /> Stop
        </button>
      </div>

      {server?.lastError && (
        <div className="app-banner app-banner--warning app-appear">
          <AlertTriangle size={16} />
          {server.lastError}
        </div>
      )}

      <Section title="Resources">
        {server ? (
          <div className="app-panel app-quotas">
            <StatCell
              label="CPU"
              value={stats ? `${stats.cpu.toFixed(0)}%` : '—'}
              limit={limits?.cpu ? `${limits.cpu}%` : '∞'}
              history={live.history.cpu}
              historyMax={limits?.cpu || 100}
            />
            <StatCell
              label="Memory"
              value={stats ? formatBytes(stats.memoryBytes) : '—'}
              limit={limits?.memory ? formatGb(limits.memory) : '∞'}
              history={live.history.memory}
              historyMax={limits?.memory ? limits.memory * 1024 * 1024 : undefined}
            />
            <StatCell
              label="Storage"
              value={stats ? formatBytes(stats.diskBytes) : '—'}
              limit={limits?.disk ? formatGb(limits.disk) : '∞'}
              fill={stats && limits?.disk ? ratio(stats.diskBytes, limits.disk * 1024 * 1024) : 0}
            />
            <StatCell
              label="Network"
              value={stats ? `↓ ${formatBytes(stats.rxRate)}/s` : '—'}
              limit={stats ? `↑ ${formatBytes(stats.txRate)}/s` : undefined}
            />
          </div>
        ) : (
          <SkeletonPanel rows={2} />
        )}
      </Section>

      {isMinecraft(server) && running && <PlayersCard id={id} />}

      {(server?.address || server?.sftp) && (
        <Section title="Connect">
          <div className="app-panel">
            {server.address && (
              <button className="app-row" onClick={() => copyText(server.address ?? '', 'Address copied')}>
                <div className="app-row-main">
                  <div className="app-row-meta app-row-meta--label">Address</div>
                  <div className="app-row-name app-mono">{server.address}</div>
                </div>
                <Copy size={16} className="app-row-chevron" />
              </button>
            )}
            {server.sftp && (
              <button className="app-row" onClick={() => copyText(sftpUser, 'SFTP username copied')}>
                <div className="app-row-main">
                  <div className="app-row-meta app-row-meta--label">SFTP · {server.sftp.host}:{server.sftp.port}</div>
                  <div className="app-row-name app-mono">{sftpUser}</div>
                </div>
                <Copy size={16} className="app-row-chevron" />
              </button>
            )}
          </div>
        </Section>
      )}

      <RenewalCard id={id} />

      <Section title="Manage" delayed>
        <div className="app-panel">
          {SECTIONS.map(({ path, label, icon: Icon }) => (
            <Link key={path} to={`/server/${encodeURIComponent(id)}/${path}`} className="app-row app-row--link app-row--compact">
              <span className="app-row-icon">
                <Icon size={16} />
              </span>
              <span className="app-row-main app-row-name">{label}</span>
              <ChevronRight size={16} className="app-row-chevron" />
            </Link>
          ))}
        </div>
      </Section>

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'restart' ? `Restart ${server?.name ?? 'server'}?` : confirm === 'kill' ? `Force stop ${server?.name ?? 'server'}?` : `Stop ${server?.name ?? 'server'}?`}
        message={
          confirm === 'kill'
            ? 'The process is killed immediately. Unsaved world data can be lost.'
            : confirm === 'restart'
              ? 'Players will be disconnected while it restarts.'
              : 'Players will be disconnected until you start it again.'
        }
        confirmLabel={confirm === 'restart' ? 'Restart' : confirm === 'kill' ? 'Force stop' : 'Stop server'}
        destructive={confirm !== 'restart'}
        onConfirm={() => (confirm ? power.mutateAsync(confirm) : undefined)}
      />

      <ConfirmSheet
        open={live.eulaPrompt && !server?.suspended}
        onClose={() => live.dismissEula()}
        title="Accept the Minecraft EULA?"
        message="The server needs the Minecraft End User License Agreement to be accepted before it can start. Accepting writes eula=true and restarts the server."
        confirmLabel="Accept and restart"
        onConfirm={() => acceptEula.mutateAsync()}
      />

      <ActionSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Power"
        actions={[
          { label: 'Start', icon: <Play size={16} />, onSelect: () => power.mutate('start') },
          { label: 'Restart', icon: <RotateCw size={16} />, onSelect: () => setConfirm('restart') },
          { label: 'Stop', icon: <Square size={16} />, onSelect: () => setConfirm('stop') },
          { label: 'Force stop (kill)', icon: <Zap size={16} />, destructive: true, onSelect: () => setConfirm('kill') },
        ]}
      />
    </Screen>
  );
}
