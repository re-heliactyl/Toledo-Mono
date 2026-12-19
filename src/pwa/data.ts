import { apiClient, unwrapApiResponse } from '@/lib/api';
import { disablePush, setAppBadge } from './push';
import {
  assertSessionCurrent,
  bindSessionUser,
  clearDashboardCache,
  clearPrivateSession,
  dashboardCacheKey,
  getSessionSignal,
  getSessionUserId,
  isSigningOut,
  logoutSession,
  parseSessionAdStatus,
  setSessionAdStatus,
} from '@/lib/sessionCache';

/* ───────────── Narrowing helpers ───────────── */

export type UnknownRecord = Record<string, unknown>;

export function asRecord(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback;
}

export function asNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function asRecordList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/* ───────────── Types ───────────── */

export type SessionStatus = 'authenticated' | 'two_factor' | 'signed_out' | 'signing_out' | 'banned';

export interface ServerSummary {
  /** Identifier used by the server API routes. */
  id: string;
  name: string;
  address: string | null;
  node: string | null;
  software: string | null;
  suspended: boolean;
  installing: boolean;
  shared: boolean;
  limits: { memory: number; disk: number; cpu: number };
}

export interface Quota {
  used: number;
  total: number;
}

export interface Dashboard {
  userId: string;
  username: string;
  email: string;
  coins: number;
  plan: string;
  quotas: { ram: Quota; disk: Quota; cpu: Quota; servers: Quota };
  servers: ServerSummary[];
}

export interface NotificationEntry {
  id: string;
  title: string;
  action: string;
  read: boolean;
  createdAt: string;
}

export interface Notifications {
  items: NotificationEntry[];
  unread: number;
}

export type PowerSignal = 'start' | 'stop' | 'restart' | 'kill';

/* ───────────── Parsers ───────────── */

export function parseServer(raw: unknown): ServerSummary {
  const attr = asRecord(asRecord(raw).attributes ?? raw);
  const rel = asRecord(attr.relationships);
  const allocations = asRecordList(asRecord(rel.allocations).data).map((a) => asRecord(asRecord(a).attributes));
  const primary = allocations.find((a) => a.is_primary === true) ?? allocations[0];
  const host = primary ? asString(primary.alias) || asString(primary.ip) : '';
  const limits = asRecord(attr.limits);

  return {
    id: asString(attr.identifier) || asString(attr.id),
    name: asString(attr.name, 'Server'),
    address: primary && host ? `${host}:${asNumber(primary.port)}` : null,
    node: asString(asRecord(asRecord(rel.node).attributes).name) || asString(attr.node) || null,
    software: asString(asRecord(asRecord(rel.cargo).attributes).name) || asString(asRecord(attr.cargo).name) || null,
    suspended: attr.suspended === true,
    installing: asString(attr.status).toLowerCase() === 'installing',
    shared: false,
    limits: { memory: asNumber(limits.memory), disk: asNumber(limits.disk), cpu: asNumber(limits.cpu) },
  };
}

function parseSharedServer(raw: unknown): ServerSummary {
  const item = asRecord(raw);
  return {
    id: asString(item.serverId) || asString(item.id),
    name: asString(item.serverName, 'Shared server'),
    address: null,
    node: null,
    software: null,
    suspended: false,
    installing: false,
    shared: true,
    limits: { memory: 0, disk: 0, cpu: 0 },
  };
}

function quota(limits: UnknownRecord, current: UnknownRecord, key: string): Quota {
  return { used: asNumber(current[key]), total: asNumber(limits[key]) };
}

/* ───────────── Requests ───────────── */

export async function fetchSessionStatus(): Promise<SessionStatus> {
  if (isSigningOut()) return 'signing_out';
  const result = await apiClient.GET('/api/v5/state');
  if (result.response.status === 403) {
    const body = asRecord(result.error);
    const status = body.code === 'USER_BANNED' ? 'banned' : 'signed_out';
    clearPrivateSession(status);
    return status;
  }
  if (!result.response.ok) {
    clearPrivateSession();
    return 'signed_out';
  }

  const data = asRecord(result.data);
  if (data.banned === true || data.twoFactorPending === true || data.authenticated === false) {
    const status = data.banned === true ? 'banned' : data.twoFactorPending === true ? 'two_factor' : 'signed_out';
    clearPrivateSession(status);
    return status;
  }
  if (!bindSessionUser(asRecord(data.user).id)) return 'signed_out';
  const nextAdStatus = parseSessionAdStatus(data);
  if (nextAdStatus) {
    setSessionAdStatus(nextAdStatus);
  }
  return 'authenticated';
}

export function readCachedDashboard(identity: string | null): Dashboard | undefined {
  if (!identity || identity !== getSessionUserId()) return undefined;
  try {
    const raw = localStorage.getItem(dashboardCacheKey);
    const cached = raw ? asRecord(JSON.parse(raw)) : null;
    if (cached?.userId === identity) return cached as unknown as Dashboard;
    clearDashboardCache();
    return undefined;
  } catch {
    return undefined;
  }
}

