import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Dashboard } from '../data';
import { dashboardKey } from '../queries';
import { fetchServerDetail, type ServerDetail } from './api';

export function useServerId(): string {
  return useParams().id ?? '';
}

export const serverKey = (id: string, ...rest: string[]) => ['pwa', 'server', id, ...rest] as const;

/** Server detail, shown immediately from the dashboard list while the full detail loads. */
export function useServerDetail(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: serverKey(id, 'detail'),
    queryFn: () => fetchServerDetail(id),
    placeholderData: (): ServerDetail | undefined => {
      const summary = queryClient.getQueryData<Dashboard>(dashboardKey)?.servers.find((s) => s.id === id);
      if (!summary) return undefined;
      return {
        ...summary,
        isOwner: !summary.shared,
        status: '',
        dockerImage: '',
        lastError: null,
        sftp: null,
        featureLimits: { databases: 0, allocations: 0, backups: 0 },
      };
    },
  });
}

const MINECRAFT_HINTS = ['minecraft', 'paper', 'purpur', 'spigot', 'bukkit', 'fabric', 'forge', 'vanilla', 'folia', 'quilt', 'neoforge', 'sponge', 'mohist'];

export function isMinecraft(server: ServerDetail | undefined): boolean {
  if (!server) return false;
  const hay = `${server.software ?? ''} ${server.dockerImage}`.toLowerCase();
  return MINECRAFT_HINTS.some((hint) => hay.includes(hint));
}

/** Tiny line chart of recent values (no axes), like the desktop stat cards. */
export function Sparkline({ values, max }: { values: number[]; max?: number }) {
  if (values.length < 2) return <svg className="app-spark" aria-hidden />;
  const top = Math.max(max ?? 0, ...values, 1);
  const w = 100;
  const h = 28;
  const step = w / (values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / top) * (h - 2) - 1).toFixed(1)}`);
  return (
    <svg className="app-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <polyline points={`0,${h} ${points.join(' ')} ${w},${h}`} className="app-spark-fill" />
      <polyline points={points.join(' ')} className="app-spark-line" />
    </svg>
  );
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '—';
  return new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatRemaining(iso: string | null): string {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  if (!Number.isFinite(ms)) return '';
  if (ms <= 0) return 'now';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `${Math.floor(hours / 24)} days`;
  if (hours >= 1) return `${hours}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;
  return `${Math.max(1, Math.floor(ms / 60_000))} min`;
}
