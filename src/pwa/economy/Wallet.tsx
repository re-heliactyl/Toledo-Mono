import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Coins, FileText, LoaderCircle, PiggyBank, Plus, ShoppingBag, Trophy } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { dashboardKey } from '../queries';
import { useAction } from '../hooks';
import { haptic } from '../haptics';
import { Screen } from '../nav/Screen';
import { ConfirmSheet, Sheet } from '../nav/Sheet';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import { buyCoins, fetchPacks, fetchTransactions, fetchWallet, openBillingPortal, packName, topUp, transferCoins, type CoinPackage } from './api';
import { AmountChips, economyKey, formatCoins, formatDay, formatEur, useTermsGate } from './shared';
import { TransactionRow } from './Activity';

export const walletKey = economyKey('wallet');
export const transactionsKey = economyKey('transactions');
export const packsKey = economyKey('packs');

type Panel = 'topup' | 'coins' | 'send' | null;

export function Wallet() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const features = settings?.features ?? {};
  const wallet = useQuery({ queryKey: walletKey, queryFn: fetchWallet });
  const packs = useQuery({ queryKey: packsKey, queryFn: fetchPacks });
  const transactions = useQuery({ queryKey: transactionsKey, queryFn: fetchTransactions });
  const [panel, setPanel] = useState<Panel>(null);
  const { withTosGate, sheet: termsSheet } = useTermsGate();

  const open = (next: Panel) => {
    haptic();
    setPanel(next);
  };

  const portal = useAction(() => openBillingPortal(), { error: "Couldn't open subscription management" });

  return (
    <Screen title="Wallet">
      <Section>
        {wallet.data ? (
          <div className="app-panel app-balance app-appear">
            <div className="app-balance-label">Coins</div>
            <div className="app-balance-value">{wallet.data.coins.toLocaleString('en-US')}</div>
            <div className="app-balance-sub">Balance {formatEur(wallet.data.credit)}</div>
            <div className="app-quick">
              <button className="app-quick-btn" onClick={() => withTosGate(() => open('topup'))}>
                <span><Plus size={20} /></span>
                Top up
              </button>
              <button className="app-quick-btn" onClick={() => withTosGate(() => open('coins'))}>
                <span><Coins size={19} /></span>
                Buy coins
              </button>
              {features.coinTransfer !== false && (
                <button className="app-quick-btn" onClick={() => open('send')}>
                  <span><ArrowUpRight size={20} /></span>
                  Send
                </button>
              )}
              <button className="app-quick-btn" onClick={() => navigate('/store')}>
                <span><ShoppingBag size={19} /></span>
                Store
              </button>
            </div>
          </div>
        ) : wallet.isError ? (
          <EmptyPanel title="Couldn't load your wallet" text="Pull down to try again." />
        ) : (
          <SkeletonPanel rows={2} />
        )}
      </Section>

      <Section title="Packs" delayed>
        {!packs.data ? (
          <SkeletonPanel rows={1} />
        ) : (
          <div className="app-panel">
            {packs.data.active.map((pack) => (
              <div key={pack.type} className="app-row app-row--compact">
                <div className="app-row-main">
                  <div className="app-row-name">{packName(pack.type)}</div>
                  <div className="app-row-meta">
                    {pack.daysRemaining > 0 ? `${pack.daysRemaining} day${pack.daysRemaining === 1 ? '' : 's'} left` : 'Ends today'} · until {formatDay(pack.expiresAt)}
                  </div>
                </div>
              </div>
            ))}
            <Link to="/store?tab=packs" className="app-row app-row--compact app-row--link">
              <span className="app-row-main app-row-name">{packs.data.active.length ? 'Compare packs' : 'Get a pack'}</span>
              <ChevronRight size={16} />
            </Link>
            {packs.data.active.length > 0 && (
              <button className="app-row app-row--compact" disabled={portal.isPending} onClick={() => portal.mutate()}>
                <span className="app-row-main app-row-name">Manage subscription</span>
                {portal.isPending ? <LoaderCircle size={16} className="app-spin" /> : <ArrowUpRight size={16} />}
              </button>
            )}
          </div>
        )}
      </Section>

      <Section
        title="Activity"
        delayed
        aside={transactions.data && transactions.data.length > 5 ? <Link to="/wallet/activity" className="app-section-link">See all</Link> : undefined}
      >
        {!transactions.data ? (
          <SkeletonPanel rows={3} />
        ) : transactions.data.length === 0 ? (
          <EmptyPanel title="No activity yet" text="Purchases, rewards and transfers will show up here." />
        ) : (
          <div className="app-panel">
            {transactions.data.slice(0, 5).map((t) => (
              <TransactionRow key={t.id} transaction={t} />
            ))}
          </div>
        )}
      </Section>

      <Section delayed>
        <div className="app-panel">
          {features.staking !== false && (
            <Link to="/wallet/saving" className="app-row app-row--compact app-row--link">
              <span className="app-row-icon"><PiggyBank size={16} /></span>
              <span className="app-row-main app-row-name">Saving</span>
              <ChevronRight size={16} />
            </Link>
          )}
          <Link to="/wallet/invoices" className="app-row app-row--compact app-row--link">
            <span className="app-row-icon"><FileText size={16} /></span>
            <span className="app-row-main app-row-name">Invoices</span>
            <ChevronRight size={16} />
          </Link>
          <Link to="/wallet/leaderboard" className="app-row app-row--compact app-row--link">
            <span className="app-row-icon"><Trophy size={16} /></span>
            <span className="app-row-main app-row-name">Leaderboard</span>
            <ChevronRight size={16} />
          </Link>
        </div>
      </Section>

      <TopUpSheet open={panel === 'topup'} onClose={() => setPanel(null)} />
      <BuyCoinsSheet
        open={panel === 'coins'}
        onClose={() => setPanel(null)}
        credit={wallet.data?.credit ?? 0}
        packages={wallet.data?.packages ?? []}
      />
      <SendSheet open={panel === 'send'} onClose={() => setPanel(null)} balance={wallet.data?.coins ?? 0} />
      {termsSheet}
    </Screen>
  );
}

