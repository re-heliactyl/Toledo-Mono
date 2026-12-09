import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Globe, LoaderCircle, Plus, Shield, Star, Trash2 } from 'lucide-react';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ConfirmSheet, Sheet } from '../nav/Sheet';
import { copyText, EmptyPanel, Field, RowAction, Section, Segmented, Select, SkeletonPanel } from '../ui';
import {
  addAllocation,
  addFirewallRule,
  createSubdomain,
  deleteAllocation,
  deleteFirewallRule,
  deleteSubdomain,
  fetchAllocations,
  fetchFirewall,
  fetchSubdomainDomains,
  fetchSubdomains,
  setPrimaryAllocation,
  type FirewallRule,
  type NewFirewallRule,
} from './api';
import { serverKey, useServerDetail, useServerId } from './shared';

type Tab = 'ports' | 'domains' | 'firewall';

function Allocations({ id }: { id: string }) {
  const key = serverKey(id, 'allocations');
  const { data: server } = useServerDetail(id);
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => fetchAllocations(id) });
  const [toDelete, setToDelete] = useState<string | null>(null);
  const invalidate = [key, serverKey(id, 'detail')];

  const add = useAction(() => addAllocation(id), { success: 'Port added', error: 'Failed to add a port', invalidate });
  const primary = useAction((allocationId: string) => setPrimaryAllocation(id, allocationId), { success: 'Primary port changed', error: 'Failed to change the primary port', invalidate });
  const remove = useAction((allocationId: string) => deleteAllocation(id, allocationId), { success: 'Port removed', error: 'Failed to remove the port', invalidate });

  const limit = server?.featureLimits.allocations;
  const atLimit = limit !== null && limit !== undefined && limit > 0 && (data?.length ?? 0) >= limit;

  return (
    <Section title="Ports" aside={data && limit ? `${data.length} / ${limit}` : undefined}>
      {!data ? (
        isError ? <EmptyPanel title="Couldn't load ports" text="Pull down to try again." /> : <SkeletonPanel rows={2} />
      ) : (
        <div className="app-panel">
          {data.length === 0 && (
            <div className="app-row">
              <span className="app-row-main app-row-meta">No ports assigned yet.</span>
            </div>
          )}
          {data.map((a) => {
            const address = `${a.alias || a.ip}:${a.port}`;
            return (
              <div key={a.id} className="app-row">
                <div className="app-row-main">
                  <div className="app-row-name app-mono">{address}</div>
                  <div className="app-row-meta">{a.primary ? 'Primary port' : a.alias ? a.ip : 'Additional port'}</div>
                </div>
                <RowAction label="Copy address" onClick={() => copyText(address, 'Address copied')}>
                  <Copy size={16} />
                </RowAction>
                {!a.primary && (
                  <>
                    <RowAction label="Make primary" onClick={() => primary.mutate(a.id)} disabled={primary.isPending}>
                      <Star size={16} />
                    </RowAction>
                    <RowAction label="Remove port" destructive onClick={() => setToDelete(a.id)}>
                      <Trash2 size={16} />
                    </RowAction>
                  </>
                )}
              </div>
            );
          })}
          <button className="app-row app-row--compact" disabled={add.isPending || atLimit} onClick={() => add.mutate()}>
            <span className="app-row-icon">{add.isPending ? <LoaderCircle size={16} className="app-spin" /> : <Plus size={16} />}</span>
            <span className="app-row-main app-row-name">{atLimit ? 'Port limit reached' : 'Add a port'}</span>
          </button>
        </div>
      )}
      <ConfirmSheet
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Remove this port?"
        message="Anything listening on it will stop being reachable."
        confirmLabel="Remove"
        destructive
        onConfirm={() => (toDelete ? remove.mutateAsync(toDelete) : undefined)}
      />
    </Section>
  );
}

