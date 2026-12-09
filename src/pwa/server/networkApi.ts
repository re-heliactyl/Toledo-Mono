import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';

/*
 * Server network endpoints: allocations, subdomains, and firewall rules.
 */

/* ───────────── Allocations ───────────── */

export interface Allocation {
  id: string;
  ip: string;
  alias: string;
  port: number;
  primary: boolean;
}

export async function fetchAllocations(id: string): Promise<Allocation[]> {
  const result = await apiClient.GET('/api/server/{id}/allocations', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load allocations'));
  return asRecordList(raw.data).map((item) => {
    const a = asRecord(asRecord(item).attributes ?? item);
    return {
      id: asString(a.id),
      ip: asString(a.ip),
      alias: asString(a.ip_alias) || asString(a.alias),
      port: asNumber(a.port),
      primary: a.is_primary === true || a.is_default === true,
    };
  });
}

export const addAllocation = async (id: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/allocations', { params: { path: { id } } });
  return unwrapApiResponse(result, 'Failed to add allocation');
};

export const deleteAllocation = async (id: string, allocationId: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/server/{id}/allocations/{allocationId}', {
    params: { path: { id, allocationId: Number(allocationId) } },
  });
  return unwrapApiResponse(result, 'Failed to remove allocation');
};

export const setPrimaryAllocation = async (id: string, allocationId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/allocations/{allocationId}/set-primary', {
    params: { path: { id, allocationId: Number(allocationId) } },
  });
  return unwrapApiResponse(result, 'Failed to set primary allocation');
};

/* ───────────── Subdomains ───────────── */

export interface Subdomain {
  id: string;
  name: string;
  domain: string;
}

export async function fetchSubdomains(id: string): Promise<Subdomain[]> {
  const result = await apiClient.GET('/api/v5/server/{id}/subdomains', { params: { path: { id } } });
  const raw = unwrapApiResponse(result, 'Failed to load subdomains');
  const items = Array.isArray(raw) ? raw : asRecordList(asRecord(raw).data ?? asRecord(raw).subdomains);
  return items.map((item) => {
    const s = asRecord(item);
    return { id: asString(s.id), name: asString(s.name), domain: asString(s.domain) };
  });
}

export interface SubdomainDomain {
  name: string;
  domain: string;
  isDefault: boolean;
}

export async function fetchSubdomainDomains(): Promise<SubdomainDomain[]> {
  const result = await apiClient.GET('/api/v5/subdomains/domains');
  const raw = unwrapApiResponse(result, 'Failed to load subdomain domains');
  const items = Array.isArray(raw) ? raw : asRecordList(asRecord(raw).data ?? asRecord(raw).domains);
  return items.map((item) => {
    const d = asRecord(item);
    return { name: asString(d.name), domain: asString(d.domain) || asString(d.name), isDefault: d.isDefault === true };
  });
}

export const createSubdomain = async (id: string, subdomain: string, domainName: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/v5/server/{id}/subdomains', {
    params: { path: { id } },
    body: { subdomain, domainName },
  });
  return unwrapApiResponse(result, 'Failed to create subdomain');
};

export const deleteSubdomain = async (id: string, subdomainId: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/v5/server/{id}/subdomains/{subdomainId}', {
    params: { path: { id, subdomainId: Number(subdomainId) } },
  });
  return unwrapApiResponse(result, 'Failed to remove subdomain');
};

/* ───────────── Firewall ───────────── */

export interface FirewallRule {
  id: string;
  direction: string;
  action: string;
  protocol: string;
  source: string;
  portStart: number | null;
  portEnd: number | null;
  notes: string;
}

export async function fetchFirewall(id: string): Promise<FirewallRule[]> {
  const result = await apiClient.GET('/api/server/{id}/firewall', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load firewall rules'));
  return asRecordList(raw.data).map((item) => {
    const r = asRecord(asRecord(item).attributes ?? item);
    return {
      id: asString(r.id),
      direction: asString(r.direction, 'inbound'),
      action: asString(r.action, 'allow'),
      protocol: asString(r.protocol, 'tcp'),
      source: asString(r.source),
      portStart: r.port_start == null ? null : asNumber(r.port_start),
      portEnd: r.port_end == null ? null : asNumber(r.port_end),
      notes: asString(r.notes),
    };
  });
}

export interface NewFirewallRule {
  direction: 'inbound' | 'outbound';
  action: 'allow' | 'deny';
  protocol: 'tcp' | 'udp' | 'icmp';
  source: string;
  port_start: number | null;
  port_end: number | null;
  notes: string;
}

export const addFirewallRule = async (id: string, rule: NewFirewallRule): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/firewall', {
    params: { path: { id } },
    body: rule,
  });
  return unwrapApiResponse(result, 'Failed to add firewall rule');
};

export const deleteFirewallRule = async (id: string, ruleId: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/server/{id}/firewall/{ruleId}', {
    params: { path: { id, ruleId: Number(ruleId) } },
  });
  return unwrapApiResponse(result, 'Failed to remove firewall rule');
};
