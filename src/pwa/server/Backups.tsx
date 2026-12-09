import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Archive, Download, Ellipsis, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { formatBytes } from '../data';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ActionSheet, ConfirmSheet, PromptSheet } from '../nav/Sheet';
import { useIsTopScreen } from '../nav/Stack';
import { BarButton, EmptyPanel, RowAction, Section, SkeletonPanel, Status } from '../ui';
import { backupDownloadUrl, createBackup, deleteBackup, fetchBackups, restoreBackup, type Backup } from './api';
import { formatDate, serverKey, useServerId } from './shared';

const STATUS: Record<Backup['status'], { label: string; tone: 'success' | 'warning' | 'danger' | 'idle' }> = {
  creating: { label: 'Creating', tone: 'warning' },
  restoring: { label: 'Restoring', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
};

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === 'visible');
    const hide = () => setVisible(false);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  return visible;
}

function defaultBackupName(): string {
  return new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ServerBackups() {
  const id = useServerId();
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const key = serverKey(id, 'backups');
  const { data, isError } = useQuery({
    queryKey: key,
    queryFn: () => fetchBackups(id),
    // Follow backups in progress while this screen is visible.
    refetchInterval: (query) =>
      isTop && visible && query.state.data?.items.some((b) => b.status === 'creating' || b.status === 'restoring') ? 4000 : false,
  });
  const [naming, setNaming] = useState(false);
  const [defaultName, setDefaultName] = useState('');
  const [menuFor, setMenuFor] = useState<Backup | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'restore' | 'delete'; backup: Backup } | null>(null);

  const openCreate = () => {
    setDefaultName(defaultBackupName());
    setNaming(true);
  };

  const create = useAction((name: string) => createBackup(id, name), { success: 'Backup started', error: 'Failed to create the backup', invalidate: [key] });
  const restore = useAction((backupId: string) => restoreBackup(id, backupId), { success: 'Restore started', error: 'Failed to restore the backup', invalidate: [key] });
  const remove = useAction((backupId: string) => deleteBackup(id, backupId), { success: 'Backup deleted', error: 'Failed to delete the backup', invalidate: [key] });

  const atLimit = Boolean(data && data.limit > 0 && data.count >= data.limit);

  return (
    <Screen
      title="Backups"
      back={`/server/${encodeURIComponent(id)}`}
      subtitle={data ? (data.limit > 0 ? `${data.count} of ${data.limit} backup slots used` : `${data.count} backups`) : undefined}
      actions={
        !atLimit && data?.limit !== 0 ? (
          <BarButton label="Create backup" onClick={openCreate}>
            <Plus size={21} />
          </BarButton>
        ) : undefined
      }
    >
      <Section>
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load backups" text="Pull down to try again." /> : <SkeletonPanel rows={3} />
        ) : data.limit === 0 ? (
          <EmptyPanel title="Backups aren't available" text="This server's plan doesn't include backup slots." />
        ) : data.items.length === 0 ? (
          <EmptyPanel
            title="No backups yet"
            text="A backup saves all of your server's files so you can restore them later."
            action={
              <button className="app-button app-button--primary" onClick={openCreate}>
                <Plus size={16} /> Create backup
              </button>
            }
          />
        ) : (
          <div className="app-panel">
            {data.items.map((backup) => (
              <div key={backup.id} className="app-row">
                <span className="app-row-icon">
                  <Archive size={16} />
                </span>
                <div className="app-row-main">
                  <div className="app-row-name">{backup.name}</div>
                  <div className="app-row-meta">
                    {[formatDate(backup.createdAt), backup.size ? formatBytes(backup.size) : null].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {backup.status !== 'completed' && <Status info={STATUS[backup.status]} />}
                {backup.status === 'completed' && (
                  <RowAction label={`Actions for ${backup.name}`} onClick={() => setMenuFor(backup)}>
                    <Ellipsis size={18} />
                  </RowAction>
                )}
                {backup.status === 'failed' && (
                  <RowAction label="Delete backup" destructive onClick={() => setConfirm({ kind: 'delete', backup })}>
                    <Trash2 size={16} />
                  </RowAction>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      <PromptSheet
        open={naming}
        onClose={() => setNaming(false)}
        title="Create backup"
        label="Name"
        placeholder="Before updating plugins"
        hint="Optional, helps you find it later"
        initialValue={defaultName}
        confirmLabel="Create backup"
        onConfirm={(name) => create.mutateAsync(name)}
      />

      <ActionSheet
        open={menuFor !== null}
        onClose={() => setMenuFor(null)}
        title={menuFor?.name}
        actions={
          menuFor
            ? [
                { label: 'Download', icon: <Download size={16} />, onSelect: () => window.open(backupDownloadUrl(id, menuFor.id), '_blank') },
                { label: 'Restore', icon: <RotateCcw size={16} />, onSelect: () => setConfirm({ kind: 'restore', backup: menuFor }) },
                { label: 'Delete', icon: <Trash2 size={16} />, destructive: true, onSelect: () => setConfirm({ kind: 'delete', backup: menuFor }) },
              ]
            : []
        }
      />

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm?.kind === 'restore' ? `Restore ${confirm.backup.name}?` : `Delete ${confirm?.backup.name ?? 'backup'}?`}
        message={
          confirm?.kind === 'restore'
            ? 'Current server files may be overwritten by the ones in this backup. The server is stopped while it restores.'
            : "This can't be undone."
        }
        confirmLabel={confirm?.kind === 'restore' ? 'Restore' : 'Delete'}
        destructive
        onConfirm={() =>
          confirm ? (confirm.kind === 'restore' ? restore.mutateAsync(confirm.backup.id) : remove.mutateAsync(confirm.backup.id)) : undefined
        }
      />
    </Screen>
  );
}
