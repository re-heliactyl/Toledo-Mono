import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import { Screen } from '../nav/Screen';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import { fetchInvoices, invoiceUrl } from './api';
import { economyKey, formatDay } from './shared';

export function Invoices() {
  const { data, isError } = useQuery({ queryKey: economyKey('invoices'), queryFn: fetchInvoices });

  return (
    <Screen title="Invoices" back="/wallet">
      <Section>
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load invoices" text="Pull down to try again." /> : <SkeletonPanel rows={3} />
        ) : data.length === 0 ? (
          <EmptyPanel title="No invoices yet" text="An invoice is created for every payment you make." />
        ) : (
          <div className="app-panel">
            {data.map((invoice) => (
              <a key={invoice.id} className="app-row app-row--link" href={invoiceUrl(invoice.id)} target="_blank" rel="noreferrer">
                <span className="app-row-icon"><FileText size={16} /></span>
                <div className="app-row-main">
                  <div className="app-row-name app-row-name--wrap">{invoice.description || 'Payment'}</div>
                  <div className="app-row-meta">{formatDay(invoice.date)} · {invoice.id.slice(0, 13).toUpperCase()}</div>
                </div>
                <div className="app-amount">
                  {invoice.amount.toFixed(2)} {invoice.currency === 'EUR' ? '€' : invoice.currency}
                </div>
                <Download size={16} className="app-row-trail" />
              </a>
            ))}
          </div>
        )}
      </Section>
    </Screen>
  );
}
