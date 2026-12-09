import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString, parseServer, type ServerSummary } from '../data';

/*
 * Server detail, Minecraft status, renewal, and activity log endpoints.
 */

/* ───────────── Detail ───────────── */

export interface ServerDetail extends ServerSummary {
  isOwner: boolean;
  status: string;
  dockerImage: string;
  lastError: string | null;
  sftp: { host: string; port: number } | null;
  featureLimits: { databases: number; allocations: number | null; backups: number };
}

export async function fetchServerDetail(id: string): Promise<ServerDetail> {
  const result = await apiClient.GET('/api/v5/server/{id}', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load server details'));
  const attr = asRecord(raw.attributes ?? raw);
  const meta = asRecord(raw.meta);
  const sftp = asRecord(attr.sftp_details);
  const limits = asRecord(attr.feature_limits);
  return {
    ...parseServer(raw),
    isOwner: attr.is_owner === true || meta.is_server_owner === true,
    suspended: attr.suspended === true || attr.is_suspended === true,
    status: asString(attr.status),
    dockerImage: asString(attr.docker_image),
    lastError: asString(attr.last_error) || null,
    sftp: asString(sftp.host) || asString(sftp.ip) ? { host: asString(sftp.host) || asString(sftp.ip), port: asNumber(sftp.port) } : null,
    featureLimits: {
      databases: asNumber(limits.databases ?? limits.database_limit),
      allocations: limits.allocations === null ? null : asNumber(limits.allocations ?? limits.allocation_limit),
      backups: asNumber(limits.backups ?? limits.backup_limit),
    },
  };
}

/* ───────────── Minecraft & renewal ───────────── */

export interface MinecraftStatus {
  online: boolean;
  players: number;
  max: number;
  names: string[];
  version: string;
}

export async function fetchMinecraftStatus(id: string): Promise<MinecraftStatus> {
  const result = await apiClient.GET('/api/v5/server/{id}/minecraft-status', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load Minecraft status'));
  const data = asRecord(raw.data ?? raw);
  const players = asRecord(data.players);
  return {
    online: data.online === true,
    players: asNumber(players.online),
    max: asNumber(players.max),
    names: asRecordList(players.list).map((p) => asString(asRecord(p).name)).filter(Boolean),
    version: asString(asRecord(data.version).name) || asString(data.version),
  };
}

export interface Renewal {
  enabled: boolean;
  expired: boolean;
  canRenew: boolean;
  requiresRenewal: boolean;
  expiresAt: string | null;
  periodDays: number;
  autoDeleteAt: string | null;
}

export async function fetchRenewal(id: string): Promise<Renewal> {
  const result = await apiClient.GET('/api/server/{id}/renewal/status', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load renewal status'));
  const data = asRecord(raw.data ?? raw);
  const config = asRecord(data.config);
  return {
    enabled: config.enabled !== false,
    expired: data.is_expired === true,
    canRenew: data.can_renew === true,
    requiresRenewal: data.requires_renewal === true,
    expiresAt: asString(data.expires_at) || null,
    periodDays: asNumber(config.renewal_period_days),
    autoDeleteAt: asString(data.auto_delete_at) || null,
  };
}

export const renewServer = async (id: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/renewal/renew', { params: { path: { id } } });
  return unwrapApiResponse(result, 'Failed to renew server');
};

/* ───────────── Activity ───────────── */

export interface ActivityEntry {
  id: string;
  action: string;
  detail: string;
  user: string;
  timestamp: string;
}

export interface ActivityPage {
  entries: ActivityEntry[];
  page: number;
  totalPages: number;
}

export async function fetchActivity(id: string, page: number): Promise<ActivityPage> {
  const result = await apiClient.GET('/api/server/{id}/logs', {
    params: { path: { id } },
    querySerializer: () => new URLSearchParams({ page: String(page), limit: '20' }).toString(),
  });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load activity'));
  const pagination = asRecord(raw.pagination);
  return {
    entries: asRecordList(raw.data).map((item) => {
      const e = asRecord(item);
      let details = asRecord(e.details);
      if (typeof e.details === 'string') {
        try {
          details = asRecord(JSON.parse(e.details));
        } catch {
          details = {};
        }
      }
      return {
        id: asString(e.id),
        action: asString(e.action),
        detail: asString(details.file) || asString(details.command) || asString(details.path) || asString(details.name),
        user: asString(e.username),
        timestamp: asString(e.timestamp),
      };
    }),
    page: asNumber(pagination.current_page) || page,
    totalPages: Math.max(asNumber(pagination.total_pages), 1),
  };
}