export async function fetchDashboard(): Promise<Dashboard> {
  const identity = getSessionUserId();
  const signal = getSessionSignal();
  if (!identity) throw new Error('Sign in to load the dashboard');
  const [initData, resources] = await Promise.all([
    apiClient.GET('/api/v5/init', { signal }).then((r) => unwrapApiResponse(r, 'Failed to load dashboard')),
    apiClient.GET('/api/v5/resources', { signal }).then((r) => unwrapApiResponse(r)),
  ]);
  assertSessionCurrent(signal);

  const init = asRecord(initData);
  const user = asRecord(init.user);
  if (asString(user.id) !== identity || identity !== getSessionUserId()) {
    clearPrivateSession();
    throw new Error('Session changed. Sign in again.');
  }
  const res = asRecord(resources);
  const limits = asRecord(res.limits);
  const current = asRecord(res.current);

  const owned = asRecordList(init.servers).map(parseServer);
  const ownedIds = new Set(owned.map((s) => s.id));
  const shared = asRecordList(init.subuserServers)
    .map(parseSharedServer)
    .filter((s) => s.id && !ownedIds.has(s.id));

  const dashboard: Dashboard = {
    userId: asString(user.id),
    username: asString(user.global_name) || asString(user.username),
    email: asString(user.email),
    coins: asNumber(init.coins),
    plan: asString(res.package),
    quotas: {
      ram: quota(limits, current, 'ram'),
      disk: quota(limits, current, 'disk'),
      cpu: quota(limits, current, 'cpu'),
      servers: quota(limits, current, 'servers'),
    },
    servers: [...owned, ...shared],
  };
  try {
    localStorage.setItem(dashboardCacheKey, JSON.stringify(dashboard));
  } catch {
    // Storage full or unavailable: the cache is only an optimisation.
  }
  return dashboard;
}

export async function fetchServer(id: string): Promise<ServerSummary> {
  const result = await apiClient.GET('/api/v5/server/{id}', { params: { path: { id } } });
  return parseServer(unwrapApiResponse(result, 'Failed to load server'));
}

export async function sendPowerSignal(id: string, signal: PowerSignal): Promise<void> {
  const result = await apiClient.POST('/api/server/{id}/power', {
    params: { path: { id } },
    body: { signal },
  });
  unwrapApiResponse(result, 'Failed to change the power state');
}

export async function sendCommand(id: string, command: string): Promise<void> {
  const result = await apiClient.POST('/api/server/{id}/command', {
    params: { path: { id } },
    body: { command },
  });
  unwrapApiResponse(result, 'Failed to send the command');
}

export interface SocketCredentials {
  socket: string;
  token: string;
}

export async function fetchSocketCredentials(id: string): Promise<SocketCredentials> {
  const result = await apiClient.GET('/api/server/{id}/websocket', { params: { path: { id } } });
  const payload = asRecord(asRecord(unwrapApiResponse(result, 'Failed to reach the server')).data);
  return { socket: asString(payload.socket), token: asString(payload.token) };
}

export async function fetchNotifications(): Promise<Notifications> {
  const result = await apiClient.GET('/api/v5/notifications', {
    params: { query: { page: 1, perPage: 30 } },
  });
  const body = asRecord(unwrapApiResponse(result, 'Failed to load notifications'));
  const items = asRecordList(body.data).map((raw): NotificationEntry => {
    const n = asRecord(raw);
    return {
      id: asString(n.id),
      title: asString(n.name) || asString(n.action),
      action: asString(n.action),
      read: n.read === true,
      createdAt: asString(n.createdAt),
    };
  });
  return { items, unread: asNumber(body.unreadCount) };
}

export async function markNotificationsRead(): Promise<void> {
  const result = await apiClient.POST('/api/v5/notifications/read-all');
  unwrapApiResponse(result, 'Failed to mark notifications as read');
}

export async function signOut(): Promise<void> {
  await logoutSession(async () => {
    await disablePush().catch(() => undefined);
    setAppBadge(0);
    await apiClient.POST('/api/user/logout').catch(() => undefined);
  });
}

/* ───────────── Formatting ───────────── */

/** Formats a MiB amount in GB, like the desktop app. */
export function formatGb(mib: number): string {
  const gb = mib / 1024;
  return Math.abs(gb - Math.round(gb)) < 0.05 ? `${gb.toFixed(0)} GB` : `${gb.toFixed(1)} GB`;
}

/** Formats a byte count with binary units. */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

export function ratio(used: number, total: number): number {
  return total > 0 ? Math.min(Math.max(used / total, 0), 1) : 0;
}

export function formatRelative(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
