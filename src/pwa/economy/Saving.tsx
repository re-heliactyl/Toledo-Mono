import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, PiggyBank, Plus } from 'lucide-react';
import { dashboardKey } from '../queries';
import { useAction } from '../hooks';
import { haptic } from '../haptics';
import { Screen } from '../nav/Screen';
import { ConfirmSheet, Sheet } from '../nav/Sheet';
import { useIsTopScreen } from '../nav/Stack';
import { BarButton, EmptyPanel, Section, SkeletonPanel } from '../ui';
import { claimStake, createStake, fetchSaving, type SavingPlan, type Stake } from './api';
import { AmountChips, economyKey, formatCoins, formatDay } from './shared';
import { transactionsKey, walletKey } from './Wallet';

const savingKey = economyKey('saving');

function lockLabel(plan: SavingPlan): string {
  return plan.lockDays > 0 ? `${plan.lockDays}-day lock` : 'Withdraw anytime';
}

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

export function Saving() {
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const activeScreen = isTop && visible;
  const { data, isError } = useQuery({
    queryKey: savingKey,
    queryFn: fetchSaving,
    refetchInterval: (query) =>
      activeScreen && query.state.data?.enabled !== false && (query.state.data?.stakes.some((s) => s.status === 'active') ?? false)
        ? 60_000
        : false,
  });
  const [creating, setCreating] = useState(false);
  const [withdrawing, setWithdrawing] = useState<Stake | null>(null);

  const withdraw = useAction((id: string) => claimStake(id), {
    success: 'Coins returned to your wallet',
    error: "Couldn't withdraw",
    invalidate: [savingKey, walletKey, transactionsKey, dashboardKey],
  });

  const active = data?.stakes.filter((s) => s.status === 'active') ?? [];
  const now = Date.now();
  const early = withdrawing?.unlocksAt != null && withdrawing.unlocksAt > now;
  const penalty = early ? data?.plans.find((p) => p.id === withdrawing?.planId)?.penaltyPercent ?? 0 : 0;

  return (
    <Screen
      title="Saving"
      back="/wallet"
      actions={
        data?.enabled ? (
          <BarButton label="New saving" onClick={() => setCreating(true)}>
            <Plus size={21} />
          </BarButton>
        ) : undefined
      }
    >
      {!data ? (
        <Section>{isError ? <EmptyPanel title="Couldn't load your savings" text="Pull down to try again." /> : <SkeletonPanel rows={3} />}</Section>
      ) : !data.enabled ? (
        <Section>
          <EmptyPanel title="Saving is turned off" text="Coins can't be put aside right now." />
        </Section>
      ) : (
        <>
          <Section>
            <div className="app-panel app-quotas">
              <div className="app-quota">
                <div className="app-quota-label">Saved</div>
                <div className="app-quota-value"><strong>{data.totalStaked.toLocaleString('en-US')}</strong><span>coins</span></div>
              </div>
              <div className="app-quota">
                <div className="app-quota-label">Earned so far</div>
                <div className="app-quota-value"><strong>+{Math.floor(data.totalRewards).toLocaleString('en-US')}</strong><span>coins</span></div>
              </div>
            </div>
          </Section>

          <Section title="Your savings" delayed>
            {active.length === 0 ? (
              <EmptyPanel
                title="Nothing saved yet"
                text="Put coins aside and they grow every hour."
                action={
                  <button className="app-button app-button--primary" onClick={() => setCreating(true)}>
                    <Plus size={16} /> Start saving
                  </button>
                }
              />
            ) : (
              <div className="app-panel">
                {active.map((stake) => {
                  const locked = stake.unlocksAt != null && stake.unlocksAt > now;
                  return (
                    <div key={stake.id} className="app-row">
                      <span className="app-row-icon"><PiggyBank size={16} /></span>
                      <div className="app-row-main">
                        <div className="app-row-name">
                          {formatCoins(stake.amount)} <span className="app-row-gain">+{Math.floor(stake.rewards).toLocaleString('en-US')}</span>
                        </div>
                        <div className="app-row-meta">
                          {stake.planName} · {locked && stake.unlocksAt ? `unlocks ${formatDay(stake.unlocksAt)}` : 'unlocked'}
                        </div>
                      </div>
                      <button className="app-button app-button--outline app-button--small" onClick={() => setWithdrawing(stake)}>
                        Withdraw
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          <Section title="Plans" delayed>
            <div className="app-panel">
              {data.plans.map((plan) => (
                <div key={plan.id} className="app-row app-row--compact">
                  <div className="app-row-main">
                    <div className="app-row-name">{plan.name}</div>
                    <div className="app-row-meta">
                      {lockLabel(plan)}
                      {plan.minAmount > 0 ? ` · from ${formatCoins(plan.minAmount)}` : ''}
                    </div>
                  </div>
                  <span className="app-amount">{plan.apy}% / year</span>
                </div>
              ))}
            </div>
          </Section>
        </>
      )}

      {data && <NewSavingSheet open={creating} onClose={() => setCreating(false)} plans={data.plans} available={data.available} />}

      <ConfirmSheet
        open={withdrawing !== null}
        onClose={() => setWithdrawing(null)}
        title="Withdraw these coins?"
        message={
          withdrawing
            ? early && penalty > 0
              ? `This saving is still locked. Withdrawing now costs ${penalty}% of it as a penalty.`
              : `${formatCoins(withdrawing.amount + Math.floor(withdrawing.rewards))} go back to your wallet.`
            : undefined
        }
        confirmLabel="Withdraw"
        destructive={early && penalty > 0}
        onConfirm={() => (withdrawing ? withdraw.mutateAsync(withdrawing.id) : undefined)}
      />
    </Screen>
  );
}

function NewSavingSheet({ open, onClose, plans, available }: { open: boolean; onClose: () => void; plans: SavingPlan[]; available: number }) {
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const value = Number.parseInt(amount, 10) || 0;
  const error =
    value > available ? `You have ${formatCoins(available)}` : plan && value > 0 && value < plan.minAmount ? `At least ${formatCoins(plan.minAmount)}` : null;

  const create = useAction(() => createStake(plan?.id ?? '', value), {
    success: () => `${formatCoins(value)} saved`,
    error: "Couldn't start saving",
    invalidate: [savingKey, walletKey, transactionsKey, dashboardKey],
    onSuccess: () => {
      setAmount('');
      onClose();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (plan && value > 0 && !error) create.mutate();
  };

  const yearly = plan ? Math.floor((value * plan.apy) / 100) : 0;

  return (
    <Sheet open={open} onClose={onClose} title="Start saving">
      <form onSubmit={submit}>
        <div className="app-panel">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              className="app-row app-row--compact"
              onClick={() => {
                haptic();
                setPlanId(p.id);
              }}
            >
              <div className="app-row-main">
                <div className="app-row-name">
                  {p.name} · {p.apy}%
                </div>
                <div className="app-row-meta">{lockLabel(p)}</div>
              </div>
              {plan?.id === p.id && <Check size={18} />}
            </button>
          ))}
        </div>
        <label className="app-field app-field--spaced">
          <span className="app-field-label">Amount</span>
          <input className="app-input" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
          <span className={error ? 'app-field-hint app-field-hint--error' : 'app-field-hint'}>
            {error ?? (value > 0 ? `About +${yearly.toLocaleString('en-US')} coins over a year` : `You have ${formatCoins(available)}`)}
          </span>
        </label>
        <AmountChips
          values={[0.25, 0.5, 1].map((f) => Math.floor(available * f)).filter((v, i, all) => v > 0 && all.indexOf(v) === i)}
          format={(v) => (v === available ? 'All' : v.toLocaleString('en-US'))}
          onPick={(v) => setAmount(String(v))}
        />
        <div className="app-sheet-actions">
          <button type="submit" className="app-button app-button--primary app-button--block" disabled={!plan || value <= 0 || Boolean(error) || create.isPending}>
            Save {value > 0 ? formatCoins(value) : 'coins'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
