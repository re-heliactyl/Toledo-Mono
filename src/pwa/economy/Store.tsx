import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Check, Clock, Cpu, HardDrive, LoaderCircle, MemoryStick, Minus, Plus, Server, X, Zap } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { formatGb } from '../data';
import { dashboardKey } from '../queries';
import { useAction } from '../hooks';
import { haptic } from '../haptics';
import { Screen } from '../nav/Screen';
import { ConfirmSheet, Sheet } from '../nav/Sheet';
import { EmptyPanel, RowAction, Section, Segmented, Select, SkeletonPanel } from '../ui';
import {
  applyBoost,
  buyResource,
  cancelScheduledBoost,
  extendBoost,
  fetchBoostableServers,
  fetchBoosts,
  fetchPackPromotions,
  fetchPacks,
  fetchStore,
  packName,
  scheduleBoost,
  subscribePack,
  type ActiveBoost,
  type BoostDuration,
  type PackType,
  type ResourceType,
  type StoreResource,
} from './api';
import { economyKey, formatCoins, formatCountdown, formatDay, formatEur, useTermsGate } from './shared';
import { packsKey, transactionsKey, walletKey } from './keys';
import { PwaAdSlot } from '../ads/PwaAds';

type Tab = 'packs' | 'resources' | 'boosts';

const storeKey = economyKey('store');
const boostsKey = economyKey('boosts');

export function Store() {
  const [params, setParams] = useSearchParams();
  const { settings } = useSettings();
  const boostsEnabled = settings?.features?.boosts !== false;
  const requested = params.get('tab');
  const tab: Tab = requested === 'packs' || (requested === 'boosts' && boostsEnabled) ? requested : 'resources';
  const { withTosGate, sheet } = useTermsGate();

  const store = useQuery({ queryKey: storeKey, queryFn: fetchStore });

  return (
    <Screen title="Store" back="/wallet" subtitle={store.data ? `${formatCoins(store.data.balance)} available` : undefined}>
      <Segmented
        value={tab}
        onChange={(next) => setParams({ tab: next }, { replace: true })}
        options={[
          { value: 'resources', label: 'Resources' },
          ...(boostsEnabled ? [{ value: 'boosts' as const, label: 'Boosts' }] : []),
          { value: 'packs', label: 'Packs' },
        ]}
      />
      {tab === 'resources' && <Resources withTosGate={withTosGate} />}
      {tab === 'boosts' && <Boosts withTosGate={withTosGate} balance={store.data?.balance ?? 0} />}
      {tab === 'packs' && <Packs withTosGate={withTosGate} />}
      <PwaAdSlot slot="dashboard_store_bottom" section />
      {sheet}
    </Screen>
  );
}

/* ───────────── Resources ───────────── */

const RESOURCE_INFO: Record<
  ResourceType,
  { name: string; icon: typeof Cpu; unit: (step: number, count: number) => string; label: (step: number) => string }
> = {
  ram: { name: 'Memory', icon: MemoryStick, unit: (step, n) => formatGb(step * n), label: (step) => `${formatGb(step)} of memory` },
  disk: { name: 'Storage', icon: HardDrive, unit: (step, n) => formatGb(step * n), label: (step) => `${formatGb(step)} of storage` },
  cpu: { name: 'CPU', icon: Cpu, unit: (step, n) => `${step * n}%`, label: (step) => `${step}% CPU` },
  servers: { name: 'Server slots', icon: Server, unit: (_s, n) => `${n} slot${n === 1 ? '' : 's'}`, label: () => '1 server slot' },
};

function Resources({ withTosGate }: { withTosGate: (action: () => unknown) => void }) {
  const { data, isError } = useQuery({ queryKey: storeKey, queryFn: fetchStore });
  const [buying, setBuying] = useState<StoreResource | null>(null);

  return (
    <>
      <Section title="Add to your quota" aside="Kept for good">
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load the store" text="Pull down to try again." /> : <SkeletonPanel rows={4} />
        ) : (
          <div className="app-panel">
            {data.resources.map((resource) => {
              const info = RESOURCE_INFO[resource.type];
              const Icon = info.icon;
              const maxed = resource.limit > 0 && resource.owned >= resource.limit;
              return (
                <button
                  key={resource.type}
                  className="app-row"
                  disabled={maxed}
                  onClick={() => {
                    haptic();
                    withTosGate(() => setBuying(resource));
                  }}
                >
                  <span className="app-row-icon"><Icon size={16} /></span>
                  <div className="app-row-main">
                    <div className="app-row-name">{info.label(resource.step)}</div>
                    <div className="app-row-meta">
                      {maxed ? 'Limit reached' : `You bought ${info.unit(resource.step, resource.owned)}`}
                    </div>
                  </div>
                  <span className="app-amount">{resource.price.toLocaleString('en-US')}</span>
                </button>
              );
            })}
          </div>
        )}
      </Section>
      <ResourceSheet resource={buying} balance={data?.balance ?? 0} onClose={() => setBuying(null)} />
    </>
  );
}

