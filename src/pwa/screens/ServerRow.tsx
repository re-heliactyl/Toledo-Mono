import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { ServerSummary } from '../data';
import { useServerState } from '../socket';
import { describeState, Status } from '../ui';
import { useIsTopScreen } from '../nav/Stack';

export const ServerRow = memo(function ServerRow({ server }: { server: ServerSummary }) {
  const isTop = useIsTopScreen();
  const state = useServerState(server.id, isTop && !server.suspended && !server.installing && !server.shared);
  const meta = server.shared
    ? 'Shared with you'
    : [server.address, server.software].filter(Boolean).join(' · ') || 'No allocation';

  return (
    <Link to={`/server/${encodeURIComponent(server.id)}`} className="app-row app-row--link">
      <div className="app-row-main">
        <div className="app-row-name">{server.name}</div>
        <div className="app-row-meta">{meta}</div>
      </div>
      {!server.shared && <Status info={describeState(state, server)} />}
      <ChevronRight size={16} className="app-row-chevron" />
    </Link>
  );
});
