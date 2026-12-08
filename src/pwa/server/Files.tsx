import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Check,
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  File,
  FileArchive,
  FilePlus,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  KeyRound,
  Pencil,
  Plus,
  Ruler,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { resolveErrorDetails } from '@/lib/errorCatalog';
import { formatBytes, formatRelative } from '../data';
import { useAction } from '../hooks';
import { haptic } from '../haptics';
import { Screen } from '../nav/Screen';
import { ActionSheet, ConfirmSheet, PromptSheet, type SheetAction } from '../nav/Sheet';
import { BarButton, EmptyPanel, RowAction, Section, SkeletonPanel } from '../ui';
import {
  chmodFiles,
  compressFiles,
  copyFile,
  createFile,
  createFolder,
  decompressFile,
  deleteFiles,
  downloadUrl,
  folderSize,
  joinPath,
  listFiles,
  moveFiles,
  parentPath,
  renameFile,
  uploadFiles,
  type FileEntry,
} from './api';
import { serverKey, useServerId } from './shared';

const ARCHIVE = /\.(zip|tar|tar\.gz|tgz|gz|rar|7z)$/i;
const EDITABLE =
  /\.(txt|log|json|ya?ml|toml|properties|cfg|conf|config|ini|env|md|xml|html?|css|s?js|mjs|cjs|ts|tsx|jsx|py|lua|sh|bat|cmd|ps1|java|kt|php|rb|go|rs|c|cpp|h|sql|csv|lang|mcmeta|sk|secret|gitignore|dockerignore)$/i;

export function isEditable(name: string): boolean {
  return EDITABLE.test(name) || !name.includes('.') || name.startsWith('.');
}

const NAME_RULE = (value: string) => (/[\\/]/.test(value) ? 'Names cannot contain / or \\' : null);
const MODE_RULE = (value: string) => (/^0?[0-7]{3}$/.test(value) ? null : 'Use an octal mode such as 644 or 755');
const MAX_UPLOAD = 100 * 1024 * 1024;

type Prompt =
  | { kind: 'new-file' | 'new-folder' }
  | { kind: 'rename'; entry: FileEntry }
  | { kind: 'move'; paths: string[] }
  | { kind: 'chmod'; paths: string[]; mode: string };

function crumbs(path: string): string {
  return path === '/' ? 'Root folder' : path;
}

