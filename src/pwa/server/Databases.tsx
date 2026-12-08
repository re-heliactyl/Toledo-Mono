import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Database as DatabaseIcon, Ellipsis, KeyRound, LoaderCircle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ActionSheet, ConfirmSheet, Sheet } from '../nav/Sheet';
import { BarButton, copyText, EmptyPanel, Field, RowAction, Section, Select, SkeletonPanel } from '../ui';
import { createDatabase, deleteDatabase, fetchDatabaseHosts, fetchDatabases, rotateDatabasePassword, type Database } from './api';
import { serverKey, useServerDetail, useServerId } from './shared';

export function ServerDatabases() {
  const id = useServerId();
  const key = serverKey(id, 'databases');
  const { data: server } = useServerDetail(id);
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => fetchDatabases(id) });
  const { data: hosts } = useQuery({ queryKey: serverKey(id, 'database-hosts'), queryFn: () => fetchDatabaseHosts(id) });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', remote: '%', host: '' });
  const [menuFor, setMenuFor] = useState<Database | null>(null);
  const [toDelete, setToDelete] = useState<Database | null>(null);

  const available = (hosts ?? []).filter((h) => h.available);
  const hostId = form.host || available[0]?.id || '';
  const limit = server?.featureLimits.databases ?? 0;
  const atLimit = limit > 0 && (data?.length ?? 0) >= limit;
  const nameValid = /^[A-Za-z0-9_]{1,48}$/.test(form.name.trim());

  const create = useAction(() => createDatabase(id, form.name.trim(), form.remote.trim() || '%', hostId), {
    success: 'Database created',
    error: 'Failed to create the database',
    invalidate: [key],
    onSuccess: () => {
      setCreating(false);
      setForm({ name: '', remote: '%', host: '' });
    },
  });
  const rotate = useAction((dbId: string) => rotateDatabasePassword(id, dbId), { success: 'Password rotated', error: 'Failed to rotate the password', invalidate: [key] });
  const remove = useAction((dbId: string) => deleteDatabase(id, dbId), { success: 'Database deleted', error: 'Failed to delete the database', invalidate: [key] });

  return (
    <Screen
      title="Databases"
      back={`/server/${encodeURIComponent(id)}`}
      subtitle={data && limit > 0 ? `${data.length} of ${limit} databases` : undefined}
      actions={
        !atLimit && available.length > 0 ? (
          <BarButton label="Create database" onClick={() => setCreating(true)}>
            <Plus size={21} />
          </BarButton>
        ) : undefined
      }
    >
      <Section>
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load databases" text="Pull down to try again." /> : <SkeletonPanel rows={2} />
        ) : data.length === 0 ? (
          <EmptyPanel
            title="No databases"
            text={hosts && available.length === 0 ? 'No database host has room right now. Try again later.' : 'Create a MySQL database for plugins that need one.'}
          />
        ) : (
          <div className="app-panel">
            {data.map((db) => (
              <div key={db.id} className="app-row">
                <span className="app-row-icon">
                  <DatabaseIcon size={16} />
                </span>
                <div className="app-row-main">
                  <div className="app-row-name app-mono">{db.name}</div>
                  <div className="app-row-meta">{[db.host, db.username, `from ${db.remote}`].filter(Boolean).join(' · ')}</div>
                </div>
                <RowAction label={`Actions for ${db.name}`} onClick={() => setMenuFor(db)}>
                  <Ellipsis size={18} />
                </RowAction>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Sheet open={creating} onClose={() => setCreating(false)} title="New database">
        <form
          className="app-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (nameValid && hostId && !create.isPending) create.mutate();
          }}
        >
          <Field label="Name" hint={form.name && !nameValid ? 'Letters, numbers and underscores only' : undefined}>
            <input className="app-input" placeholder="luckperms" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoCapitalize="off" autoCorrect="off" autoFocus />
          </Field>
          <Field label="Allowed connections from" hint="% allows any address">
            <input className="app-input" value={form.remote} onChange={(e) => setForm({ ...form, remote: e.target.value })} autoCapitalize="off" />
          </Field>
          {available.length > 1 && (
            <Field label="Host">
              <Select value={hostId} onChange={(v) => setForm({ ...form, host: v })} options={available.map((h) => ({ value: h.id, label: h.name }))} />
            </Field>
          )}
          <div className="app-sheet-actions">
            <button type="submit" className="app-button app-button--primary app-button--block" disabled={!nameValid || !hostId || create.isPending}>
              {create.isPending && <LoaderCircle size={16} className="app-spin" />}
              Create database
            </button>
          </div>
        </form>
      </Sheet>

      <ActionSheet
        open={menuFor !== null}
        onClose={() => setMenuFor(null)}
        title={menuFor?.name}
        actions={
          menuFor
            ? [
                ...(menuFor.password ? [{ label: 'Copy password', icon: <KeyRound size={16} />, onSelect: () => copyText(menuFor.password, 'Password copied') }] : []),
                { label: 'Copy host', icon: <DatabaseIcon size={16} />, onSelect: () => copyText(menuFor.host, 'Host copied') },
                { label: 'Copy username', icon: <DatabaseIcon size={16} />, onSelect: () => copyText(menuFor.username, 'Username copied') },
                { label: 'Rotate password', icon: <RefreshCw size={16} />, onSelect: () => rotate.mutate(menuFor.id) },
                { label: 'Delete', icon: <Trash2 size={16} />, destructive: true, onSelect: () => setToDelete(menuFor) },
              ]
            : []
        }
      />

      <ConfirmSheet
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title={`Delete ${toDelete?.name ?? 'database'}?`}
        message="All of its tables and data are deleted. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => (toDelete ? remove.mutateAsync(toDelete.id) : undefined)}
      />
    </Screen>
  );
}
