import { Editor } from '@monaco-editor/react';
import { AnimatePresence, motion } from 'framer-motion';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Binary,
  CheckCircle2,
  ChevronRight,
  Download,
  Edit2,
  File,
  FileAudio,
  FileCode,
  FileImage,
  FileJson,
  FilePlus,
  FileText,
  FileVideo,
  Folder,
  FolderOpen,
  HardDrive,
  Home,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Trash2,
  UploadCloud,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useParams } from 'react-router-dom';

import {
  Card,
  CardContent
} from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import { formatBytes, formatDate } from '@/lib/format';

interface FileItem {
  name: string;
  is_file: boolean;
  size: number;
  mimetype?: string;
  modified_at?: string;
  mode?: string;
}

interface DirectoryContext {
  serverId: string;
  path: string;
}

interface SelectionState {
  context: DirectoryContext | null;
  names: string[];
}

interface UploadingFileItem {
  name: string;
  size: number;
}

interface RenameData {
  oldName: string;
  newName: string;
}

interface CancellableError extends Error {
  isCancel?: boolean;
}

// Utility functions
const getFileLanguage = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const languageMap: Record<string, string> = {
    js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
    py: 'python', java: 'java', json: 'json', xml: 'xml', html: 'html',
    css: 'css', md: 'markdown', yml: 'yaml', yaml: 'yaml', sh: 'shell',
    bash: 'shell', txt: 'plaintext', properties: 'properties', ini: 'ini',
    sql: 'sql', php: 'php', rb: 'ruby', rs: 'rust', go: 'go',
    c: 'c', cpp: 'cpp', cs: 'csharp'
  };
  return languageMap[ext] || 'plaintext';
};