function Subdomains({ id }: { id: string }) {
  const key = serverKey(id, 'subdomains');
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => fetchSubdomains(id) });
  const { data: domains } = useQuery({ queryKey: ['pwa', 'subdomain-domains'], queryFn: fetchSubdomainDomains, staleTime: 10 * 60_000 });
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [toDelete, setToDelete] = useState<string | null>(null);
  const selectedDomain = domain || domains?.find((d) => d.isDefault)?.name || domains?.[0]?.name || '';

  const create = useAction(() => createSubdomain(id, name.trim().toLowerCase(), selectedDomain), {
    success: 'Subdomain created',
    error: 'Failed to create the subdomain',
    invalidate: [key],
    onSuccess: () => setName(''),
  });
  const remove = useAction((subId: string) => deleteSubdomain(id, subId), { success: 'Subdomain deleted', error: 'Failed to delete the subdomain', invalidate: [key] });

  const valid = /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/.test(name.trim().toLowerCase());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && selectedDomain && !create.isPending) create.mutate();
  };

  return (
    <>
      <Section title="Subdomains">
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load subdomains" text="Pull down to try again." /> : <SkeletonPanel rows={2} />
        ) : data.length === 0 ? (
          <EmptyPanel title="No subdomains" text="Give your server an easy address like play.example.com." />
        ) : (
          <div className="app-panel">
            {data.map((s) => {
              const full = s.name.includes('.') ? s.name : `${s.name}.${s.domain}`;
              return (
                <div key={s.id} className="app-row">
                  <span className="app-row-icon">
                    <Globe size={16} />
                  </span>
                  <div className="app-row-main app-row-name app-mono">{full}</div>
                  <RowAction label="Copy" onClick={() => copyText(full, 'Address copied')}>
                    <Copy size={16} />
                  </RowAction>
                  <RowAction label="Delete" destructive onClick={() => setToDelete(s.id)}>
                    <Trash2 size={16} />
                  </RowAction>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      {domains && domains.length > 0 && (
        <Section title="New subdomain" delayed>
          <form className="app-panel app-form" onSubmit={submit}>
            <Field label="Name" hint={name && !valid ? 'Lowercase letters, numbers and dashes only' : undefined}>
              <input className="app-input" placeholder="play" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="off" autoCorrect="off" />
            </Field>
            <Field label="Domain">
              <Select value={selectedDomain} onChange={setDomain} options={domains.map((d) => ({ value: d.name, label: `.${d.domain}` }))} />
            </Field>
            <button type="submit" className="app-button app-button--primary app-button--block" disabled={!valid || create.isPending}>
              {create.isPending && <LoaderCircle size={16} className="app-spin" />}
              Create subdomain
            </button>
          </form>
        </Section>
      )}

      <ConfirmSheet
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Delete this subdomain?"
        message="Players using this address won't be able to connect anymore."
        confirmLabel="Delete"
        destructive
        onConfirm={() => (toDelete ? remove.mutateAsync(toDelete) : undefined)}
      />
    </>
  );
}

function describeRule(rule: FirewallRule): string {
  const verb = rule.action === 'deny' ? 'Deny' : 'Allow';
  const proto = rule.protocol.toUpperCase();
  const ports =
    rule.protocol === 'icmp' || rule.portStart === null
      ? ''
      : rule.portEnd && rule.portEnd !== rule.portStart
        ? ` ports ${rule.portStart}-${rule.portEnd}`
        : ` port ${rule.portStart}`;
  const from = rule.source && rule.source !== '0.0.0.0/0' ? rule.source : 'any address';
  return `${verb} ${proto}${ports} ${rule.direction === 'outbound' ? 'to' : 'from'} ${from}`;
}

function Firewall({ id }: { id: string }) {
  const key = serverKey(id, 'firewall');
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => fetchFirewall(id) });
  const [adding, setAdding] = useState(false);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [form, setForm] = useState({ action: 'allow', direction: 'inbound', protocol: 'tcp', source: '', ports: '', notes: '' });

  const portMatch = form.ports.trim().match(/^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/);
  const portsValid = form.protocol === 'icmp' || form.ports.trim() === '' || Boolean(portMatch);

  const add = useAction(
    () => {
      const start = portMatch ? Number(portMatch[1]) : null;
      const rule: NewFirewallRule = {
        action: form.action === 'deny' ? 'deny' : 'allow',
        direction: form.direction === 'outbound' ? 'outbound' : 'inbound',
        protocol: form.protocol === 'udp' ? 'udp' : form.protocol === 'icmp' ? 'icmp' : 'tcp',
        source: form.source.trim() || '0.0.0.0/0',
        port_start: form.protocol === 'icmp' ? null : start,
        port_end: form.protocol === 'icmp' ? null : portMatch?.[2] ? Number(portMatch[2]) : start,
        notes: form.notes.trim(),
      };
      return addFirewallRule(id, rule);
    },
    {
      success: 'Rule added',
      error: 'Failed to add the rule',
      invalidate: [key],
      onSuccess: () => {
        setAdding(false);
        setForm({ action: 'allow', direction: 'inbound', protocol: 'tcp', source: '', ports: '', notes: '' });
      },
    }
  );
  const remove = useAction((ruleId: string) => deleteFirewallRule(id, ruleId), { success: 'Rule deleted', error: 'Failed to delete the rule', invalidate: [key] });

  return (
    <Section title="Firewall rules">
      {!data ? (
        isError ? <EmptyPanel title="Couldn't load the firewall" text="Pull down to try again." /> : <SkeletonPanel rows={2} />
      ) : (
        <div className="app-panel">
          {data.length === 0 && (
            <div className="app-row">
              <span className="app-row-main app-row-meta">No rules. All traffic to your ports is allowed.</span>
            </div>
          )}
          {data.map((rule) => (
            <div key={rule.id} className="app-row">
              <span className="app-row-icon">
                <Shield size={16} />
              </span>
              <div className="app-row-main">
                <div className="app-row-name app-row-name--wrap">{describeRule(rule)}</div>
                {rule.notes && <div className="app-row-meta">{rule.notes}</div>}
              </div>
              <RowAction label="Delete rule" destructive onClick={() => setToDelete(rule.id)}>
                <Trash2 size={16} />
              </RowAction>
            </div>
          ))}
          <button className="app-row app-row--compact" onClick={() => setAdding(true)}>
            <span className="app-row-icon">
              <Plus size={16} />
            </span>
            <span className="app-row-main app-row-name">Add a rule</span>
          </button>
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="New firewall rule">
        <form
          className="app-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (portsValid && !add.isPending) add.mutate();
          }}
        >
          <Field label="Action">
            <Segmented value={form.action} onChange={(v) => setForm({ ...form, action: v })} options={[{ value: 'allow', label: 'Allow' }, { value: 'deny', label: 'Deny' }]} />
          </Field>
          <Field label="Direction">
            <Segmented value={form.direction} onChange={(v) => setForm({ ...form, direction: v })} options={[{ value: 'inbound', label: 'Inbound' }, { value: 'outbound', label: 'Outbound' }]} />
          </Field>
          <Field label="Protocol">
            <Segmented value={form.protocol} onChange={(v) => setForm({ ...form, protocol: v })} options={[{ value: 'tcp', label: 'TCP' }, { value: 'udp', label: 'UDP' }, { value: 'icmp', label: 'ICMP' }]} />
          </Field>
          <Field label="Source" hint="Leave empty for any address">
            <input className="app-input" placeholder="0.0.0.0/0" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} autoCapitalize="off" />
          </Field>
          {form.protocol !== 'icmp' && (
            <Field label="Ports" hint={portsValid ? 'A single port or a range like 25565-25570' : 'Use a port or a range like 25565-25570'}>
              <input className="app-input" inputMode="numeric" placeholder="25565" value={form.ports} onChange={(e) => setForm({ ...form, ports: e.target.value })} />
            </Field>
          )}
          <Field label="Note">
            <input className="app-input" placeholder="Optional" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div className="app-sheet-actions">
            <button type="submit" className="app-button app-button--primary app-button--block" disabled={!portsValid || add.isPending}>
              {add.isPending && <LoaderCircle size={16} className="app-spin" />}
              Add rule
            </button>
          </div>
        </form>
      </Sheet>

      <ConfirmSheet
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Delete this rule?"
        confirmLabel="Delete"
        destructive
        onConfirm={() => (toDelete ? remove.mutateAsync(toDelete) : undefined)}
      />
    </Section>
  );
}

export function ServerNetwork() {
  const id = useServerId();
  const [tab, setTab] = useState<Tab>('ports');
  return (
    <Screen title="Network" back={`/server/${encodeURIComponent(id)}`}>
      <div className="app-section app-appear">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'ports', label: 'Ports' },
            { value: 'domains', label: 'Subdomains' },
            { value: 'firewall', label: 'Firewall' },
          ]}
        />
      </div>
      {tab === 'ports' && <Allocations id={id} />}
      {tab === 'domains' && <Subdomains id={id} />}
      {tab === 'firewall' && <Firewall id={id} />}
    </Screen>
  );
}