export function ServerFiles() {
  const id = useServerId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const dir = params.get('path') || '/';
  const key = serverKey(id, 'files', dir);

  const { data, isError } = useQuery({ queryKey: key, queryFn: () => listFiles(id, dir) });

  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menuFor, setMenuFor] = useState<FileEntry | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [toDelete, setToDelete] = useState<string[] | null>(null);
  const [upload, setUpload] = useState<{ progress: number; count: number; controller: AbortController } | null>(null);
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: serverKey(id, 'files') });
  const opts = { invalidate: [serverKey(id, 'files')] };

  const remove = useAction((names: string[]) => deleteFiles(id, dir, names), {
    ...opts,
    success: (_, names) => (names.length === 1 ? 'Deleted' : `${names.length} items deleted`),
    error: 'Failed to delete',
    onSuccess: () => exitSelection(),
  });
  const compress = useAction((names: string[]) => compressFiles(id, dir, names), {
    ...opts,
    success: 'Archive created',
    error: 'Failed to compress',
    onSuccess: () => exitSelection(),
  });
  const extract = useAction((name: string) => decompressFile(id, dir, name), { ...opts, success: 'Archive extracted', error: 'Failed to extract' });
  const duplicate = useAction((path: string) => copyFile(id, path), { ...opts, success: 'Copy created', error: 'Failed to copy' });

  const exitSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  const toggle = (name: string) => {
    haptic();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const open = (entry: FileEntry) => {
    if (selecting) return toggle(entry.name);
    if (!entry.isFile) return navigate(`/server/${encodeURIComponent(id)}/files?path=${encodeURIComponent(entry.path)}`);
    if (isEditable(entry.name)) return navigate(`/server/${encodeURIComponent(id)}/edit?file=${encodeURIComponent(entry.path)}`);
    setMenuFor(entry);
  };

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    const tooBig = files.find((f) => f.size > MAX_UPLOAD);
    if (tooBig) {
      toast.error(`${tooBig.name} is larger than 100 MB`);
      return;
    }
    const controller = new AbortController();
    setUpload({ progress: 0, count: files.length, controller });
    try {
      await uploadFiles(id, dir, files, (progress) => setUpload((u) => (u ? { ...u, progress } : u)), controller.signal);
      haptic('success');
      toast.success(files.length === 1 ? `${files[0].name} uploaded` : `${files.length} files uploaded`);
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(resolveErrorDetails(error, 'Upload failed').message);
      }
    } finally {
      setUpload(null);
      void refresh();
    }
  };

  const entryActions = (entry: FileEntry): SheetAction[] => {
    const actions: SheetAction[] = [];
    if (entry.isFile && isEditable(entry.name)) {
      actions.push({ label: 'Edit', icon: <Pencil size={16} />, onSelect: () => open(entry) });
    }
    if (entry.isFile) {
      actions.push({ label: 'Download', icon: <Download size={16} />, onSelect: () => window.open(downloadUrl(id, entry.path), '_blank') });
    }
    if (entry.isFile && ARCHIVE.test(entry.name)) {
      actions.push({ label: 'Extract here', icon: <FileArchive size={16} />, onSelect: () => extract.mutate(entry.name) });
    }
    actions.push({ label: 'Rename', icon: <Pencil size={16} />, onSelect: () => setPrompt({ kind: 'rename', entry }) });
    actions.push({ label: 'Move', icon: <FolderInput size={16} />, onSelect: () => setPrompt({ kind: 'move', paths: [entry.path] }) });
    if (entry.isFile) {
      actions.push({ label: 'Duplicate', icon: <Copy size={16} />, onSelect: () => duplicate.mutate(entry.path) });
    }
    actions.push({ label: 'Compress (.zip)', icon: <Archive size={16} />, onSelect: () => compress.mutate([entry.name]) });
    actions.push({
      label: 'Permissions',
      icon: <KeyRound size={16} />,
      onSelect: () => setPrompt({ kind: 'chmod', paths: [entry.path], mode: entry.mode || (entry.isFile ? '644' : '755') }),
    });
    if (!entry.isFile) {
      actions.push({
        label: 'Calculate size',
        icon: <Ruler size={16} />,
        onSelect: () => {
          void folderSize(id, entry.path).then((size) => setSizes((s) => ({ ...s, [entry.path]: size })));
        },
      });
    }
    actions.push({ label: 'Delete', icon: <Trash2 size={16} />, destructive: true, onSelect: () => setToDelete([entry.name]) });
    return actions;
  };

  const selectedNames = useMemo(() => Array.from(selected), [selected]);
  const selectedPaths = selectedNames.map((n) => joinPath(dir, n));
  const folderName = dir === '/' ? 'Files' : dir.split('/').filter(Boolean).pop() ?? 'Files';

  const promptConfig = (() => {
    if (!prompt) return null;
    switch (prompt.kind) {
      case 'new-file':
        return {
          title: 'New file',
          label: 'File name',
          initial: '',
          placeholder: 'server.properties',
          confirm: 'Create',
          validate: NAME_RULE,
          run: async (value: string) => {
            await createFile(id, dir, value);
            navigate(`/server/${encodeURIComponent(id)}/edit?file=${encodeURIComponent(joinPath(dir, value))}`);
          },
        };
      case 'new-folder':
        return { title: 'New folder', label: 'Folder name', initial: '', placeholder: 'plugins', confirm: 'Create', validate: NAME_RULE, run: (value: string) => createFolder(id, dir, value) };
      case 'rename':
        return {
          title: `Rename ${prompt.entry.isFile ? 'file' : 'folder'}`,
          label: 'New name',
          initial: prompt.entry.name,
          placeholder: undefined,
          confirm: 'Rename',
          validate: NAME_RULE,
          run: (value: string) => renameFile(id, dir, prompt.entry.name, value),
        };
      case 'move':
        return {
          title: `Move ${prompt.paths.length === 1 ? 'item' : `${prompt.paths.length} items`}`,
          label: 'Destination folder',
          initial: dir,
          placeholder: '/plugins',
          confirm: 'Move',
          validate: (value: string) => (value.startsWith('/') ? null : 'Start with / (e.g. /plugins)'),
          run: (value: string) => moveFiles(id, prompt.paths, value),
        };
      case 'chmod':
        return {
          title: 'Permissions',
          label: 'Mode',
          initial: prompt.mode,
          placeholder: '644',
          confirm: 'Apply',
          validate: MODE_RULE,
          run: (value: string) => chmodFiles(id, prompt.paths, value),
        };
    }
  })();

  const runPrompt = useAction((value: string) => (promptConfig ? promptConfig.run(value) : Promise.resolve()), {
    ...opts,
    success: 'Done',
    error: 'The action failed',
    onSuccess: () => exitSelection(),
  });

  return (
    <Screen
      title={folderName}
      subtitle={crumbs(dir)}
      back={dir === '/' ? `/server/${encodeURIComponent(id)}` : `/server/${encodeURIComponent(id)}/files?path=${encodeURIComponent(parentPath(dir))}`}
      actions={
        selecting ? (
          <button className="app-navbar-text" onClick={exitSelection}>
            Done
          </button>
        ) : (
          <>
            <button className="app-navbar-text" onClick={() => setSelecting(true)} disabled={!data?.length}>
              Select
            </button>
            <BarButton label="Add" onClick={() => setAddOpen(true)}>
              <Plus size={21} />
            </BarButton>
          </>
        )
      }
    >
      <input ref={fileInput} type="file" multiple hidden onChange={onPick} />

      {upload && (
        <div className="app-banner app-appear">
          <Upload size={16} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>
              Uploading {upload.count === 1 ? '1 file' : `${upload.count} files`} · {Math.round(upload.progress * 100)}%
            </div>
            <div className="app-bar">
              <div className="app-bar-fill" style={{ transform: `scaleX(${upload.progress})` }} />
            </div>
          </div>
          <button className="app-navbar-text" onClick={() => upload.controller.abort()}>
            Cancel
          </button>
        </div>
      )}

      <Section>
        {!data ? (
          isError ? <EmptyPanel title="Couldn't open this folder" text="Pull down to try again." /> : <SkeletonPanel rows={6} />
        ) : data.length === 0 ? (
          <EmptyPanel
            title="This folder is empty"
            text="Upload files or create one with the + button."
            action={
              <button className="app-button app-button--outline" onClick={() => fileInput.current?.click()}>
                <Upload size={16} /> Upload files
              </button>
            }
          />
        ) : (
          <div className="app-panel">
            {data.map((entry) => {
              const isSelected = selected.has(entry.name);
              const size = entry.isFile ? formatBytes(entry.size) : sizes[entry.path] !== undefined ? formatBytes(sizes[entry.path]) : null;
              const meta = [size, entry.modifiedAt ? formatRelative(entry.modifiedAt) : null].filter(Boolean).join(' · ');
              const icon = !entry.isFile ? <Folder size={16} /> : ARCHIVE.test(entry.name) ? <FileArchive size={16} /> : isEditable(entry.name) ? <FileText size={16} /> : <File size={16} />;
              const content = (
                <>
                  {selecting ? (
                    <span className={isSelected ? 'app-check app-check--on' : 'app-check'}>{isSelected && <Check size={13} strokeWidth={3} />}</span>
                  ) : (
                    <span className={entry.isFile ? 'app-row-icon' : 'app-row-icon app-row-icon--folder'}>{icon}</span>
                  )}
                  <div className="app-row-main">
                    <div className="app-row-name">{entry.name}</div>
                    {meta && <div className="app-row-meta">{meta}</div>}
                  </div>
                </>
              );
              return selecting || entry.isFile ? (
                <div
                  key={entry.path}
                  role="button"
                  tabIndex={0}
                  className="app-row app-row--press"
                  onClick={() => open(entry)}
                  onKeyDown={(e) => e.key === 'Enter' && open(entry)}
                >
                  {content}
                  {!selecting && (
                    <RowAction label={`Actions for ${entry.name}`} onClick={() => setMenuFor(entry)}>
                      <Ellipsis size={18} />
                    </RowAction>
                  )}
                </div>
              ) : (
                <Link
                  key={entry.path}
                  to={`/server/${encodeURIComponent(id)}/files?path=${encodeURIComponent(entry.path)}`}
                  className="app-row app-row--link"
                >
                  {content}
                  <RowAction label={`Actions for ${entry.name}`} onClick={() => setMenuFor(entry)}>
                    <Ellipsis size={18} />
                  </RowAction>
                  <ChevronRight size={16} className="app-row-chevron" />
                </Link>
              );
            })}
          </div>
        )}
      </Section>

      {selecting && (
        <div className="app-toolbar">
          <span>{selected.size === 0 ? 'Select items' : `${selected.size} selected`}</span>
          <button disabled={selected.size === 0} onClick={() => compress.mutate(selectedNames)} aria-label="Compress">
            <Archive size={20} />
          </button>
          <button disabled={selected.size === 0} onClick={() => setPrompt({ kind: 'move', paths: selectedPaths })} aria-label="Move">
            <FolderInput size={20} />
          </button>
          <button disabled={selected.size === 0} onClick={() => setPrompt({ kind: 'chmod', paths: selectedPaths, mode: '644' })} aria-label="Permissions">
            <KeyRound size={20} />
          </button>
          <button className="app-toolbar-danger" disabled={selected.size === 0} onClick={() => setToDelete(selectedNames)} aria-label="Delete">
            <Trash2 size={20} />
          </button>
        </div>
      )}

      <ActionSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add to this folder"
        actions={[
          { label: 'Upload files', icon: <Upload size={16} />, onSelect: () => fileInput.current?.click() },
          { label: 'New file', icon: <FilePlus size={16} />, onSelect: () => setPrompt({ kind: 'new-file' }) },
          { label: 'New folder', icon: <FolderPlus size={16} />, onSelect: () => setPrompt({ kind: 'new-folder' }) },
        ]}
      />

      <ActionSheet open={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor?.name} actions={menuFor ? entryActions(menuFor) : []} />

      <PromptSheet
        open={promptConfig !== null}
        onClose={() => setPrompt(null)}
        title={promptConfig?.title ?? ''}
        label={promptConfig?.label ?? ''}
        initialValue={promptConfig?.initial ?? ''}
        placeholder={promptConfig?.placeholder}
        confirmLabel={promptConfig?.confirm ?? 'OK'}
        validate={promptConfig?.validate}
        onConfirm={(value) => runPrompt.mutateAsync(value)}
      />

      <ConfirmSheet
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title={toDelete?.length === 1 ? `Delete ${toDelete[0]}?` : `Delete ${toDelete?.length ?? 0} items?`}
        message="This can't be undone. Folders are deleted with everything inside them."
        confirmLabel="Delete"
        destructive
        onConfirm={() => (toDelete ? remove.mutateAsync(toDelete) : undefined)}
      />

    </Screen>
  );
}
