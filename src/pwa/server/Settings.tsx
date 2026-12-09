import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, RotateCcw, Trash2 } from 'lucide-react';
import { useAction } from '../hooks';
import { dashboardKey, useDashboard } from '../queries';
import { Screen } from '../nav/Screen';
import { ConfirmSheet } from '../nav/Sheet';
import { EmptyPanel, Field, Section, Select, SkeletonPanel } from '../ui';
import {
  deleteServer,
  fetchStartup,
  reinstallServer,
  renameServer,
  setDockerImage,
  setStartupCommand,
  setVariable,
  updateResources,
  type ResourceAllocation,
} from './api';
import { serverKey, useServerDetail, useServerId } from './shared';

const NAME_PATTERN = /^[A-Za-z0-9 _-]{1,100}$/;

function General({ id }: { id: string }) {
  const { data: server } = useServerDetail(id);
  const [name, setName] = useState('');
  useEffect(() => setName(server?.name ?? ''), [server?.name]);

  const rename = useAction(() => renameServer(id, name.trim()), {
    success: 'Server renamed',
    error: 'Failed to rename the server',
    invalidate: [serverKey(id, 'detail'), dashboardKey],
  });
  const valid = NAME_PATTERN.test(name.trim());

  return (
    <Section title="General">
      <form
        className="app-panel app-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && name.trim() !== server?.name) rename.mutate();
        }}
      >
        <Field label="Server name" hint={name && !valid ? 'Letters, numbers, spaces, - and _ only (max 100)' : undefined}>
          <input className="app-input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <button type="submit" className="app-button app-button--outline app-button--block" disabled={!valid || name.trim() === server?.name || rename.isPending}>
          {rename.isPending && <LoaderCircle size={16} className="app-spin" />}
          Rename
        </button>
      </form>
    </Section>
  );
}

type ResourceForm = Record<keyof ResourceAllocation, string>;

