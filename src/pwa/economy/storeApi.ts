import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString, parseServer, type ServerSummary } from '../data';

/* ───────────── Store ───────────── */

export type ResourceType = 'ram' | 'disk' | 'cpu' | 'servers';

export interface StoreResource {
  type: ResourceType;
  price: number;
  /** Units given per purchase step (MiB for ram/disk, % for cpu). */
  step: number;
  /** Max steps a user may own. */
  limit: number;
  owned: number;
}

export interface StoreInfo {
  balance: number;
  resources: StoreResource[];
}

const RESOURCE_TYPES: ResourceType[] = ['ram', 'disk', 'cpu', 'servers'];

export async function fetchStore(): Promise<StoreInfo> {
  const [configRaw, ownedRaw] = await Promise.all([
    apiClient.GET('/api/store/config').then((r) => unwrapApiResponse(r, 'Failed to load store config')),
    apiClient.GET('/api/store/resources').then((r) => unwrapApiResponse(r, 'Failed to load store resources')),
  ]);
  const config = asRecord(configRaw);
  const prices = asRecord(asRecord(config.prices).resources);
  const multipliers = asRecord(config.multipliers);
  const limits = asRecord(config.limits);
  const owned = asRecord(ownedRaw);
  return {
    balance: asNumber(config.userBalance),
    resources: RESOURCE_TYPES.map((type) => {
      const step = asNumber(multipliers[type]) || 1;
      return { type, price: asNumber(prices[type]), step, limit: asNumber(limits[type]), owned: Math.round(asNumber(owned[type]) / step) };
    }),
  };
}

export const buyResource = async (type: ResourceType, amount: number): Promise<unknown> => {
  const result = await apiClient.POST('/api/store/buy', {
    body: { resourceType: type, amount },
  });
  return unwrapApiResponse(result, 'Failed to buy resource');
};

/* ───────────── Boosts ───────────── */

export type BoostDuration = '1h' | '3h' | '6h' | '12h' | '24h';
export type BoostTypeId = 'cpu' | 'memory' | 'storage' | 'performance' | 'extreme';

const BOOST_TYPE_IDS: readonly BoostTypeId[] = ['cpu', 'memory', 'storage', 'performance', 'extreme'];

function isBoostTypeId(value: string): value is BoostTypeId {
  return (BOOST_TYPE_IDS as readonly string[]).includes(value);
}

export interface BoostType {
  id: BoostTypeId;
  name: string;
  description: string;
  prices: Partial<Record<BoostDuration, number>>;
}

export interface ActiveBoost {
  id: string;
  serverId: string;
  serverName: string;
  type: string;
  expiresAt: number;
}

export interface ScheduledBoost {
  id: string;
  serverName: string;
  type: string;
  duration: string;
  startsAt: number;
  price: number;
}

export interface Boosts {
  types: BoostType[];
  active: ActiveBoost[];
  scheduled: ScheduledBoost[];
}

export async function fetchBoosts(): Promise<Boosts> {
  const [typesRaw, activeRaw, scheduledRaw] = await Promise.all([
    apiClient.GET('/api/boosts/types').then((r) => unwrapApiResponse(r, 'Failed to load boost types')),
    apiClient.GET('/api/boosts/active').then((r) => unwrapApiResponse(r, 'Failed to load active boosts')),
    apiClient.GET('/api/boosts/scheduled').then((r) => unwrapApiResponse(r, 'Failed to load scheduled boosts')),
  ]);
  const types: BoostType[] = Object.values(asRecord(typesRaw)).flatMap((item) => {
    const t = asRecord(item);
    const id = asString(t.id);
    if (!isBoostTypeId(id)) return [];
    const prices = asRecord(t.prices);
    return [{
      id,
      name: asString(t.name),
      description: asString(t.description),
      prices: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, asNumber(v)])) as Partial<Record<BoostDuration, number>>,
    }];
  });
  // Active boosts come grouped by server, then by boost id.
  const active = Object.values(asRecord(activeRaw)).flatMap((byId) =>
    Object.values(asRecord(byId)).map((item) => {
      const b = asRecord(item);
      return {
        id: asString(b.id),
        serverId: asString(b.serverId),
        serverName: asString(b.serverName) || asString(b.serverId),
        type: asString(b.boostType),
        expiresAt: asNumber(b.expiresAt),
      };
    })
  );
  const scheduled = asRecordList(scheduledRaw).map((item) => {
    const b = asRecord(item);
    return {
      id: asString(b.id),
      serverName: asString(b.serverName) || asString(b.serverId),
      type: asString(b.boostType),
      duration: asString(b.duration),
      startsAt: asNumber(b.scheduledTime),
      price: asNumber(b.price),
    };
  });
  return { types, active, scheduled };
}

/** Owned servers with the numeric id the boost routes expect. */
export async function fetchBoostableServers(): Promise<{ id: string; name: string }[]> {
  const result = await apiClient.GET('/api/v5/servers');
  const raw = unwrapApiResponse(result, 'Failed to load servers');
  const items = Array.isArray(raw) ? raw : asRecordList(asRecord(raw).data);
  return items.map((item) => {
    const s: ServerSummary = parseServer(item);
    const attr = asRecord(asRecord(item).attributes ?? item);
    return { id: asString(attr.id) || s.id, name: s.name };
  });
}

export const applyBoost = async (serverId: string, boostType: BoostTypeId, duration: BoostDuration): Promise<unknown> => {
  const result = await apiClient.POST('/api/boosts/apply', {
    body: { serverId, boostType, duration, tosAccepted: true },
  });
  return unwrapApiResponse(result, 'Failed to apply boost');
};

export const scheduleBoost = async (
  serverId: string,
  boostType: BoostTypeId,
  duration: BoostDuration,
  startTime: number
): Promise<unknown> => {
  const result = await apiClient.POST('/api/boosts/schedule', {
    body: { serverId, boostType, duration, startTime, tosAccepted: true },
  });
  return unwrapApiResponse(result, 'Failed to schedule boost');
};

export const extendBoost = async (
  serverId: string,
  boostId: string,
  additionalDuration: BoostDuration
): Promise<unknown> => {
  const result = await apiClient.POST('/api/boosts/extend', {
    body: { serverId, boostId, additionalDuration, tosAccepted: true },
  });
  return unwrapApiResponse(result, 'Failed to extend boost');
};

export const cancelBoost = async (serverId: string, boostId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/boosts/cancel', { body: { serverId, boostId } });
  return unwrapApiResponse(result, 'Failed to cancel boost');
};

export const cancelScheduledBoost = async (scheduledBoostId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/boosts/cancel-scheduled', { body: { scheduledBoostId } });
  return unwrapApiResponse(result, 'Failed to cancel scheduled boost');
};