function ResourceSheet({ resource, balance, onClose }: { resource: StoreResource | null; balance: number; onClose: () => void }) {
  const [count, setCount] = useState(1);
  useEffect(() => {
    if (resource) setCount(1);
  }, [resource]);

  const room = resource ? Math.max(0, (resource.limit || 100) - resource.owned) : 0;
  const affordable = resource && resource.price > 0 ? Math.floor(balance / resource.price) : room;
  const max = Math.max(1, Math.min(room, affordable, 100));
  const total = resource ? resource.price * count : 0;
  const info = resource ? RESOURCE_INFO[resource.type] : null;

  const buy = useAction(() => buyResource(resource?.type ?? 'ram', count), {
    success: () => (info && resource ? `${info.unit(resource.step, count)} added to your quota` : 'Purchased'),
    error: "Couldn't complete the purchase",
    invalidate: [storeKey, walletKey, transactionsKey, dashboardKey],
  });

  const step = (delta: number) => {
    haptic();
    setCount((c) => Math.min(max, Math.max(1, c + delta)));
  };

  return (
    <ConfirmSheet
      open={resource !== null}
      onClose={onClose}
      title={info ? `Buy ${info.name.toLowerCase()}` : 'Buy'}
      confirmLabel={`Pay ${formatCoins(total)}`}
      confirmDisabled={total > balance || count < 1}
      onConfirm={() => buy.mutateAsync()}
    >
      {resource && info && (
        <>
          <div className="app-stepper">
            <button type="button" onClick={() => step(-1)} disabled={count <= 1} aria-label="Less">
              <Minus size={18} />
            </button>
            <div>
              <strong>{info.unit(resource.step, count)}</strong>
              <span>{formatCoins(total)}</span>
            </div>
            <button type="button" onClick={() => step(1)} disabled={count >= max} aria-label="More">
              <Plus size={18} />
            </button>
          </div>
          <p className="app-sheet-message app-sheet-message--center">
            {total > balance ? `You have ${formatCoins(balance)}.` : `Balance after: ${formatCoins(balance - total)}`}
          </p>
        </>
      )}
    </ConfirmSheet>
  );
}

/* ───────────── Packs ───────────── */

const PACKS: { type: PackType; perks: string[] }[] = [
  { type: 'auto_renew', perks: ['All your servers renew on their own', 'No more expired servers'] },
  { type: 'upgraded_pack', perks: ['1.5× coins from AFK', '1.5× resource limits per server', 'AFK from the desktop app'] },
  { type: 'god_pack', perks: ['Everything in Auto Renew and Upgraded Pack', 'Exclusive games and dedicated nodes', 'Dashboard and app themes', 'Priority support'] },
];

function Packs({ withTosGate }: { withTosGate: (action: () => unknown) => void }) {
  const packs = useQuery({ queryKey: packsKey, queryFn: fetchPacks });
  const promos = useQuery({ queryKey: economyKey('promotions'), queryFn: fetchPackPromotions });
  const subscribe = useAction((type: PackType) => subscribePack(type), { error: "Couldn't start the payment" });

  if (!packs.data) {
    return <Section>{packs.isError ? <EmptyPanel title="Couldn't load packs" text="Pull down to try again." /> : <SkeletonPanel rows={4} />}</Section>;
  }
  const data = packs.data;

  return (
    <>
      {PACKS.map(({ type, perks }, index) => {
        const active = data.active.find((p) => p.type === type);
        const covered = !active && type !== 'god_pack' && data.hasGodPack;
        const price = data.prices[type];
        const final = promos.data?.[type] ?? price;
        return (
          <Section key={type} delayed={index > 0}>
            <div className={active ? 'app-panel app-pack app-pack--active' : 'app-panel app-pack'}>
              <div className="app-pack-head">
                <div>
                  <h3>{packName(type)}</h3>
                  <p>
                    {final < price && <s>{formatEur(price)}</s>} {formatEur(final)} / {data.subscriptionDays} days
                  </p>
                </div>
                {active && <span className="app-tag">Active</span>}
              </div>
              <ul>
                {perks.map((perk) => (
                  <li key={perk}>
                    <Check size={14} /> {perk}
                  </li>
                ))}
              </ul>
              {active ? (
                <p className="app-pack-note">Renews or ends on {formatDay(active.expiresAt)}</p>
              ) : covered ? (
                <p className="app-pack-note">Included in your God Pack</p>
              ) : (
                <button
                  className={type === 'god_pack' ? 'app-button app-button--primary app-button--block' : 'app-button app-button--outline app-button--block'}
                  disabled={subscribe.isPending}
                  onClick={() => withTosGate(() => subscribe.mutate(type))}
                >
                  {subscribe.isPending && subscribe.variables === type && <LoaderCircle size={16} className="app-spin" />}
                  Subscribe
                </button>
              )}
            </div>
          </Section>
        );
      })}
    </>
  );
}

