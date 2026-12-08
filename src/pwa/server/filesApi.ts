import { api, apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';
import { encodePathSegment } from '../http';

/*
 * Server file management, archive, permission, and upload/download endpoints.
 */

const base = (id: string) => `/server/${encodePathSegment(id)}`;

export interface FileEntry {
  name: string;
  path: string;
  isFile: boolean;
  size: number;
  modifiedAt: string | null;
  mode: string;
}

export async function listFiles(id: string, directory: string): Promise<FileEntry[]> {
  const result = await apiClient.GET('/api/server/{id}/files/list', {
    params: { path: { id }, query: { directory } },
  });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to list files'));
  return asRecordList(raw.data)
    .map((item) => {
      const a = asRecord(asRecord(item).attributes);
      const name = asString(a.name);
      return {
        name,
        path: asString(a.path) || joinPath(directory, name),
        isFile: a.is_file === true || asString(a.kind) === 'file',
        size: asNumber(a.size_bytes ?? a.size),
        modifiedAt: asString(a.modified_at) || null,
        mode: asString(a.mode) || asString(a.permissions),
      };
    })
    .sort((x, y) => Number(x.isFile) - Number(y.isFile) || x.name.localeCompare(y.name, undefined, { numeric: true }));
}

export async function folderSize(id: string, directory: string): Promise<number> {
  const result = await apiClient.GET('/api/server/{id}/files/folder-size', {
    params: { path: { id }, query: { directory } },
  });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to calculate folder size'));
  return asNumber(asRecord(raw.attributes).size ?? raw.size);
}

export async function readFile(id: string, file: string): Promise<string> {
  const result = await apiClient.GET('/api/server/{id}/files/contents', {
    params: { path: { id }, query: { file } },
    parseAs: 'text',
  });
  return unwrapApiResponse(result, 'Failed to read file') ?? '';
}

export async function writeFile(id: string, file: string, content: string): Promise<void> {
  const result = await apiClient.POST('/api/server/{id}/files/write', {
    params: { path: { id }, query: { file } },
    headers: { 'Content-Type': 'text/plain' },
    body: content,
    bodySerializer: (body) => String(body),
  });
  unwrapApiResponse(result, 'Failed to save file');
}

export const createFile = async (id: string, dir: string, name: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/create-file', {
    params: { path: { id } },
    body: { root: dir, path: dir, name },
  });
  return unwrapApiResponse(result, 'Failed to create file');
};

export const createFolder = async (id: string, dir: string, name: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/create-folder', {
    params: { path: { id } },
    body: { root: dir, path: dir, name },
  });
  return unwrapApiResponse(result, 'Failed to create folder');
};

export const deleteFiles = async (id: string, root: string, files: string[]): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/delete', {
    params: { path: { id } },
    body: { root, files },
  });
  return unwrapApiResponse(result, 'Failed to delete files');
};

export const renameFile = async (id: string, root: string, from: string, to: string): Promise<unknown> => {
  const result = await apiClient.PUT('/api/server/{id}/files/rename', {
    params: { path: { id } },
    body: { root, files: [{ from, to }] },
  });
  return unwrapApiResponse(result, 'Failed to rename');
};

export const moveFiles = async (id: string, paths: string[], destination: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/move', {
    params: { path: { id } },
    body: { paths, destination },
  });
  return unwrapApiResponse(result, 'Failed to move files');
};

export const compressFiles = async (id: string, root: string, files: string[]): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/compress', {
    params: { path: { id } },
    body: { root, files },
    signal: AbortSignal.timeout(150_000),
  });
  return unwrapApiResponse(result, 'Failed to compress files');
};

export const decompressFile = async (id: string, root: string, file: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/decompress', {
    params: { path: { id } },
    body: { root, file },
    signal: AbortSignal.timeout(150_000),
  });
  return unwrapApiResponse(result, 'Failed to extract archive');
};

export const copyFile = async (id: string, location: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/server/{id}/files/copy', {
    params: { path: { id } },
    body: { location },
  });
  return unwrapApiResponse(result, 'Failed to copy file');
};

export const chmodFiles = async (id: string, paths: string[], permissions: string): Promise<unknown> => {
  const result = await apiClient.PATCH('/api/server/{id}/files/permissions', {
    params: { path: { id } },
    body: { paths, permissions },
  });
  return unwrapApiResponse(result, 'Failed to update permissions');
};

export function downloadUrl(id: string, file: string): string {
  return `/api${base(id)}/files/download/raw?file=${encodePathSegment(file)}`;
}

export async function uploadFiles(
  id: string,
  directory: string,
  files: File[],
  onProgress: (ratio: number) => void,
  signal: AbortSignal
): Promise<void> {
  const form = new FormData();
  files.forEach((file) => form.append('files', file, file.name));
  await api.post(`${base(id)}/files/upload`, form, {
    params: { directory },
    timeout: 360_000,
    signal,
    onUploadProgress: (event) => {
      if (event.total) onProgress(event.loaded / event.total);
    },
  });
}

export function joinPath(dir: string, name: string): string {
  const clean = dir.endsWith('/') ? dir.slice(0, -1) : dir;
  return `${clean}/${name}`.replace(/\/+/g, '/');
}

export function parentPath(path: string): string {
  const parts = path.split('/').filter(Boolean);
  parts.pop();
  return `/${parts.join('/')}`;
}
