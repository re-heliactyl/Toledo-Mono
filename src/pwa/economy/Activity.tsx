import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatRelative } from '../data';
import { Screen } from '../nav/Screen';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import { fetchTransactions, type Transaction } from './api';
import { economyKey } from './shared';

export function TransactionRow({ transaction }: { transaction: Transaction }) {
  return (
    <div className="app-row app-row--compact">
      <div className="app-row-main">
        <div className="app-row-name">{transaction.title}</div>
        <div className="app-row-meta">{formatRelative(transaction.timestamp)}</div>
      </div>
      <div className={transaction.positive ? 'app-amount app-amount--in' : 'app-amount'}>{transaction.amount}</div>
    </div>
  );
}

/** Full transaction history, grouped by month. */
export function WalletActivity() {
  const { data, isError } = useQuery({ queryKey: economyKey('transactions'), queryFn: fetchTransactions });

  const groups = useMemo(() => {
    const out: { label: string; items: Transaction[] }[] = [];
    for (const t of data ?? []) {
      const date = new Date(t.timestamp);
      const label = Number.isNaN(date.getTime()) ? 'Earlier' : date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(t);
      else out.push({ label, items: [t] });
    }
    return out;
  }, [data]);

  return (
    <Screen title="Activity" back="/wallet">
      {!data ? (
        <Section>{isError ? <EmptyPanel title="Couldn't load your activity" text="Pull down to try again." /> : <SkeletonPanel rows={6} />}</Section>
      ) : groups.length === 0 ? (
        <Section>
          <EmptyPanel title="No activity yet" text="Purchases, rewards and transfers will show up here." />
        </Section>
      ) : (
        groups.map((group, i) => (
          <Section key={group.label} title={group.label} delayed={i > 0}>
            <div className="app-panel">
              {group.items.map((t) => (
                <TransactionRow key={t.id} transaction={t} />
              ))}
            </div>
          </Section>
        ))
      )}
    </Screen>
  );
}