/* ───────────── Boosts ───────────── */

const DURATIONS: BoostDuration[] = ['1h', '3h', '6h', '12h', '24h'];

function Boosts({ withTosGate, balance }: { withTosGate: (action: () => unknown) => void; balance: number }) {
  const boosts = useQuery({ queryKey: boostsKey, queryFn: fetchBoosts, refetchInterval: 30_000 });
  const [creating, setCreating] = useState(false);
  const [extending, setExtending] = useState<ActiveBoost | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const cancelScheduled = useAction((id: string) => cancelScheduledBoost(id), {
    success: 'Scheduled boost cancelled, coins refunded',
    error: "Couldn't cancel the boost",
    invalidate: [boostsKey, storeKey, walletKey, transactionsKey],
  });

  if (!boosts.data) {
    return <Section>{boosts.isError ? <EmptyPanel title="Couldn't load boosts" text="Pull down to try again." /> : <SkeletonPanel rows={3} />}</Section>;
  }
  const { types, active, scheduled } = boosts.data;
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? id;

  return (
    <>
      <Section title="Running">
        {active.length === 0 ? (
          <EmptyPanel
            title="No boost running"
            text="A boost gives a server more power for a few hours."
            action={
              <button className="app-button app-button--primary" onClick={() => withTosGate(() => setCreating(true))}>
                <Zap size={16} /> Boost a server
              </button>
            }
          />
        ) : (
          <div className="app-panel">
            {active.map((boost) => (
              <div key={boost.id} className="app-row">
                <span className="app-row-icon"><Zap size={16} /></span>
                <div className="app-row-main">
                  <div className="app-row-name">{boost.serverName}</div>
                  <div className="app-row-meta">
                    {typeName(boost.type)} · {formatCountdown(boost.expiresAt - now)} left
                  </div>
                </div>
                <button className="app-button app-button--outline app-button--small" onClick={() => withTosGate(() => setExtending(boost))}>
                  Extend
                </button>
              </div>
            ))}
            <button className="app-row app-row--compact" onClick={() => withTosGate(() => setCreating(true))}>
              <span className="app-row-icon"><Plus size={16} /></span>
              <span className="app-row-main app-row-name">Boost another server</span>
            </button>
          </div>
        )}
      </Section>

      {scheduled.length > 0 && (
        <Section title="Scheduled" delayed>
          <div className="app-panel">
            {scheduled.map((boost) => (
              <div key={boost.id} className="app-row">
                <span className="app-row-icon"><Clock size={16} /></span>
                <div className="app-row-main">
                  <div className="app-row-name">{boost.serverName}</div>
                  <div className="app-row-meta">
                    {typeName(boost.type)} · {boost.duration} · {new Date(boost.startsAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
                <RowAction label="Cancel scheduled boost" destructive disabled={cancelScheduled.isPending} onClick={() => cancelScheduled.mutate(boost.id)}>
                  <X size={16} />
                </RowAction>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Boost types" delayed>
        <div className="app-panel">
          {types.map((type) => (
            <div key={type.id} className="app-row app-row--compact">
              <div className="app-row-main">
                <div className="app-row-name">{type.name}</div>
                <div className="app-row-meta app-row-meta--wrap">{type.description}</div>
              </div>
              <span className="app-amount">from {(type.prices['1h'] ?? 0).toLocaleString('en-US')}</span>
            </div>
          ))}
        </div>
      </Section>

      <NewBoostSheet open={creating} onClose={() => setCreating(false)} balance={balance} />
      <ExtendSheet boost={extending} onClose={() => setExtending(null)} balance={balance} />
    </>
  );
}

function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function NewBoostSheet({ open, onClose, balance }: { open: boolean; onClose: () => void; balance: number }) {
  const boosts = useQuery({ queryKey: boostsKey, queryFn: fetchBoosts, enabled: open });
  const servers = useQuery({ queryKey: economyKey('boost-servers'), queryFn: fetchBoostableServers, enabled: open });
  const [serverId, setServerId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [duration, setDuration] = useState<BoostDuration>('1h');
  const [later, setLater] = useState(false);
  const [startAt, setStartAt] = useState(() => localInputValue(new Date(Date.now() + 3_600_000)));

  const types = useMemo(() => boosts.data?.types ?? [], [boosts.data]);
  const server = serverId || servers.data?.[0]?.id || '';
  const type = types.find((t) => t.id === typeId) ?? types[0];
  const price = type?.prices[duration] ?? 0;
  const startMs = new Date(startAt).getTime();
  const startValid = !later || (Number.isFinite(startMs) && startMs > Date.now());

  const submit = useAction(
    () => {
      if (!type) return Promise.reject(new Error('Select a boost type'));
      return later ? scheduleBoost(server, type.id, duration, startMs) : applyBoost(server, type.id, duration);
    },
    {
      success: () => (later ? 'Boost scheduled' : 'Boost applied, your server has more power now'),
      error: "Couldn't apply the boost",
      invalidate: [boostsKey, storeKey, walletKey, transactionsKey],
      onSuccess: onClose,
    }
  );

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (server && type && startValid && price <= balance) submit.mutate();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Boost a server">
      {!servers.data || !boosts.data ? (
        <SkeletonPanel rows={3} />
      ) : servers.data.length === 0 ? (
        <EmptyPanel title="No servers to boost" text="Create a server first." />
      ) : (
        <form className="app-form app-form--flat" onSubmit={onSubmit}>
          <label className="app-field">
            <span className="app-field-label">Server</span>
            <Select value={server} onChange={setServerId} options={servers.data.map((s) => ({ value: s.id, label: s.name }))} />
          </label>
          <div className="app-field">
            <span className="app-field-label">Boost</span>
            <div className="app-panel">
              {types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="app-row app-row--compact"
                  onClick={() => {
                    haptic();
                    setTypeId(t.id);
                  }}
                >
                  <div className="app-row-main">
                    <div className="app-row-name">{t.name}</div>
                    <div className="app-row-meta app-row-meta--wrap">{t.description}</div>
                  </div>
                  {type?.id === t.id && <Check size={18} />}
                </button>
              ))}
            </div>
          </div>
          <div className="app-field">
            <span className="app-field-label">Duration</span>
            <Segmented value={duration} onChange={setDuration} options={DURATIONS.map((d) => ({ value: d, label: d }))} />
          </div>
          <div className="app-field">
            <span className="app-field-label">Start</span>
            <Segmented
              value={later ? 'later' : 'now'}
              onChange={(v) => setLater(v === 'later')}
              options={[
                { value: 'now', label: 'Now' },
                { value: 'later', label: 'Later' },
              ]}
            />
            {later && (
              <input className="app-input" type="datetime-local" value={startAt} min={localInputValue(new Date())} onChange={(e) => setStartAt(e.target.value)} />
            )}
            {!startValid && <span className="app-field-hint app-field-hint--error">Pick a time in the future</span>}
          </div>
          <div className="app-sheet-actions">
            <button type="submit" className="app-button app-button--primary app-button--block" disabled={!type || !startValid || price > balance || submit.isPending}>
              {submit.isPending && <LoaderCircle size={16} className="app-spin" />}
              {price > balance ? `Needs ${formatCoins(price)}` : `${later ? 'Schedule' : 'Boost'} for ${formatCoins(price)}`}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

function ExtendSheet({ boost, onClose, balance }: { boost: ActiveBoost | null; onClose: () => void; balance: number }) {
  const boosts = useQuery({ queryKey: boostsKey, queryFn: fetchBoosts, enabled: boost !== null });
  const [duration, setDuration] = useState<BoostDuration>('1h');
  const price = boosts.data?.types.find((t) => t.id === boost?.type)?.prices[duration] ?? 0;

  const extend = useAction(() => extendBoost(boost?.serverId ?? '', boost?.id ?? '', duration), {
    success: () => `Boost extended by ${duration}`,
    error: "Couldn't extend the boost",
    invalidate: [boostsKey, storeKey, walletKey, transactionsKey],
  });

  return (
    <ConfirmSheet
      open={boost !== null}
      onClose={onClose}
      title={`Extend boost on ${boost?.serverName ?? 'server'}`}
      confirmLabel={price > balance ? `Needs ${formatCoins(price)}` : `Extend for ${formatCoins(price)}`}
      confirmDisabled={price > balance || price <= 0}
      onConfirm={() => extend.mutateAsync()}
    >
      <Segmented value={duration} onChange={setDuration} options={DURATIONS.map((d) => ({ value: d, label: `+${d}` }))} />
    </ConfirmSheet>
  );
}
