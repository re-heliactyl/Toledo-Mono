import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Crown, LoaderCircle, MapPin, Search } from 'lucide-react';
import { formatGb } from '../data';
import { useAction, useDebouncedValue } from '../hooks';
import { haptic } from '../haptics';
import { dashboardKey, useDashboard } from '../queries';
import { Screen } from '../nav/Screen';
import { IOS_EASE, useStack } from '../nav/Stack';
import { EmptyPanel, Field, Section, SkeletonPanel, Status } from '../ui';
import { createServer, fetchCatalog, type ResourceAllocation, type Software } from './api';

const NAME_PATTERN = /^[A-Za-z0-9 _-]{1,100}$/;
const STEPS = ['Software', 'Location', 'Resources', 'Review'] as const;

interface Bounds {
  min: number;
  max: number;
  step: number;
}

function clamp(value: number, b: Bounds): number {
  return Math.min(Math.max(value, b.min), b.max);
}

function ResourceSlider({ label, value, bounds, format, onChange }: {
  label: string;
  value: number;
  bounds: Bounds;
  format: (n: number) => string;
  onChange: (n: number) => void;
}) {
  const disabled = bounds.max <= bounds.min;
  return (
    <div className="app-slider">
      <div className="app-slider-head">
        <span>{label}</span>
        <strong>{format(value)}</strong>
      </div>
      <input
        type="range"
        min={bounds.min}
        max={Math.max(bounds.max, bounds.min)}
        step={bounds.step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--fill' as string]: `${disabled ? 100 : ((value - bounds.min) / (bounds.max - bounds.min)) * 100}%` }}
      />
      <div className="app-slider-foot">
        <span>{format(bounds.min)}</span>
        <span>{format(Math.max(bounds.max, bounds.min))}</span>
      </div>
    </div>
  );
}

export function CreateServer() {
  const navigate = useNavigate();
  const stack = useStack();
  const queryClient = useQueryClient();
  const { data: dashboard } = useDashboard();
  const { data: catalog, isError, refetch } = useQuery({ queryKey: ['pwa', 'catalog'], queryFn: fetchCatalog, staleTime: 5 * 60_000 });

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 200);
  const [software, setSoftware] = useState<Software | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [res, setRes] = useState<ResourceAllocation>({ ram: 0, disk: 0, cpu: 0 });

  const q = dashboard?.quotas;
  const remaining: ResourceAllocation = {
    ram: q ? Math.max(q.ram.total - q.ram.used, 0) : 0,
    disk: q ? Math.max(q.disk.total - q.disk.used, 0) : 0,
    cpu: q ? Math.max(q.cpu.total - q.cpu.used, 0) : 0,
  };
  const noSlots = q ? q.servers.total > 0 && q.servers.used >= q.servers.total : false;

  const groups = useMemo(() => {
    const term = debouncedQuery.trim().toLowerCase();
    const map = new Map<string, Software[]>();
    for (const s of catalog?.software ?? []) {
      if (term && !s.name.toLowerCase().includes(term) && !s.category.toLowerCase().includes(term)) continue;
      map.set(s.category, [...(map.get(s.category) ?? []), s]);
    }
    return Array.from(map.entries());
  }, [catalog, debouncedQuery]);

  const pinnedNode = software?.nodeId ?? null;
  const nodes = (catalog?.nodes ?? []).filter((n) => (pinnedNode ? n.id === pinnedNode : !locationId || n.locationId === locationId));
  const chosenNode = pinnedNode ?? nodeId;

  const factor = catalog?.upgraded ? 1.5 : 1;
  const bounds = (key: keyof ResourceAllocation, step: number): Bounds => {
    const min = software?.min[key] || step;
    const eggMax = software?.max?.[key] ? software.max[key] * factor : Infinity;
    const max = Math.floor(Math.min(eggMax, remaining[key]) / step) * step;
    return { min, max: Math.max(max, 0), step };
  };
  const ramB = bounds('ram', 256);
  const diskB = bounds('disk', 512);
  const cpuB = bounds('cpu', 25);
  const fits = ramB.max >= ramB.min && diskB.max >= diskB.min && cpuB.max >= cpuB.min;

  const create = useAction(
    () => createServer({ name: name.trim(), egg: software?.id ?? '', nodeId: chosenNode ?? '', resources: res }),
    {
      success: 'Server created',
      error: 'Failed to create the server',
      onSuccess: (created) => {
        void queryClient.invalidateQueries({ queryKey: dashboardKey });
        navigate(created.id ? `/server/${encodeURIComponent(created.id)}` : '/servers', { replace: true });
      },
    }
  );

  const go = (next: number) => {
    haptic();
    setDirection(next > step ? 1 : -1);
    if (next === 2 && software) {
      setRes({
        ram: clamp(res.ram || Math.max(software.min.ram, 1024), ramB),
        disk: clamp(res.disk || Math.max(software.min.disk, 5120), diskB),
        cpu: clamp(res.cpu || Math.max(software.min.cpu, 100), cpuB),
      });
    }
    setStep(next);
  };

  const canNext = [
    NAME_PATTERN.test(name.trim()) && software !== null && (!software.goldOnly || catalog?.godPack === true),
    chosenNode !== null,
    fits,
    true,
  ][step];

  const back = () => {
    if (step === 0) stack.back('/servers');
    else go(pinnedNode && step === 2 ? 0 : step - 1);
  };
  const next = () => {
    if (!canNext) return;
    if (step === 3) create.mutate();
    else go(pinnedNode && step === 0 ? 2 : step + 1);
  };

  if (noSlots) {
    return (
      <Screen title="New server" back="/servers">
        <EmptyPanel title="No server slots left" text="Delete a server or get more slots in the store to create another one." />
      </Screen>
    );
  }

  const location = catalog?.locations.find((l) => l.id === (locationId ?? nodes.find((n) => n.id === chosenNode)?.locationId));
  const node = catalog?.nodes.find((n) => n.id === chosenNode);

  return (
    <Screen title="New server" subtitle={`Step ${step + 1} of 4 · ${STEPS[step]}`} back="/servers" onBack={back} refreshable={false}>
      <div className="app-steps" aria-hidden>
        {STEPS.map((s, i) => (
          <span key={s} className={i <= step ? 'app-step app-step--on' : 'app-step'} />
        ))}
      </div>

      {isError ? (
        <EmptyPanel
          title="Couldn't load server options"
          text="Check your connection and try again."
          action={
            <button className="app-button app-button--outline" onClick={() => refetch()}>
              Try again
            </button>
          }
        />
      ) : !catalog ? (
        <Section>
          <SkeletonPanel rows={5} />
        </Section>
      ) : (
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={step}
            custom={direction}
            initial={{ x: direction * 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: direction * -40, opacity: 0 }}
            transition={{ duration: 0.28, ease: IOS_EASE }}
          >
            {step === 0 && (
              <>
                <Section>
                  <div className="app-panel app-form">
                    <Field label="Server name" hint={name && !NAME_PATTERN.test(name.trim()) ? 'Letters, numbers, spaces, - and _ only' : undefined}>
                      <input className="app-input" placeholder="My Minecraft server" value={name} onChange={(e) => setName(e.target.value)} />
                    </Field>
                  </div>
                </Section>
                <label className="app-search">
                  <Search size={16} />
                  <input type="search" placeholder="Search software" value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
                {groups.length === 0 && (
                  <Section>
                    <EmptyPanel title="No match" text="Try another name." />
                  </Section>
                )}
                {groups.map(([category, items]) => (
                  <Section key={category} title={category}>
                    <div className="app-panel">
                      {items.map((s) => {
                        const locked = s.goldOnly && !catalog.godPack;
                        const selected = software?.id === s.id;
                        return (
                          <button
                            key={s.id}
                            className="app-row"
                            disabled={locked}
                            onClick={() => {
                              haptic();
                              setSoftware(s);
                              setNodeId(null);
                            }}
                          >
                            <div className="app-row-main">
                              <div className="app-row-name">{s.name}</div>
                              <div className="app-row-meta">{locked ? 'Requires the God Pack' : s.description || `${formatGb(s.min.ram)} RAM minimum`}</div>
                            </div>
                            {locked ? <Crown size={16} className="app-row-chevron" /> : selected ? <Check size={18} /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </Section>
                ))}
              </>
            )}

            {step === 1 && (
              <>
                <Section title="Location">
                  <div className="app-panel">
                    {catalog.locations.map((l) => (
                      <button
                        key={l.id}
                        className="app-row"
                        disabled={l.full}
                        onClick={() => {
                          haptic();
                          setLocationId(l.id);
                          // One usable node in the location: pick it so the user doesn't have to.
                          const usable = (catalog.nodes ?? []).filter(
                            (n) => n.locationId === l.id && n.online && !n.full && (!n.goldOnly || catalog.godPack),
                          );
                          setNodeId(usable.length === 1 ? usable[0].id : null);
                        }}
                      >
                        <span className="app-row-icon">
                          <MapPin size={16} />
                        </span>
                        <div className="app-row-main">
                          <div className="app-row-name">{l.name}</div>
                          {(l.country || l.full) && <div className="app-row-meta">{l.full ? 'Full' : l.country}</div>}
                        </div>
                        {locationId === l.id && <Check size={18} />}
                      </button>
                    ))}
                  </div>
                </Section>
                {locationId && (
                  <Section title="Node" delayed>
                    {nodes.length === 0 ? (
                      <EmptyPanel title="No nodes here" text="Pick another location." />
                    ) : (
                      <div className="app-panel">
                        {nodes.map((n) => {
                          const locked = (n.goldOnly && !catalog.godPack) || !n.online || n.full;
                          const badge = !n.online
                            ? { label: 'Offline', tone: 'idle' as const }
                            : n.full
                              ? { label: 'Full', tone: 'danger' as const }
                              : n.almostFull
                                ? { label: 'Almost full', tone: 'warning' as const }
                                : n.goldOnly
                                  ? { label: 'God Pack', tone: 'warning' as const }
                                  : null;
                          return (
                            <button
                              key={n.id}
                              className="app-row"
                              disabled={locked}
                              onClick={() => {
                                haptic();
                                setNodeId(n.id);
                              }}
                            >
                              <div className="app-row-main app-row-name">{n.name}</div>
                              {badge && <Status info={badge} />}
                              {nodeId === n.id && <Check size={18} />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Section>
                )}
              </>
            )}

            {step === 2 && (
              <Section title="Resources" aside="From your remaining quota">
                {fits ? (
                  <div className="app-panel app-form">
                    <ResourceSlider label="Memory" value={res.ram} bounds={ramB} format={formatGb} onChange={(ram) => setRes({ ...res, ram })} />
                    <ResourceSlider label="Storage" value={res.disk} bounds={diskB} format={formatGb} onChange={(disk) => setRes({ ...res, disk })} />
                    <ResourceSlider label="CPU" value={res.cpu} bounds={cpuB} format={(n) => `${n}%`} onChange={(cpu) => setRes({ ...res, cpu })} />
                  </div>
                ) : (
                  <EmptyPanel title="Not enough resources left" text={`${software?.name ?? 'This software'} needs more memory, storage or CPU than your account has free.`} />
                )}
              </Section>
            )}

            {step === 3 && (
              <Section title="Review">
                <div className="app-panel app-facts">
                  <div className="app-fact">
                    <div className="app-fact-label">Name</div>
                    <div className="app-fact-value">{name.trim()}</div>
                  </div>
                  <div className="app-fact">
                    <div className="app-fact-label">Software</div>
                    <div className="app-fact-value">{software?.name}</div>
                  </div>
                  <div className="app-fact">
                    <div className="app-fact-label">Location</div>
                    <div className="app-fact-value">{[location?.name, node?.name].filter(Boolean).join(' · ') || '—'}</div>
                  </div>
                  <div className="app-fact">
                    <div className="app-fact-label">Memory</div>
                    <div className="app-fact-value">{formatGb(res.ram)}</div>
                  </div>
                  <div className="app-fact">
                    <div className="app-fact-label">Storage</div>
                    <div className="app-fact-value">{formatGb(res.disk)}</div>
                  </div>
                  <div className="app-fact">
                    <div className="app-fact-label">CPU</div>
                    <div className="app-fact-value">{res.cpu}%</div>
                  </div>
                </div>
              </Section>
            )}
          </motion.div>
        </AnimatePresence>
      )}

      {catalog && (
        <div className="app-wizard-actions">
          <button className="app-button app-button--primary app-button--block" disabled={!canNext || create.isPending} onClick={next}>
            {create.isPending && <LoaderCircle size={16} className="app-spin" />}
            {step === 3 ? (create.isPending ? 'Creating…' : 'Create server') : 'Continue'}
          </button>
        </div>
      )}
    </Screen>
  );
}
