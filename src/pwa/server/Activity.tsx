import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatRelative } from '../data';
import { Screen } from '../nav/Screen';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import { fetchActivity } from './api';
import { serverKey, useServerId } from './shared';

function describe(action: string): string {
  const label = action.replace(/^server[:.]/, '').replace(/[:._-]+/g, ' ').trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function ServerActivity() {
  const id = useServerId();
  const [page, setPage] = useState(1);
  const { data, isError } = useQuery({
    queryKey: serverKey(id, 'activity', String(page)),
    queryFn: () => fetchActivity(id, page),
    placeholderData: keepPreviousData,
  });

  return (
    <Screen title="Activity" back={`/server/${encodeURIComponent(id)}`}>
      <Section>
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load activity" text="Pull down to try again." /> : <SkeletonPanel rows={5} />
        ) : data.entries.length === 0 ? (
          <EmptyPanel title="No activity yet" text="Power actions, file changes and commands will show up here." />
        ) : (
          <div className="app-panel">
            {data.entries.map((entry) => (
              <div key={entry.id} className="app-row">
                <div className="app-row-main">
                  <div className="app-row-name">{describe(entry.action)}</div>
                  <div className="app-row-meta">
                    {[entry.detail, entry.user, formatRelative(entry.timestamp)].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {data && data.totalPages > 1 && (
        <div className="app-pager">
          <button className="app-button app-button--ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={16} /> Previous
          </button>
          <span>
            {page} / {data.totalPages}
          </span>
          <button className="app-button app-button--ghost" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
    </Screen>
  );
}
