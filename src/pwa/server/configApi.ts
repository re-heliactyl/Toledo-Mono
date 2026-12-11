import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';

/*
 * Server configuration, startup variables, lifecycle settings, catalog, and creation endpoints.
 */

/* ───────────── Settings ───────────── */

export interface Variable {
  key: string;
  name: string;
  description: string;
  value: string;
  defaultValue: string;
  editable: boolean;
  rules: string;
}

export interface Startup {
  variables: Variable[];
  command: string;
  defaultCommand: string;
  overridden: boolean;
  dockerImage: string;
  dockerImages: { label: string; image: string }[];
}

export async function fetchStartup(id: string): Promise<Startup> {
  const result = await apiClient.GET('/api/server/{id}/variables', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load startup settings'));
  const meta = asRecord(raw.meta);
  const images = asRecord(meta.docker_images);
  return {
    variables: asRecordList(raw.data).map((item) => {
      const v = asRecord(asRecord(item).attributes ?? item);
      return {
        key: asString(v.env_variable),
        name: asString(v.name) || asString(v.env_variable),
        description: asString(v.description),
        value: asString(v.server_value ?? v.default_value),
        defaultValue: asString(v.default_value),
        editable: v.is_editable !== false,
        rules: asString(v.rules),
      };
    }),
    command: asString(meta.startup_command_override) || asString(meta.startup_command),
    defaultCommand: asString(meta.raw_startup_command) || asString(meta.startup_command),
    overridden: Boolean(asString(meta.startup_command_override)),
    dockerImage: asString(meta.docker_image),
    dockerImages: Object.entries(images).map(([label, image]) => ({ label, image: asString(image) })),
  };
}

export interface ResourceAllocation {
  ram: number;
  disk: number;
  cpu: number;
}

export const renameServer = async (id: string, name: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/rename', {
    params: { path: { id } },
    body: { name },
  });
  return unwrapApiResponse(result, 'Failed to rename server');
};

export const updateResources = async (id: string, resources: ResourceAllocation): Promise<unknown> => {
  const result = await apiClient.PATCH('/api/v5/servers/{idOrIdentifier}', {
    params: { path: { idOrIdentifier: id } },
    body: resources,
  });
  return unwrapApiResponse(result, 'Failed to update resources');
};

export const setStartupCommand = async (id: string, command: string | null): Promise<unknown> => {
  const result = await apiClient.PATCH('/api/server/{id}/startup-command', {
    params: { path: { id } },
    body: { startup_command: command },
  });
  return unwrapApiResponse(result, 'Failed to update startup command');
};

export const setDockerImage = async (id: string, image: string): Promise<unknown> => {
  const result = await apiClient.PATCH('/api/server/{id}/docker-image', {
    params: { path: { id } },
    body: { docker_image: image },
  });
  return unwrapApiResponse(result, 'Failed to update Docker image');
};

export const setVariable = async (id: string, key: string, value: string): Promise<unknown> => {
  const result = await apiClient.PUT('/api/server/{id}/variables', {
    params: { path: { id } },
    body: { key, value },
  });
  return unwrapApiResponse(result, 'Failed to update variable');
};

export const reinstallServer = async (id: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/reinstall', { params: { path: { id } } });
  return unwrapApiResponse(result, 'Failed to reinstall server');
};

export const deleteServer = async (id: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/v5/servers/{idOrIdentifier}', {
    params: { path: { idOrIdentifier: id } },
  });
  return unwrapApiResponse(result, 'Failed to delete server');
};

/* ───────────── Create server ───────────── */

export interface Software {
  id: string;
  name: string;
  description: string;
  category: string;
  goldOnly: boolean;
  nodeId: string | null;
  min: ResourceAllocation;
  max: ResourceAllocation | null;
}

export interface Location {
  id: string;
  name: string;
  country: string;
  full: boolean;
}

export interface Node {
  id: string;
  name: string;
  locationId: string;
  online: boolean;
  full: boolean;
  almostFull: boolean;
  goldOnly: boolean;
}

export interface Catalog {
  software: Software[];
  locations: Location[];
  nodes: Node[];
  godPack: boolean;
  upgraded: boolean;
}

function parseResourceAllocation(value: unknown): ResourceAllocation {
  const r = asRecord(value);
  return { ram: asNumber(r.ram ?? r.memory), disk: asNumber(r.disk), cpu: asNumber(r.cpu) };
}

export async function fetchCatalog(): Promise<Catalog> {
  const [eggs, locations, nodes, bundles] = await Promise.all([
    apiClient.GET('/api/v5/eggs').then((r) => unwrapApiResponse(r, 'Failed to load software')),
    apiClient.GET('/api/v5/locations').then((r) => unwrapApiResponse(r, 'Failed to load locations')),
    apiClient.GET('/api/v5/nodes').then((r) => unwrapApiResponse(r, 'Failed to load nodes')),
    apiClient.GET('/api/bundles/status').then((r) => unwrapApiResponse(r)).catch(() => ({})),
  ]);
  const asList = (value: unknown) => (Array.isArray(value) ? value : asRecordList(asRecord(value).data));
  const b = asRecord(bundles);
  return {
    software: asList(eggs).map((item) => {
      const e = asRecord(item);
      return {
        id: asString(e.id),
        name: asString(e.name),
        description: asString(e.description),
        category: asString(e.category, 'Other'),
        goldOnly: e.goldOnly === true,
        nodeId: e.nodeId == null ? null : asString(e.nodeId),
        min: parseResourceAllocation(e.minimum),
        max: e.maximum ? parseResourceAllocation(e.maximum) : null,
      };
    }),
    locations: asList(locations).map((item) => {
      const l = asRecord(item);
      return { id: asString(l.id), name: asString(l.name), country: asString(l.country), full: l.full === true };
    }),
    nodes: asList(nodes).map((item) => {
      const n = asRecord(item);
      const max = asNumber(n.maxServers);
      const count = asNumber(n.serverCount);
      return {
        id: asString(n.id),
        name: asString(n.name),
        locationId: asString(n.locationId),
        online: n.online !== false,
        full: max > 0 && count >= max,
        almostFull: max > 0 && count >= max * 0.85,
        goldOnly: n.goldOnly === true,
      };
    }),
    godPack: b.hasGodPack === true,
    upgraded: b.hasUpgradedPack === true || b.hasGodPack === true,
  };
}

export interface CreateServerInput {
  name: string;
  egg: string;
  nodeId: string;
  resources: ResourceAllocation;
}

export async function createServer(input: CreateServerInput): Promise<{ id: string; name: string }> {
  const result = await apiClient.POST('/api/v5/servers', {
    body: {
      name: input.name,
      egg: input.egg,
      nodeId: Number(input.nodeId),
      ...input.resources,
    },
    signal: AbortSignal.timeout(60_000),
  });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to create server'));
  const attr = asRecord(raw.attributes ?? asRecord(raw.server).attributes ?? raw.server ?? raw);
  return { id: asString(attr.identifier) || asString(attr.id), name: asString(attr.name, input.name) };
}