/* ───────────── Top up ───────────── */

// Terms are accepted before these sheets open (see `withTosGate` in Wallet).
function TopUpSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState('10');
  const value = Number(amount.replace(',', '.'));
  const valid = Number.isFinite(value) && value >= 1 && value <= 1000;
  const checkout = useAction((eur: number) => topUp(eur), { error: "Couldn't start the payment" });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    checkout.mutate(Math.round(value * 100) / 100);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Top up">
      <form onSubmit={submit}>
        <p className="app-sheet-message">Add money to your balance, then spend it on coins and packs. Payment is handled by Stripe.</p>
        <label className="app-field">
          <span className="app-field-label">Amount (€)</span>
          <input className="app-input app-input--large" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          {!valid && amount && <span className="app-field-hint app-field-hint--error">Between 1 € and 1,000 €</span>}
        </label>
        <AmountChips values={[5, 10, 20, 50]} format={(v) => `${v} €`} onPick={(v) => setAmount(String(v))} />
        <div className="app-sheet-actions">
          <button type="submit" className="app-button app-button--primary app-button--block" disabled={!valid || checkout.isPending}>
            {checkout.isPending && <LoaderCircle size={16} className="app-spin" />}
            Continue to payment
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/* ───────────── Buy coins ───────────── */

function BuyCoinsSheet({ open, onClose, credit, packages }: {
  open: boolean;
  onClose: () => void;
  credit: number;
  packages: CoinPackage[];
}) {
  const [chosen, setChosen] = useState<CoinPackage | null>(null);
  const buy = useAction((amount: number) => buyCoins(amount), {
    success: (_r, amount) => `${formatCoins(amount)} added`,
    error: "Couldn't buy coins",
    invalidate: [walletKey, transactionsKey, dashboardKey],
  });
  const checkout = useAction((eur: number) => topUp(eur), { error: "Couldn't start the payment" });

  const missing = chosen ? Math.max(0, chosen.finalPrice - credit) : 0;
  // Stripe's minimum charge is 1 €.
  const topUpAmount = Math.max(1, Math.ceil(missing * 100) / 100);

  return (
    <>
      <Sheet open={open && !chosen} onClose={onClose} title="Buy coins">
        <p className="app-sheet-message">Paid from your balance ({formatEur(credit)}).</p>
        <div className="app-panel">
          {packages.map((pkg) => (
            <button
              key={pkg.amount}
              className="app-row"
              onClick={() => {
                haptic();
                setChosen(pkg);
              }}
            >
              <span className="app-row-icon"><Coins size={16} /></span>
              <div className="app-row-main">
                <div className="app-row-name">{pkg.amount.toLocaleString('en-US')} coins</div>
                {pkg.discountLabel && <div className="app-row-meta">{pkg.discountLabel}</div>}
              </div>
              <div className="app-price">
                {pkg.finalPrice < pkg.price && <s>{formatEur(pkg.price)}</s>}
                {formatEur(pkg.finalPrice)}
              </div>
            </button>
          ))}
        </div>
      </Sheet>

      <ConfirmSheet
        open={open && chosen !== null}
        onClose={() => setChosen(null)}
        title={chosen ? `Buy ${formatCoins(chosen.amount)}?` : 'Buy coins'}
        message={
          chosen
            ? missing > 0
              ? `This pack costs ${formatEur(chosen.finalPrice)} and your balance is ${formatEur(credit)}. Top up ${formatEur(topUpAmount)} first, then come back to buy it.`
              : `${formatEur(chosen.finalPrice)} will be taken from your balance.`
            : undefined
        }
        confirmLabel={missing > 0 ? `Top up ${formatEur(topUpAmount)}` : `Pay ${chosen ? formatEur(chosen.finalPrice) : ''}`}
        onConfirm={() => {
          if (!chosen) return;
          if (missing > 0) return checkout.mutateAsync(topUpAmount);
          return buy.mutateAsync(chosen.amount).then(() => onClose());
        }}
      />
    </>
  );
}