const getFileIcon = (file: Partial<FileItem> | null | undefined, className = "h-4 w-4") => {
  if (!file?.is_file) return <Folder className={`${className} text-blue-500 fill-blue-500/20`} />;

  const ext = file.name?.split('.').pop()?.toLowerCase() ?? '';
  const codeExts = ['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'php', 'rb', 'go', 'rs', 'c', 'cpp', 'cs', 'html', 'css'];
  const archiveExts = ['zip', 'tar', 'gz', 'rar', '7z'];
  const imageExts = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'];
  const audioExts = ['mp3', 'wav', 'ogg'];
  const videoExts = ['mp4', 'webm', 'mkv'];

  if (codeExts.includes(ext)) return <FileCode className={`${className} text-violet-500`} />;
  if (archiveExts.includes(ext)) return <Archive className={`${className} text-yellow-500`} />;
  if (imageExts.includes(ext)) return <FileImage className={`${className} text-pink-500`} />;
  if (audioExts.includes(ext)) return <FileAudio className={`${className} text-cyan-500`} />;
  if (videoExts.includes(ext)) return <FileVideo className={`${className} text-red-500`} />;
  if (file.mimetype?.includes('json')) return <FileJson className={`${className} text-green-500`} />;
  if (file.mimetype?.includes('text')) return <FileText className={`${className} text-orange-500`} />;
  if (['jar', 'exe', 'bin', 'dll'].includes(ext)) return <Binary className={`${className} text-purple-500`} />;

  return <File className={`${className} text-gray-500`} />;
};

const MAX_FILE_MANAGER_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_UPLOAD_FILES = 20;
const FOLDER_SIZE_CONCURRENCY = 2;

const FileManagerPage = () => {
  const { id = '' } = useParams<{ id: string }>();
  return <ServerFileManager key={id} id={id} />;
};

const ServerFileManager = ({ id }: { id: string }) => {
  // Core state
  const [files, setFiles] = useState<FileItem[]>([]);
  const [currentPath, setCurrentPath] = useState('/');
  const [breadcrumbs, setBreadcrumbs] = useState<string[]>(['/']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // UI State
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Selection state
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [directoryContext, setDirectoryContext] = useState<DirectoryContext | null>(null);
  const directoryContextRef = useRef<DirectoryContext | null>(null);
  const [selection, setSelection] = useState<SelectionState>({ context: null, names: [] });
  const selectedFiles = selection.context === directoryContext ? selection.names : [];
  const setSelectedFiles = (update: string[] | ((prev: string[]) => string[])) => {
    if (!directoryContext || directoryContextRef.current !== directoryContext) return;
    setSelection(previous => ({
      context: directoryContext,
      names: typeof update === 'function'
        ? update(previous.context === directoryContext ? previous.names : [])
        : update,
    }));
  };

  // Dialog states
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [newItemType, setNewItemType] = useState<'file' | 'folder' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  // 'sending' while the browser streams to Toledo, 'transferring' once that is
  // done and Toledo is still relaying the file through the panel to the node.
  const [uploadPhase, setUploadPhase] = useState<'sending' | 'transferring'>('sending');
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFileItem[]>([]);
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [renameData, setRenameData] = useState<RenameData>({ oldName: '', newName: '' });
  const [showArchiveDialog, setShowArchiveDialog] = useState(false);

  // Editor states
  const [editorContent, setEditorContent] = useState('');
  const [editorLanguage, setEditorLanguage] = useState('plaintext');
  const [isEditorDirty, setIsEditorDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editorSize, setEditorSize] = useState<'large' | 'normal'>('large');
  const [folderSizes, setFolderSizes] = useState<Record<string, number>>({});
  const [loadingFolderSizes, setLoadingFolderSizes] = useState<Record<string, boolean>>({});
  const folderSizeRequestRef = useRef(0);
  const forceFolderSizeRefreshRef = useRef(false);
  const uploadXhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    return () => {
      directoryContextRef.current = null;
      if (uploadXhrRef.current) {
        uploadXhrRef.current.abort();
        uploadXhrRef.current = null;
      }
    };
  }, []);

  // Path handling
  const normalizeDirectoryPath = useCallback((path = '/') => {
    const raw = String(path || '/').replace(/\/+/g, '/');
    const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
    return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
  }, []);

  const joinDirectoryPath = useCallback((root = '/', dirName = '') => {
    const cleanRoot = String(root || '/').replace(/\/+$/, '');
    const cleanDir = String(dirName || '').replace(/^\/+/, '').replace(/\/+$/, '');
    const combined = `${cleanRoot}/${cleanDir}`.replace(/\/+/g, '/');
    return combined.endsWith('/') ? combined : `${combined}/`;
  }, []);

  const joinFilePath = useCallback((root = '/', fileName = '') => {
    const cleanRoot = String(root || '/').replace(/\/+$/, '');
    const cleanFile = String(fileName || '').replace(/^\/+/, '').replace(/\/+$/, '');
    const combined = `${cleanRoot}/${cleanFile}`.replace(/\/+/g, '/');
    return combined.replace(/\/+$/, '') || '/';
  }, []);

  const normalizePath = normalizeDirectoryPath;
  const joinPaths = joinDirectoryPath;

  // Error handling
  const handleError = useCallback((errorObj: unknown, customMessage: string | null = null) => {
    console.error('Operation failed:', errorObj);
    const errRecord = errorObj as { response?: { data?: { error?: string } }; message?: string } | undefined;
    const message = errRecord?.response?.data?.error || errRecord?.message || customMessage || 'Operation failed';
    setError(message);
    toast({
      variant: "destructive",
      title: "Error",
      description: message,
      duration: 5000,
    });
  }, []);

  // Success handling
  const handleSuccess = useCallback((message: string) => {
    toast({
      title: "Success",
      description: message,
      duration: 3000,
    });
  }, []);

  // Compute folder stats
  const folderStats = useMemo(() => {
    const folders = files.filter(f => !f.is_file).length;
    const fileCount = files.filter(f => f.is_file).length;
    const totalSize = files.reduce((acc, file) => {
      if (file.is_file) {
        return acc + (file.size || 0);
      }

      const folderPath = joinPaths(currentPath, file.name);
      return acc + (folderSizes[folderPath] || 0);
    }, 0);
    return { folders, fileCount, totalSize };
  }, [files, folderSizes, joinPaths, currentPath]);

  // File operations
  const fetchFiles = useCallback(async (directory = '/', expectedContext?: DirectoryContext | null) => {
    if (expectedContext !== undefined && directoryContextRef.current !== expectedContext) return;
    const normalizedPath = normalizePath(directory);
    const context: DirectoryContext = { serverId: id, path: normalizedPath };
    directoryContextRef.current = context;
    setDirectoryContext(null);
    setSelection({ context: null, names: [] });
    setShowArchiveDialog(false);
    setFiles([]);
    setFolderSizes({});
    setLoadingFolderSizes({});
    setCurrentPath(normalizedPath);
    setBreadcrumbs(normalizedPath === '/'
      ? ['/']
      : ['/', ...normalizedPath.split('/').filter(Boolean)]);
    setIsLoading(true);
    setError(null);
    try {
      const data = unwrapApiResponse(
        await apiClient.GET('/api/server/{id}/files/list', {
          params: { path: { id }, query: { directory: normalizedPath } },
        }),
        'Failed to fetch files'
      ) as { object?: string; data?: Array<{ attributes: FileItem }> };
      if (directoryContextRef.current !== context) return;

      if (data.object === 'list' && Array.isArray(data.data)) {
        // Sort: Folders first, then files. Alphabetical within groups.
        const sortedFiles = data.data.map(item => item.attributes).sort((a, b) => {
          if (a.is_file === b.is_file) {
            return a.name.localeCompare(b.name);
          }
          return a.is_file ? 1 : -1;
        });

        setFiles(sortedFiles);
        setDirectoryContext(context);
      } else {
        throw new Error('Invalid response format');
      }
    } catch (err) {
      if (directoryContextRef.current === context) handleError(err, 'Failed to fetch files');
    } finally {
      if (directoryContextRef.current === context) setIsLoading(false);
    }
  }, [id, normalizePath, handleError]);

  useEffect(() => {
    const visibleFolders = files.filter(file => !file.is_file);

    if (visibleFolders.length === 0) {
      setFolderSizes({});
      setLoadingFolderSizes({});
      return;
    }

    const requestId = folderSizeRequestRef.current + 1;
    folderSizeRequestRef.current = requestId;
    const shouldForceRefresh = forceFolderSizeRefreshRef.current;
    forceFolderSizeRefreshRef.current = false;

    const folderEntries = visibleFolders.map((folder) => {
      const folderPath = joinPaths(currentPath, folder.name);
      return { name: folder.name, path: folderPath };
    });

    setLoadingFolderSizes(
      folderEntries.reduce<Record<string, boolean>>((acc, folder) => {
        acc[folder.path] = true;
        return acc;
      }, {})
    );

    let cancelled = false;

    const fetchFolderSize = async (folder: { name: string; path: string }) => {
      try {
        const data = unwrapApiResponse(
          await apiClient.GET('/api/server/{id}/files/folder-size', {
            params: {
              path: { id },
              query: shouldForceRefresh
                ? { directory: folder.path, refresh: '1' }
                : { directory: folder.path },
            },
          }),
          `Failed to calculate folder size for ${folder.name}`
        ) as { attributes?: { size?: number } } | undefined;

        if (cancelled || folderSizeRequestRef.current !== requestId) {
          return;
        }

        setFolderSizes((previous) => ({
          ...previous,
          [folder.path]: data?.attributes?.size || 0,
        }));
      } catch {
        if (!cancelled && folderSizeRequestRef.current === requestId) {
          setFolderSizes((previous) => ({
            ...previous,
            [folder.path]: previous[folder.path] || 0,
          }));
        }
      } finally {
        if (!cancelled && folderSizeRequestRef.current === requestId) {
          setLoadingFolderSizes((previous) => ({
            ...previous,
            [folder.path]: false,
          }));
        }
      }
    };

    const runFolderSizeQueue = async () => {
      for (let index = 0; index < folderEntries.length; index += FOLDER_SIZE_CONCURRENCY) {
        const batch = folderEntries.slice(index, index + FOLDER_SIZE_CONCURRENCY);
        await Promise.all(batch.map((folder) => fetchFolderSize(folder)));

        if (cancelled || folderSizeRequestRef.current !== requestId) {
          return;
        }
      }
    };

    void runFolderSizeQueue();

    return () => {
      cancelled = true;
    };
  }, [files, currentPath, id, joinPaths]);

  const getDisplayedSize = useCallback((file: FileItem): string => {
    if (file.is_file) {
      return formatBytes(file.size);
    }

    const folderPath = joinPaths(currentPath, file.name);

    if (loadingFolderSizes[folderPath]) {
      return 'Calculating…';
    }

    return formatBytes(folderSizes[folderPath] || 0);
  }, [currentPath, folderSizes, joinPaths, loadingFolderSizes]);

  const handleFileView = useCallback(async (file: FileItem) => {
    try {
      setIsLoading(true);
      const filePath = joinFilePath(currentPath, file.name);
      const content = (unwrapApiResponse(
        await apiClient.GET('/api/server/{id}/files/contents', {
          params: { path: { id }, query: { file: filePath } },
          parseAs: 'text',
        }),
        'Failed to fetch file contents'
      ) ?? '') as string;
      setEditorLanguage(getFileLanguage(file.name));
      setEditorContent(content);
      setSelectedFile(file);
      setIsEditorDirty(false);
    } catch (err) {
      handleError(err, 'Failed to view file contents');
    } finally {
      setIsLoading(false);
    }
  }, [id, currentPath, joinFilePath, handleError]);

  const handleFileSave = useCallback(async () => {
    if (!selectedFile) return;

    try {
      setIsSaving(true);
      const filePath = joinFilePath(currentPath, selectedFile.name);
      unwrapApiResponse(
        await apiClient.POST('/api/server/{id}/files/write', {
          params: { path: { id }, query: { file: filePath } },
          body: editorContent,
          headers: { 'Content-Type': 'text/plain' },
          bodySerializer: (body) => String(body ?? ''),
        }),
        'Failed to save file'
      );

      handleSuccess('File saved successfully');
      setIsEditorDirty(false);
      forceFolderSizeRefreshRef.current = true;
    } catch (err) {
      handleError(err, 'Failed to save file');
    } finally {
      setIsSaving(false);
    }
  }, [selectedFile, currentPath, id, editorContent, joinFilePath, handleSuccess, handleError]);

  const handleNewItem = async () => {
    if (!newItemName.trim()) {
      handleError(new Error('Name cannot be empty'));
      return;
    }

    try {
      const normalizedPath = normalizePath(currentPath);

      if (newItemType === 'folder') {
        unwrapApiResponse(
          await apiClient.POST('/api/server/{id}/files/create-folder', {
            params: { path: { id } },
            body: { root: normalizedPath, name: newItemName },
          }),
          'Failed to create folder'
        );
      } else {
        const filePath = joinFilePath(currentPath, newItemName);
        unwrapApiResponse(
          await apiClient.POST('/api/server/{id}/files/write', {
            params: { path: { id }, query: { file: filePath } },
            body: '',
            headers: { 'Content-Type': 'text/plain' },
            bodySerializer: (body) => String(body ?? ''),
          }),
          'Failed to create file'
        );
      }

      handleSuccess(`${newItemType === 'folder' ? 'Folder' : 'File'} created successfully`);
      forceFolderSizeRefreshRef.current = true;
      fetchFiles(normalizedPath, directoryContext);
      setShowNewDialog(false);
      setNewItemName('');
      setNewItemType(null);
    } catch (err) {
      handleError(err, `Failed to create ${newItemType}`);
    }
  };

  const handleFileRename = async () => {
    if (!renameData.newName.trim()) {
      handleError(new Error('New name cannot be empty'));
      return;
    }

    try {
      const normalizedPath = normalizePath(currentPath);
      unwrapApiResponse(
        await apiClient.PUT('/api/server/{id}/files/rename', {
          params: { path: { id } },
          body: {
            root: normalizedPath,
            files: [{ from: renameData.oldName, to: renameData.newName }],
          },
        }),
        'Failed to rename file'
      );

      handleSuccess('File renamed successfully');
      forceFolderSizeRefreshRef.current = true;
      fetchFiles(normalizedPath, directoryContext);
      setShowRenameDialog(false);
      setRenameData({ oldName: '', newName: '' });
    } catch (err) {
      handleError(err, 'Failed to rename file');
    }
  };

  const handleFileDelete = async (targetFiles: string | string[], context: DirectoryContext | null = directoryContext) => {
    const fileList = Array.isArray(targetFiles) ? targetFiles : [targetFiles];
    if (!context || directoryContextRef.current !== context || fileList.length === 0) return;

    try {
      unwrapApiResponse(
        await apiClient.POST('/api/server/{id}/files/delete', {
          params: { path: { id: context.serverId } },
          body: { root: context.path, files: fileList },
        }),
        'Failed to delete files'
      );
      if (directoryContextRef.current !== context) return;

      handleSuccess(fileList.length > 1 ? `${fileList.length} files deleted` : 'File deleted successfully');
      forceFolderSizeRefreshRef.current = true;
      fetchFiles(context.path, context);
    } catch (err) {
      if (directoryContextRef.current === context) handleError(err, 'Failed to delete file(s)');
    }
  };

  const handleArchive = async (targetFiles: string | string[], context: DirectoryContext | null = directoryContext) => {
    const fileList = Array.isArray(targetFiles) ? targetFiles : [targetFiles];
    if (!context || directoryContextRef.current !== context || fileList.length === 0) return;

    try {
      unwrapApiResponse(
        await apiClient.POST('/api/server/{id}/files/compress', {
          params: { path: { id: context.serverId } },
          body: { root: context.path, files: fileList },
        }),
        'Failed to create archive'
      );
      if (directoryContextRef.current !== context) return;

      handleSuccess('Files archived successfully');
      forceFolderSizeRefreshRef.current = true;
      fetchFiles(context.path, context);
    } catch (err) {
      if (directoryContextRef.current === context) handleError(err, 'Failed to archive files');
    }
  };

  const handleUnarchive = async (file: FileItem) => {
    try {
      const normalizedPath = normalizePath(currentPath);
      unwrapApiResponse(
        await apiClient.POST('/api/server/{id}/files/decompress', {
          params: { path: { id } },
          body: { root: normalizedPath, file: file.name },
        }),
        'Failed to unarchive file'
      );

      handleSuccess('File unarchived successfully');
      forceFolderSizeRefreshRef.current = true;
      fetchFiles(normalizedPath, directoryContext);
    } catch (err) {
      handleError(err, 'Failed to unarchive file');
    }
  };

  const downloadFile = async (file: FileItem) => {
    try {
      const filePath = joinFilePath(currentPath, file.name);
      const data = unwrapApiResponse(
        await apiClient.GET('/api/server/{id}/files/download', {
          params: { path: { id }, query: { file: filePath } },
        }),
        'Failed to get download URL'
      ) as { object?: string; attributes?: { url?: string } };

      if (data.object === 'signed_url' && data.attributes?.url) {
        const link = document.createElement('a');
        link.href = data.attributes.url;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        handleSuccess('Download started');
      } else {
        throw new Error('Invalid download URL response');
      }
    } catch (err) {
      handleError(err, 'Failed to download file');
    }
  };

  const handleFileUpload = useCallback(async (filesToUpload: FileList | File[] | null) => {
    if (!filesToUpload) return;
    if (uploadXhrRef.current) {
      toast({
        title: 'Upload in progress',
        description: 'Please wait for the current upload to finish.',
      });
      return;
    }

    const uploadList = Array.isArray(filesToUpload) ? filesToUpload : Array.from(filesToUpload);
    if (uploadList.length === 0) return;

    try {
      setUploadProgress(0);
      setUploadPhase('sending');
      setShowUploadDialog(true); // Show dialog to show progress
      setUploadingFiles(uploadList.map(f => ({ name: f.name, size: f.size })));
      const normalizedPath = normalizePath(currentPath);

      if (uploadList.length > MAX_UPLOAD_FILES) {
        throw new Error(`Too many files selected (${uploadList.length}). Maximum ${MAX_UPLOAD_FILES} files can be uploaded at once.`);
      }

      const oversizedFile = uploadList.find((file) => (file.size || 0) > MAX_FILE_MANAGER_UPLOAD_BYTES);
      if (oversizedFile) {
        throw new Error(`"${oversizedFile.name}" (${formatBytes(oversizedFile.size)}) exceeds the 100 MB per-file web upload limit. Please use SFTP.`);
      }

      const formData = new FormData();
      uploadList.forEach((file) => {
        formData.append('files', file);
      });
      const totalUploadSize = uploadList.reduce((total, file) => total + (file.size || 0), 0);

      if (totalUploadSize > MAX_FILE_MANAGER_UPLOAD_BYTES) {
        throw new Error(`Total upload size is too large for the web file manager (${formatBytes(totalUploadSize)}). Please use SFTP for uploads larger than 100 MB.`);
      }

      const uploadDirectToSkyportProxy = async () => {
        const uploadUrl = `/api/server/${id}/files/upload?directory=${encodeURIComponent(normalizedPath)}`;

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          uploadXhrRef.current = xhr;
          xhr.open('POST', uploadUrl);

          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const progress = Math.round((event.loaded / event.total) * 100);
              setUploadProgress(progress);
            }
          };

          xhr.upload.onload = () => {
            setUploadProgress(100);
            setUploadPhase('transferring');
          };

          xhr.onload = () => {
            if (uploadXhrRef.current === xhr) uploadXhrRef.current = null;
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
              return;
            }

            let serverMessage = '';
            try {
              const parsed = JSON.parse(xhr.responseText || '{}') as { error?: string; message?: string };
              serverMessage = parsed.error || parsed.message || '';
            } catch {
              // Ignore non-JSON response bodies
            }

            const message = xhr.status === 413
              ? `Upload rejected: ${formatBytes(totalUploadSize)} exceeds the 100 MB Skyport file upload limit.`
              : serverMessage || `Upload failed with status: ${xhr.status}`;
            reject(new Error(message));
          };

          xhr.onerror = () => {
            if (uploadXhrRef.current === xhr) uploadXhrRef.current = null;
            reject(new Error(`Upload failed for ${formatBytes(totalUploadSize)}. Please check your network connection and try again.`));
          };

          xhr.onabort = () => {
            if (uploadXhrRef.current === xhr) uploadXhrRef.current = null;
            const cancelled: CancellableError = new Error('Upload cancelled');
            cancelled.isCancel = true;
            reject(cancelled);
          };

          xhr.send(formData);
        });
      };

      await uploadDirectToSkyportProxy();

      handleSuccess(`${uploadList.length} file(s) uploaded successfully`);
      forceFolderSizeRefreshRef.current = true;
      fetchFiles(normalizedPath, directoryContext);
      setShowUploadDialog(false);
      setUploadProgress(0);
      setUploadingFiles([]);
    } catch (err) {
      const cancellable = err as CancellableError | undefined;
      if (!cancellable?.isCancel) {
        handleError(err);
      }
      setUploadProgress(0);
      setShowUploadDialog(false);
      setUploadingFiles([]);
    }
  }, [currentPath, directoryContext, normalizePath, id, handleSuccess, fetchFiles, handleError]);

  // Navigation
  const handleNavigateToPath = useCallback((path: string) => {
    if (isEditorDirty) {
      if (window.confirm('You have unsaved changes. Are you sure you want to navigate away?')) {
        setSelectedFile(null);
        setEditorContent('');
        setIsEditorDirty(false);
        fetchFiles(path);
      }
    } else {
      fetchFiles(path);
    }
  }, [isEditorDirty, fetchFiles]);

  const handleNavigateUp = useCallback(() => {
    if (currentPath === '/') return;
    const parentPath = currentPath.split('/').slice(0, -2).join('/') || '/';
    handleNavigateToPath(parentPath);
  }, [currentPath, handleNavigateToPath]);

  // Initial load
  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's' && selectedFile) {
        e.preventDefault();
        handleFileSave();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedFile, handleFileSave]);

  // Filtered files
  const filteredFiles = useMemo(() => {
    if (!searchQuery) return files;
    return files.filter(file =>
      file.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [files, searchQuery]);

  // Drag and Drop Handlers
  const onDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }, []);

  const onDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length > 0) {
      handleFileUpload(droppedFiles);
    }
  }, [handleFileUpload]);

  // Render Helpers
  const renderFileActions = (file: FileItem) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        {file.is_file && (
          <>
            <DropdownMenuItem onClick={() => handleFileView(file)}>
              <FileText className="mr-2 h-4 w-4" /> View/Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => downloadFile(file)}>
              <Download className="mr-2 h-4 w-4" /> Download
            </DropdownMenuItem>
            {file.name.match(/\.(zip|tar|gz|rar|7z)$/i) ? (
              <DropdownMenuItem onClick={() => handleUnarchive(file)}>
                <Archive className="mr-2 h-4 w-4" /> Extract
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => handleArchive(file.name)}>
                <Archive className="mr-2 h-4 w-4" /> Archive
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => {
          setRenameData({ oldName: file.name, newName: file.name });
          setShowRenameDialog(true);
        }}>
          <Edit2 className="mr-2 h-4 w-4" /> Rename
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => handleFileDelete(file.name)}
        >
          <Trash2 className="mr-2 h-4 w-4" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Empty State Component
  const EmptyState = ({ isSearch }: { isSearch: boolean }) => (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-16 px-4"
    >
      <div className="relative mb-6">
        <div className="w-24 h-24 rounded-full bg-neutral-800/50 flex items-center justify-center">
          {isSearch ? (
            <Search className="h-10 w-10 text-neutral-500" />
          ) : (
            <FolderOpen className="h-10 w-10 text-neutral-500" />
          )}
        </div>
        {!isSearch && (
          <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
            <Plus className="h-4 w-4 text-primary-foreground" />
          </div>
        )}
      </div>
      <h3 className="text-lg font-semibold text-neutral-200 mb-2">
        {isSearch ? 'No matching files found' : 'This folder is empty'}
      </h3>
      <p className="text-sm text-neutral-500 text-center max-w-sm mb-6">
        {isSearch
          ? 'Try adjusting your search query or navigate to a different folder'
          : 'Upload files or create folders to get started. You can also drag and drop files here.'
        }
      </p>
      {!isSearch && (
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => { setNewItemType('file'); setShowNewDialog(true); }}>
            <FilePlus className="mr-2 h-4 w-4" />
            New File
          </Button>
          <Button variant="outline" onClick={() => { setNewItemType('folder'); setShowNewDialog(true); }}>
            <Folder className="mr-2 h-4 w-4" />
            New Folder
          </Button>
        </div>
      )}
    </motion.div>
  );

  // Loading State Component
  const LoadingState = () => (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center justify-center py-16 px-4"
    >
      <div className="w-16 h-16 rounded-full bg-neutral-800/50 flex items-center justify-center mb-4">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
      <p className="text-sm text-neutral-500">Loading files...</p>
    </motion.div>
  );

  return (
    <TooltipProvider delayDuration={300}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: drag-and-drop container needs drag event handlers */}
      <div
        className="min-h-screen p-4 md:p-6 flex flex-col space-y-4 relative"
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {/* Drag Overlay */}
        <AnimatePresence>
          {isDragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 bg-background/90 backdrop-blur-md border-2 border-dashed border-primary rounded-lg flex flex-col items-center justify-center pointer-events-none"
            >
              <div className="relative">
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                >
                  <UploadCloud className="h-20 w-20 text-primary" />
                </motion.div>
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2 }}
                  className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-primary flex items-center justify-center"
                >
                  <Plus className="h-4 w-4 text-primary-foreground" />
                </motion.div>
              </div>
              <h2 className="text-2xl font-bold mt-6 text-neutral-200">Drop files to upload</h2>
              <p className="text-sm text-neutral-500 mt-2">Release to add files to {currentPath === '/' ? 'root' : currentPath}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header Section - Improved with richer command bar */}
        <div className="flex flex-col gap-4">
          {/* Title and Stats Row */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">File Manager</h1>
                <div className="flex items-center gap-3 text-sm text-neutral-500">
                  <span className="flex items-center gap-1">
                    <Folder className="h-3 w-3" />
                    {folderStats.folders} folders
                  </span>
                  <span className="flex items-center gap-1">
                    <File className="h-3 w-3" />
                    {folderStats.fileCount} files
                  </span>
                  {folderStats.totalSize > 0 && (
                    <span className="flex items-center gap-1">
                      <HardDrive className="h-3 w-3" />
                      {formatBytes(folderStats.totalSize)} total
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => fetchFiles(currentPath)}
                    disabled={isLoading}
                    className="h-9 w-9"
                  >
                    <RefreshCcw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Refresh</TooltipContent>
              </Tooltip>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button className="h-9">
                    <Plus className="mr-2 h-4 w-4" /> New
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => { setNewItemType('file'); setShowNewDialog(true); }}>
                    <FilePlus className="mr-2 h-4 w-4" /> New File
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { setNewItemType('folder'); setShowNewDialog(true); }}>
                    <Folder className="mr-2 h-4 w-4" /> New Folder
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" className="h-9" onClick={() => setShowUploadDialog(true)}>
                    <UploadCloud className="mr-2 h-4 w-4" /> Upload
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Upload files to current folder</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Path Navigation Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 bg-neutral-900/50 rounded-lg border border-neutral-800/50">
            {/* Navigate Up Button */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleNavigateUp}
                  disabled={currentPath === '/'}
                  className="h-8 w-8 shrink-0"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Go to parent folder</TooltipContent>
            </Tooltip>

            {/* Breadcrumb Path */}
            <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto scrollbar-thin">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 shrink-0 text-neutral-400 hover:text-primary"
                    onClick={() => handleNavigateToPath('/')}
                  >
                    <Home className="h-3 w-3 mr-1" />
                    root
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Go to root</TooltipContent>
              </Tooltip>

              {breadcrumbs.slice(1).map((crumb, index) => (
                <React.Fragment key={`crumb-${index}-${crumb}`}>
                  <ChevronRight className="h-3 w-3 text-neutral-600 shrink-0" />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 shrink-0 text-neutral-400 hover:text-primary"
                        onClick={() => {
                          const path = normalizePath(`/${breadcrumbs.slice(1, index + 2).join('/')}`);
                          handleNavigateToPath(path);
                        }}
                      >
                        {crumb}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Navigate to /{breadcrumbs.slice(1, index + 2).join('/')}</TooltipContent>
                  </Tooltip>
                </React.Fragment>
              ))}
            </div>

            {/* Search and View Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-full sm:w-48">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-neutral-500" />
                <Input
                  placeholder="Search files..."
                  className="pl-8 h-8 bg-neutral-800/50 border-neutral-700"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="flex items-center border rounded-md bg-neutral-800/50 border-neutral-700">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                      size="icon"
                      onClick={() => setViewMode('list')}
                      className="h-8 w-8 rounded-r-none"
                    >
                      <ListIcon className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>List view</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                      size="icon"
                      onClick={() => setViewMode('grid')}
                      className="h-8 w-8 rounded-l-none"
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Grid view</TooltipContent>
                </Tooltip>
              </div>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <Alert variant="destructive" className="animate-in slide-in-from-top-2">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Main Content Area */}
        <Card className="flex-1 flex flex-col min-h-0 border-neutral-800/50">
          <CardContent className="p-0 flex-1 flex flex-col min-h-0">
            <ScrollArea className="flex-1 h-full">
              <AnimatePresence mode="wait">
                {isLoading && files.length === 0 ? (
                  <LoadingState />
                ) : viewMode === 'list' ? (
                  <motion.div
                    key="list"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                  >
                    {filteredFiles.length === 0 ? (
                      <EmptyState isSearch={!!searchQuery} />
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent border-neutral-800/50">
                              <TableHead className="w-12">
                                <Checkbox
                                  checked={filteredFiles.length > 0 && selectedFiles.length === filteredFiles.length}
                                  onCheckedChange={(checked) => {
                                    setSelectedFiles(checked ? filteredFiles.map(f => f.name) : []);
                                  }}
                                />
                              </TableHead>
                              <TableHead>Name</TableHead>
                              <TableHead className="hidden md:table-cell w-28">Size</TableHead>
                              <TableHead className="hidden md:table-cell w-48">Modified</TableHead>
                              <TableHead className="hidden lg:table-cell w-40 pr-6">Permissions</TableHead>
                              <TableHead className="w-[50px]"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredFiles.map((file) => (
                              <TableRow
                                key={file.name}
                                className={`group border-neutral-800/30 hover:bg-neutral-800/30 cursor-pointer ${selectedFiles.includes(file.name) ? 'bg-primary/5' : ''}`}
                                onClick={() => {
                                  setSelectedFiles(prev =>
                                    prev.includes(file.name)
                                      ? prev.filter(f => f !== file.name)
                                      : [...prev, file.name]
                                  );
                                }}
                              >
                                <TableCell>
                                  <span className="inline-flex items-center justify-center p-2 -m-2 cursor-pointer touch-manipulation">
                                    <Checkbox
                                      checked={selectedFiles.includes(file.name)}
                                      onCheckedChange={(checked) => {
                                        setSelectedFiles(prev => checked
                                          ? [...prev, file.name]
                                          : prev.filter(f => f !== file.name)
                                        );
                                      }}
                                    />
                                  </span>
                                </TableCell>
                                <TableCell>
                                  <button
                                    type="button"
                                    className="flex items-center gap-3 cursor-pointer select-none w-full text-left"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (file.is_file) handleFileView(file);
                                      else handleNavigateToPath(joinPaths(currentPath, file.name));
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        if (file.is_file) handleFileView(file);
                                        else handleNavigateToPath(joinPaths(currentPath, file.name));
                                      }
                                    }}
                                  >
                                    <div className="p-1.5 rounded-lg bg-neutral-800/50 group-hover:bg-neutral-700/50 transition-colors">
                                      {getFileIcon(file, "h-4 w-4")}
                                    </div>
                                    <div className="flex flex-col">
                                      <span className="font-medium text-neutral-200 group-hover:text-primary transition-colors">
                                        {file.name}
                                      </span>
                                      <span className="text-xs text-neutral-500 md:hidden">
                                        {getDisplayedSize(file)}
                                      </span>
                                    </div>
                                  </button>
                                </TableCell>
                                <TableCell className="hidden md:table-cell text-neutral-400">
                                  <span className="text-sm">{getDisplayedSize(file)}</span>
                                </TableCell>
                                <TableCell className="hidden md:table-cell text-neutral-400 pr-6">
                                  <span className="text-sm">{formatDate(file.modified_at, { locale: 'en-US', format: { dateStyle: 'medium', timeStyle: 'short' } })}</span>
                                </TableCell>
                                <TableCell className="hidden lg:table-cell pr-6">
                                  <code className="text-xs bg-neutral-800/70 px-2.5 py-1.5 rounded font-mono text-neutral-400 whitespace-nowrap">
                                    {file.mode}
                                  </code>
                                </TableCell>
                                <TableCell>
                                  {renderFileActions(file)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="grid"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3"
                  >
                    {filteredFiles.length === 0 ? (
                      <div className="col-span-full">
                        <EmptyState isSearch={!!searchQuery} />
                      </div>
                    ) : (
                      filteredFiles.map((file) => (
                        <Card
                          key={file.name}
                          className={`
                            group cursor-pointer transition-all hover:shadow-lg hover:border-primary/40 bg-neutral-900/30 border-neutral-800/30
                            ${selectedFiles.includes(file.name) ? 'border-primary bg-primary/5' : ''}
                          `}
                          onClick={() => {
                            if (file.is_file) handleFileView(file);
                            else handleNavigateToPath(joinPaths(currentPath, file.name));
                          }}
                        >
                          <CardContent className="p-3 flex flex-col items-center text-center gap-2">
                            <div className="w-full flex justify-between items-start">
                              <span className="inline-flex items-center justify-center p-2 -m-2 cursor-pointer touch-manipulation" onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  checked={selectedFiles.includes(file.name)}
                                  onCheckedChange={(checked) => {
                                    setSelectedFiles(prev => checked
                                      ? [...prev, file.name]
                                      : prev.filter(f => f !== file.name)
                                    );
                                  }}
                                  className="h-4 w-4"
                                />
                              </span>
                              <div className="-mr-2 -mt-1">
                                {renderFileActions(file)}
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-neutral-800/50 group-hover:bg-neutral-700/50 transition-colors">
                              {getFileIcon(file, "h-8 w-8")}
                            </div>
                            <div className="space-y-0.5 w-full">
                              <p className="font-medium text-sm text-neutral-200 truncate w-full" title={file.name}>
                                {file.name}
                              </p>
                                <p className="text-xs text-neutral-500">
                                  {getDisplayedSize(file)}
                                </p>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Bulk Actions Floating Bar */}
        <AnimatePresence>
          {selectedFiles.length > 0 && (
            <motion.div
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 100, opacity: 0 }}
              className="fixed bottom-4 sm:bottom-6 left-4 sm:left-1/2 right-4 sm:right-auto z-40 sm:transform sm:-translate-x-1/2 pb-[env(safe-area-inset-bottom,8px)] sm:pb-0"
            >
              <Card className="shadow-xl border-primary/20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 rounded-lg">
                <CardContent className="flex items-center justify-between sm:justify-start gap-1 sm:gap-2 p-2 sm:p-3">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" />
                    </div>
                    <span className="text-xs sm:text-sm font-medium whitespace-nowrap">
                      {selectedFiles.length} selected
                    </span>
                  </div>

                  <Separator orientation="vertical" className="h-5 sm:h-6 shrink-0" />

                  <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleArchive(selectedFiles, selection.context)}
                          className="h-8 sm:h-8 px-2 sm:px-3"
                        >
                          <Archive className="h-3.5 w-3.5 sm:h-4 sm:w-4 sm:mr-1.5" />
                          <span className="hidden sm:inline">Archive</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Create a zip archive of selected files</TooltipContent>
                    </Tooltip>

                    <ConfirmDialog
                      title="Delete Files"
                      description={`Are you sure you want to delete ${selectedFiles.length} file(s)? This action cannot be undone.`}
                      confirmText="Delete"
                      variant="destructive"
                      onConfirm={() => handleFileDelete(selectedFiles, selection.context)}
                      trigger={
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 sm:h-8 px-2 sm:px-3 text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 sm:mr-1.5" />
                          <span className="hidden sm:inline">Delete</span>
                        </Button>
                      }
                    />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setSelectedFiles([])}
                          className="h-8 w-8 sm:h-8 sm:w-8"
                        >
                          <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Clear selection</TooltipContent>
                    </Tooltip>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dialogs */}
        <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                Create New {newItemType === 'folder' ? 'Folder' : 'File'}
              </DialogTitle>
              <DialogDescription>
                Enter a name for the new {newItemType}. It will be created in the current directory.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder={newItemType === 'folder' ? 'New Folder' : 'file.txt'}
                  onKeyDown={(e) => e.key === 'Enter' && handleNewItem()}
                  className="font-mono"
                  autoFocus
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowNewDialog(false)}>Cancel</Button>
              <Button onClick={handleNewItem} disabled={!newItemName.trim()}>
                Create
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={showUploadDialog}
          onOpenChange={(open) => {
            if (!open && uploadXhrRef.current) {
              uploadXhrRef.current.abort();
              uploadXhrRef.current = null;
            }
            setShowUploadDialog(open);
          }}
        >
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UploadCloud className="h-5 w-5 text-primary" />
                Upload Files
              </DialogTitle>
              <DialogDescription>
                Drag and drop or select file(s) to upload to {currentPath === '/' ? 'root' : currentPath}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <button
                type="button"
                className="border-2 border-dashed border-neutral-700 rounded-xl p-12 text-center cursor-pointer hover:border-primary hover:bg-neutral-800/30 transition-all group"
                onClick={() => document.getElementById('file-upload-dialog')?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    document.getElementById('file-upload-dialog')?.click();
                  }
                }}
                aria-label="Upload files by clicking or pressing Enter"
              >
                <div className="flex flex-col items-center gap-3">
                  <div className="p-4 rounded-full bg-neutral-800/50 group-hover:bg-primary/10 transition-colors">
                    <UploadCloud className="h-10 w-10 text-neutral-500 group-hover:text-primary transition-colors" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-neutral-300">Click to browse</p>
                    <p className="text-xs text-neutral-500 mt-1">or drag and drop files here</p>
                  </div>
                </div>
                <input
                  id="file-upload-dialog"
                  type="file"
                  className="hidden"
                  multiple
                  onChange={(e) => handleFileUpload(e.target.files)}
                />
              </button>
              {uploadingFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-400">
                      {uploadPhase === 'transferring' ? 'Transferring to server...' : 'Uploading...'}
                    </span>
                    <span className="text-neutral-400">
                      {uploadPhase === 'transferring' ? 'Almost done' : `${uploadProgress}%`}
                    </span>
                  </div>
                  {uploadingFiles.length === 1 && uploadingFiles[0] ? (
                    <div className="text-sm text-neutral-300 font-mono bg-neutral-800/50 rounded px-3 py-2 truncate">
                      {uploadingFiles[0].name} ({formatBytes(uploadingFiles[0].size)})
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-sm text-neutral-300 bg-neutral-800/50 rounded px-3 py-2">
                        <span className="font-medium">{uploadingFiles.length} files</span>
                        <span className="text-neutral-400"> ({formatBytes(uploadingFiles.reduce((t, f) => t + f.size, 0))} total)</span>
                      </div>
                      <ScrollArea className="h-24 rounded-md bg-neutral-800/30 border border-neutral-700/50">
                        <div className="p-2 space-y-1">
                          {uploadingFiles.map((file, index) => (
                            <div key={`${file.name}-${file.size}-${index}`} className="flex justify-between text-xs font-mono text-neutral-300 px-2">
                              <span className="truncate max-w-[280px]" title={file.name}>{file.name}</span>
                              <span className="text-neutral-400 ml-2 shrink-0">{formatBytes(file.size)}</span>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </div>
                  )}
                  <Progress
                    value={uploadProgress}
                    className={`w-full h-2 ${uploadPhase === 'transferring' ? 'animate-pulse' : ''}`}
                  />
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={showRenameDialog} onOpenChange={setShowRenameDialog}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-yellow-500" />
                Rename Item
              </DialogTitle>
              <DialogDescription>
                Enter a new name for "{renameData.oldName}"
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="newName">New name</Label>
                <Input
                  id="newName"
                  value={renameData.newName}
                  onChange={(e) => setRenameData({ ...renameData, newName: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && handleFileRename()}
                  className="font-mono"
                  autoFocus
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowRenameDialog(false)}>Cancel</Button>
              <Button onClick={handleFileRename} disabled={!renameData.newName.trim() || renameData.newName === renameData.oldName}>
                Rename
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showArchiveDialog} onOpenChange={setShowArchiveDialog}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Archive className="h-5 w-5 text-yellow-500" />
                Create Archive
              </DialogTitle>
              <DialogDescription>
                {selectedFiles.length} file(s) will be archived into a zip file
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <div className="p-4 bg-neutral-800/50 rounded-lg">
                <div className="flex items-center gap-2 text-sm text-neutral-400">
                  <Archive className="h-4 w-4" />
                  <span>{selectedFiles.length} selected</span>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowArchiveDialog(false)}>Cancel</Button>
              <Button onClick={() => handleArchive(selectedFiles, selection.context)}>
                <Archive className="mr-2 h-4 w-4" />
                Create Archive
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Editor Dialog - Enhanced with workspace framing */}
        <Dialog
          open={selectedFile !== null}
          onOpenChange={(open) => {
            if (!open && isEditorDirty) {
              if (window.confirm('You have unsaved changes. Close anyway?')) {
                setSelectedFile(null);
                setEditorContent('');
                setIsEditorDirty(false);
              }
            } else if (!open) {
              setSelectedFile(null);
              setEditorContent('');
            }
          }}
        >
          <DialogContent className={`flex flex-col p-0 gap-0 overflow-hidden bg-[#1e1e1e] border-neutral-800 [&>button]:hidden ${editorSize === 'large' ? 'w-[95vw] !max-w-[95vw] h-[90vh]' : 'w-[80vw] !max-w-5xl h-[60vh]'}`}>
            {/* Editor Header - Workspace Frame */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-700 bg-[#252526]">
              <div className="flex items-center gap-3">
                {/* File Icon & Name */}
                <div className="flex items-center gap-2">
                  {getFileIcon(selectedFile || {}, "h-5 w-5")}
                  <span className="font-medium text-white text-sm">{selectedFile?.name}</span>
                </div>

                {/* Unsaved Indicator */}
                {isEditorDirty && (
                  <Badge variant="outline" className="text-yellow-400 border-yellow-400/30 bg-yellow-400/10 text-xs">
                    <Pencil className="h-3 w-3 mr-1" />
                    Unsaved
                  </Badge>
                )}

                {/* File Path */}
                <div className="hidden md:flex items-center gap-2 ml-2 pl-3 border-l border-neutral-700">
                  <span className="text-xs text-neutral-500 font-mono">{currentPath}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Language Badge */}
                <Badge variant="secondary" className="hidden sm:flex bg-neutral-800 text-neutral-400 text-xs">
                  {editorLanguage}
                </Badge>

                {/* Size Toggle Button */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditorSize(prev => prev === 'large' ? 'normal' : 'large')}
                      className="text-neutral-400 hover:text-white hover:bg-white/10 h-8 w-8"
                    >
                      {editorSize === 'large' ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {editorSize === 'large' ? 'Switch to normal size' : 'Switch to large size'}
                  </TooltipContent>
                </Tooltip>

                {/* Save Button */}
                <Button
                  variant={isEditorDirty ? "default" : "outline"}
                  size="sm"
                  onClick={handleFileSave}
                  disabled={!isEditorDirty || isSaving}
                  className={isEditorDirty ? "bg-white text-black hover:bg-white/90" : "bg-transparent text-neutral-300 hover:bg-neutral-700"}
                >
                  {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                  Save
                </Button>

                {/* Close Button */}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (isEditorDirty) {
                      if (window.confirm('You have unsaved changes. Close anyway?')) {
                        setSelectedFile(null);
                        setEditorContent('');
                        setIsEditorDirty(false);
                      }
                    } else {
                      setSelectedFile(null);
                      setEditorContent('');
                    }
                  }}
                  className="text-neutral-400 hover:text-white hover:bg-white/10 h-8 w-8"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Editor Status Bar */}
            <div className="flex items-center justify-between px-4 py-1.5 border-b border-neutral-800 bg-[#252526] text-xs text-neutral-500">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-green-500"></span>
                  Ready
                </span>
                <span>UTF-8</span>
              </div>
              <div className="flex items-center gap-4">
                <span>Ln 1, Col 1</span>
                <span className="capitalize">{editorLanguage}</span>
              </div>
            </div>

            {/* Editor Content */}
            <div className="flex-1 min-h-0">
              <Editor
                height="100%"
                language={editorLanguage}
                value={editorContent}
                onChange={(value) => {
                  setEditorContent(value || '');
                  setIsEditorDirty(true);
                }}
                theme="vs-dark"
                options={{
                  minimap: { enabled: true },
                  fontSize: 14,
                  lineNumbers: 'on',
                  wordWrap: 'on',
                  automaticLayout: true,
                  padding: { top: 16, bottom: 16 },
                  fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                  fontLigatures: true,
                  scrollBeyondLastLine: false,
                  renderLineHighlight: 'all',
                  cursorBlinking: 'smooth',
                  smoothScrolling: true,
                }}
                loading={
                  <div className="flex items-center justify-center h-full bg-[#1e1e1e]">
                    <div className="flex items-center gap-3">
                      <Loader2 className="h-6 w-6 animate-spin text-neutral-500" />
                      <span className="text-neutral-500">Loading editor...</span>
                    </div>
                  </div>
                }
              />
            </div>
          </DialogContent>
        </Dialog>

        {/* Loading Overlay */}
        {isLoading && files.length > 0 && (
          <div className="fixed inset-0 bg-background/30 backdrop-blur-[2px] flex items-center justify-center z-50 pointer-events-none">
            <div className="flex items-center gap-3 bg-background border border-neutral-800 px-4 py-3 rounded-lg shadow-xl">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span className="text-sm font-medium">Loading...</span>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
};

export default FileManagerPage;
