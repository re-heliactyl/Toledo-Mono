import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import { useDashboard } from '../queries';
import { useDebouncedValue } from '../hooks';
import { Screen } from '../nav/Screen';
import { BarButton, EmptyPanel, Section, SkeletonPanel } from '../ui';
import { ServerRow } from './ServerRow';

export function Servers() {
  const navigate = useNavigate();
  const { data, isError } = useDashboard();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 200);

  const { owned, shared } = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const match = (name: string, id: string) => !q || name.toLowerCase().includes(q) || id.toLowerCase().includes(q);
    const all = data?.servers ?? [];
    return {
      owned: all.filter((s) => !s.shared && match(s.name, s.id)),
      shared: all.filter((s) => s.shared && match(s.name, s.id)),
    };
  }, [data, debouncedQuery]);

  const total = data?.servers.length ?? 0;

  return (
    <Screen
      title="Servers"
      subtitle={data ? `${total} server${total === 1 ? '' : 's'}` : undefined}
      actions={
        <BarButton label="New server" onClick={() => navigate('/servers/new')}>
          <Plus size={21} />
        </BarButton>
      }
    >
      {total > 3 && (
        <label className="app-search app-appear">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by name or identifier"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoCorrect="off"
            autoCapitalize="off"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery('')}>
              <X size={14} />
            </button>
          )}
        </label>
      )}

      {isError && !data ? (
        <EmptyPanel title="Couldn't load your servers" text="Pull down to try again." />
      ) : !data ? (
        <Section>
          <SkeletonPanel />
        </Section>
      ) : total === 0 ? (
        <Section>
          <EmptyPanel
            title="No servers yet"
            text="Create your first server in a few taps."
            action={
              <button className="app-button app-button--primary" onClick={() => navigate('/servers/new')}>
                <Plus size={16} /> New server
              </button>
            }
          />
        </Section>
      ) : owned.length === 0 && shared.length === 0 ? (
        <Section>
          <EmptyPanel title="No match" text={`Nothing matches "${debouncedQuery.trim()}".`} />
        </Section>
      ) : (
        <>
          {owned.length > 0 && (
            <Section title="Your servers">
              <div className="app-panel">
                {owned.map((server) => (
                  <ServerRow key={server.id} server={server} />
                ))}
              </div>
            </Section>
          )}
          {shared.length > 0 && (
            <Section title="Shared with you" delayed>
              <div className="app-panel">
                {shared.map((server) => (
                  <ServerRow key={server.id} server={server} />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}
