import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';
import { encodePathSegment } from '../http';

/*
 * Server data endpoints: backups, databases, and subusers.
 */

/* ───────────── Backups ───────────── */

export interface Backup {
  id: string;
  name: string;
  size: number;
  status: 'creating' | 'restoring' | 'completed' | 'failed';
  createdAt: string;
}

export interface Backups {
  items: Backup[];
  count: number;
  limit: number;
}

export async function fetchBackups(id: string): Promise<Backups> {
  const result = await apiClient.GET('/api/server/{id}/backups', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load backups'));
  const meta = asRecord(raw.meta);
  const items = asRecordList(raw.data).map((item): Backup => {
    const b = asRecord(asRecord(item).attributes ?? item);
    const status = asString(b.status).toLowerCase();
    const failed = b.is_successful === false && Boolean(b.completed_at) || status === 'failed' || Boolean(asString(b.error));
    return {
      id: asString(b.id) || asString(b.uuid) || asString(b.backup_uuid),
      name: asString(b.name, 'Backup'),
      size: asNumber(b.size_bytes ?? b.bytes),
      status: failed ? 'failed' : status === 'restoring' ? 'restoring' : b.completed_at || status === 'completed' ? 'completed' : 'creating',
      createdAt: asString(b.created_at),
    };
  });
  return { items, count: asNumber(meta.backup_count) || items.length, limit: asNumber(meta.backup_limit) };
}

export const createBackup = async (id: string, name: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/backups', {
    params: { path: { id } },
    body: name ? { name } : {},
  });
  return unwrapApiResponse(result, 'Failed to create backup');
};

export const restoreBackup = async (id: string, backupId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/backups/{backupId}/restore', {
    params: { path: { id, backupId } },
  });
  return unwrapApiResponse(result, 'Failed to restore backup');
};

export const deleteBackup = async (id: string, backupId: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/server/{id}/backups/{backupId}', {
    params: { path: { id, backupId } },
  });
  return unwrapApiResponse(result, 'Failed to delete backup');
};

export const backupDownloadUrl = (id: string, backupId: string) =>
  `/api/server/${encodePathSegment(id)}/backups/${encodePathSegment(backupId)}/download/stream`;

/* ───────────── Databases ───────────── */

export interface Database {
  id: string;
  name: string;
  username: string;
  remote: string;
  password: string;
  host: string;
}

export async function fetchDatabases(id: string): Promise<Database[]> {
  const result = await apiClient.GET('/api/server/{id}/databases', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load databases'));
  return asRecordList(raw.data).map((item) => {
    const d = asRecord(asRecord(item).attributes ?? item);
    const host = asRecord(d.host);
    const password = asRecord(asRecord(asRecord(d.relationships).password).attributes).password;
    return {
      id: asString(d.id),
      name: asString(d.database) || asString(d.name),
      username: asString(d.username),
      remote: asString(d.remote, '%'),
      password: asString(d.password) || asString(password),
      host: host.host ? `${asString(host.host)}:${asNumber(host.port)}` : asString(d.host),
    };
  });
}

export interface DatabaseHost {
  id: string;
  name: string;
  available: boolean;
}

export async function fetchDatabaseHosts(id: string): Promise<DatabaseHost[]> {
  const result = await apiClient.GET('/api/server/{id}/databases/hosts', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load database hosts'));
  return asRecordList(raw.data).map((item) => {
    const h = asRecord(asRecord(item).attributes ?? item);
    return { id: asString(h.id), name: asString(h.name) || asString(h.host), available: h.has_capacity !== false };
  });
}

export const createDatabase = async (id: string, database: string, remote: string, hostId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/databases', {
    params: { path: { id } },
    body: { database, remote, database_host_id: Number(hostId) },
  });
  return unwrapApiResponse(result, 'Failed to create database');
};

export const rotateDatabasePassword = async (id: string, dbId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/databases/{databaseId}/rotate-password', {
    params: { path: { id, databaseId: Number(dbId) } },
  });
  return unwrapApiResponse(result, 'Failed to rotate database password');
};

export const deleteDatabase = async (id: string, dbId: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/server/{id}/databases/{databaseId}', {
    params: { path: { id, databaseId: Number(dbId) } },
  });
  return unwrapApiResponse(result, 'Failed to delete database');
};

/* ───────────── Users ───────────── */

export interface Subuser {
  id: string;
  email: string;
  username: string;
  permissions: number;
}

export async function fetchSubusers(id: string): Promise<Subuser[]> {
  const result = await apiClient.GET('/api/server/{id}/users', { params: { path: { id } } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load users'));
  return asRecordList(raw.data).map((item) => {
    const u = asRecord(asRecord(item).attributes ?? item);
    return {
      id: asString(u.uuid) || asString(u.id),
      email: asString(u.email),
      username: asString(u.username),
      permissions: asRecordList(u.permissions).length,
    };
  });
}

export const addSubuser = async (id: string, email: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/users', {
    params: { path: { id } },
    body: { email },
  });
  return unwrapApiResponse(result, 'Failed to add user');
};

export const removeSubuser = async (id: string, userId: string): Promise<unknown> => {
  const result = await apiClient.DELETE('/api/server/{id}/users/{userId}', {
    params: { path: { id, userId } },
  });
  return unwrapApiResponse(result, 'Failed to remove user');
};