/* ───────────── Send ───────────── */

function SendSheet({ open, onClose, balance }: { open: boolean; onClose: () => void; balance: number }) {
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const value = Number.parseInt(amount, 10);
  const valid = recipient.trim().length > 0 && Number.isInteger(value) && value > 0 && value <= balance;

  const send = useAction(() => transferCoins(recipient.trim(), value), {
    success: () => `Sent ${formatCoins(value)} to ${recipient.trim()}`,
    error: "Couldn't send coins",
    invalidate: [walletKey, transactionsKey, dashboardKey],
    onSuccess: () => {
      setRecipient('');
      setAmount('');
      onClose();
    },
  });

  return (
    <>
      <Sheet open={open && !reviewing} onClose={onClose} title="Send coins">
        <form
          className="app-form app-form--flat"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) setReviewing(true);
          }}
        >
          <label className="app-field">
            <span className="app-field-label">Recipient</span>
            <input
              className="app-input"
              placeholder="Email address or user ID"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
          </label>
          <label className="app-field">
            <span className="app-field-label">Amount</span>
            <input className="app-input" inputMode="numeric" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
            <span className={value > balance ? 'app-field-hint app-field-hint--error' : 'app-field-hint'}>
              You have {formatCoins(balance)}
            </span>
          </label>
          <div className="app-sheet-actions">
            <button type="submit" className="app-button app-button--primary app-button--block" disabled={!valid}>
              Review
            </button>
          </div>
        </form>
      </Sheet>
      <ConfirmSheet
        open={open && reviewing}
        onClose={() => setReviewing(false)}
        title={`Send ${formatCoins(value || 0)}?`}
        message={`${recipient.trim()} receives them right away. Transfers can't be undone.`}
        confirmLabel="Send"
        onConfirm={() => send.mutateAsync()}
      />
    </>
  );
}