function Resources({ id }: { id: string }) {
  const { data: server } = useServerDetail(id);
  const { data: dashboard } = useDashboard();
  const [form, setForm] = useState<ResourceForm>({ ram: '', disk: '', cpu: '' });
  useEffect(() => {
    if (server) setForm({ ram: String(server.limits.memory), disk: String(server.limits.disk), cpu: String(server.limits.cpu) });
  }, [server]);

  const parsed: ResourceAllocation = {
    ram: Number(form.ram),
    disk: Number(form.disk),
    cpu: Number(form.cpu),
  };

  const save = useAction(() => updateResources(id, parsed), {
    success: 'Resources updated',
    error: 'Failed to update resources',
    invalidate: [serverKey(id, 'detail'), dashboardKey],
  });

  if (!server?.isOwner) return null;
  const q = dashboard?.quotas;
  const current: ResourceAllocation = {
    ram: server.limits.memory,
    disk: server.limits.disk,
    cpu: server.limits.cpu,
  };
  // What this server could take: its current allocation plus what the account has left.
  const free = (used: number, total: number, allocated: number) => (total > 0 ? Math.max(total - used, 0) + allocated : null);
  const maxRam = q ? free(q.ram.used, q.ram.total, current.ram) : null;
  const maxDisk = q ? free(q.disk.used, q.disk.total, current.disk) : null;
  const maxCpu = q ? free(q.cpu.used, q.cpu.total, current.cpu) : null;
  const valid = Object.values(parsed).every((v) => Number.isFinite(v) && v > 0);
  const changed = parsed.ram !== current.ram || parsed.disk !== current.disk || parsed.cpu !== current.cpu;

  return (
    <Section title="Resources">
      <form
        className="app-panel app-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && changed) save.mutate();
        }}
      >
        <Field label="Memory (MB)" hint={maxRam !== null ? `Up to ${maxRam} MB with your remaining quota` : undefined}>
          <input className="app-input" inputMode="numeric" value={form.ram} onChange={(e) => setForm({ ...form, ram: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Storage (MB)" hint={maxDisk !== null ? `Up to ${maxDisk} MB` : undefined}>
          <input className="app-input" inputMode="numeric" value={form.disk} onChange={(e) => setForm({ ...form, disk: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="CPU (%)" hint={maxCpu !== null ? `Up to ${maxCpu}% · 100% is one core` : '100% is one core'}>
          <input className="app-input" inputMode="numeric" value={form.cpu} onChange={(e) => setForm({ ...form, cpu: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <button type="submit" className="app-button app-button--outline app-button--block" disabled={!valid || !changed || save.isPending}>
          {save.isPending && <LoaderCircle size={16} className="app-spin" />}
          Save resources
        </button>
      </form>
    </Section>
  );
}

function Startup({ id }: { id: string }) {
  const key = serverKey(id, 'startup');
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => fetchStartup(id) });
  const [command, setCommand] = useState('');
  const [image, setImage] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!data) return;
    setCommand(data.command);
    setImage(data.dockerImage);
    setValues(Object.fromEntries(data.variables.map((v) => [v.key, v.value])));
  }, [data]);

  const changedVars = useMemo(() => (data ? data.variables.filter((v) => v.editable && values[v.key] !== v.value) : []), [data, values]);

  const saveCommand = useAction((value: string | null) => setStartupCommand(id, value), {
    success: 'Startup command saved. Restart the server to apply it.',
    error: 'Failed to save the startup command',
    invalidate: [key],
  });
  const saveImage = useAction(() => setDockerImage(id, image), {
    success: 'Image updated. Restart the server to apply it.',
    error: 'Failed to update the image',
    invalidate: [key, serverKey(id, 'detail')],
  });
  const saveVars = useAction(
    async () => {
      for (const v of changedVars) await setVariable(id, v.key, values[v.key] ?? '');
    },
    { success: 'Variables saved. Restart the server to apply them.', error: 'Failed to save variables', invalidate: [key] }
  );

  if (isError) return <EmptyPanel title="Couldn't load startup settings" text="Pull down to try again." />;
  if (!data) return <SkeletonPanel rows={3} />;

  return (
    <>
      <Section title="Startup command">
        <div className="app-panel app-form">
          <textarea className="app-input app-textarea app-mono" rows={3} value={command} onChange={(e) => setCommand(e.target.value)} spellCheck={false} autoCapitalize="off" />
          <div className="app-form-row">
            {data.overridden && (
              <button type="button" className="app-button app-button--ghost" disabled={saveCommand.isPending} onClick={() => saveCommand.mutate(null)}>
                <RotateCcw size={16} /> Reset
              </button>
            )}
            <button
              type="button"
              className="app-button app-button--outline"
              style={{ flex: 1 }}
              disabled={!command.trim() || command === data.command || saveCommand.isPending}
              onClick={() => saveCommand.mutate(command.trim())}
            >
              Save command
            </button>
          </div>
        </div>
      </Section>

      {data.dockerImages.length > 1 && (
        <Section title="Runtime image">
          <div className="app-panel app-form">
            <Select value={image} onChange={setImage} options={data.dockerImages.map((d) => ({ value: d.image, label: d.label }))} />
            <button type="button" className="app-button app-button--outline app-button--block" disabled={image === data.dockerImage || saveImage.isPending} onClick={() => saveImage.mutate()}>
              Update image
            </button>
          </div>
        </Section>
      )}

      {data.variables.length > 0 && (
        <Section title="Variables">
          <div className="app-panel app-form">
            {data.variables.map((v) => (
              <Field key={v.key} label={v.name} hint={v.description || undefined}>
                <input
                  className="app-input"
                  value={values[v.key] ?? ''}
                  disabled={!v.editable}
                  placeholder={v.defaultValue}
                  onChange={(e) => setValues({ ...values, [v.key]: e.target.value })}
                  autoCapitalize="off"
                  autoCorrect="off"
                />
              </Field>
            ))}
            <button type="button" className="app-button app-button--outline app-button--block" disabled={changedVars.length === 0 || saveVars.isPending} onClick={() => saveVars.mutate()}>
              {saveVars.isPending && <LoaderCircle size={16} className="app-spin" />}
              {changedVars.length > 1 ? `Save ${changedVars.length} variables` : 'Save variables'}
            </button>
          </div>
        </Section>
      )}
    </>
  );
}

function DangerZone({ id }: { id: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: server } = useServerDetail(id);
  const [confirm, setConfirm] = useState<'reinstall' | 'delete' | null>(null);
  const [typed, setTyped] = useState('');

  const reinstall = useAction(() => reinstallServer(id), { success: 'Reinstall started', error: 'Failed to reinstall the server' });
  const remove = useAction(() => deleteServer(id), {
    success: 'Server deleted',
    error: 'Failed to delete the server',
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKey });
      navigate('/servers', { replace: true });
    },
  });

  if (!server?.isOwner) return null;

  return (
    <Section title="Danger zone">
      <div className="app-panel">
        <button className="app-row app-row--compact" onClick={() => setConfirm('reinstall')}>
          <span className="app-row-icon">
            <RotateCcw size={16} />
          </span>
          <div className="app-row-main">
            <div className="app-row-name">Reinstall server</div>
            <div className="app-row-meta">Runs the install script again</div>
          </div>
        </button>
        <button
          className="app-row app-row--compact app-row--destructive"
          onClick={() => {
            setTyped('');
            setConfirm('delete');
          }}
        >
          <span className="app-row-icon">
            <Trash2 size={16} />
          </span>
          <div className="app-row-main">
            <div className="app-row-name">Delete server</div>
            <div className="app-row-meta">Removes the server and all of its files</div>
          </div>
        </button>
      </div>

      <ConfirmSheet
        open={confirm === 'reinstall'}
        onClose={() => setConfirm(null)}
        title={`Reinstall ${server.name}?`}
        message="The server is stopped and its install script runs again. Some files may be replaced."
        confirmLabel="Reinstall"
        destructive
        onConfirm={() => reinstall.mutateAsync()}
      />

      <ConfirmSheet
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        title={`Delete ${server.name}?`}
        message="The server, its files and its backups are deleted for good. Type the server name to confirm."
        confirmLabel="Delete forever"
        destructive
        confirmDisabled={typed.trim() !== server.name}
        onConfirm={() => remove.mutateAsync()}
      >
        <input className="app-input" placeholder={server.name} value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="off" autoCorrect="off" />
      </ConfirmSheet>
    </Section>
  );
}

export function ServerSettings() {
  const id = useServerId();
  return (
    <Screen title="Settings" back={`/server/${encodeURIComponent(id)}`}>
      <General id={id} />
      <Resources id={id} />
      <Startup id={id} />
      <DangerZone id={id} />
    </Screen>
  );
}
