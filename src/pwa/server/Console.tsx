import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, CornerDownLeft, Ellipsis, LoaderCircle, Search, X } from 'lucide-react';
import { sendCommand } from '../data';
import { useServerSocket, type ConsoleLine } from '../socket';
import { useAction, useDebouncedValue } from '../hooks';
import { Screen } from '../nav/Screen';
import { ActionSheet } from '../nav/Sheet';
import { BarButton, copyText } from '../ui';
import { useServerDetail, useServerId } from './shared';

const ConsoleLineRow = memo(function ConsoleLineRow({ line }: { line: ConsoleLine }) {
  return <div className={line.tone}>{line.text || '\u00A0'}</div>;
});

const ConsoleLines = memo(function ConsoleLines({
  lines,
  emptyMessage,
}: {
  lines: ConsoleLine[];
  emptyMessage: string;
}) {
  if (lines.length === 0) {
    return <span className="app-console-empty">{emptyMessage}</span>;
  }
  return (
    <>
      {lines.map((line) => (
        <ConsoleLineRow key={line.id} line={line} />
      ))}
    </>
  );
});

const HISTORY_KEY = 'pwa_console_history';

function readHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function ServerConsole() {
  const id = useServerId();
  const { data: server } = useServerDetail(id);
  const live = useServerSocket(id, { console: true });
  const scroller = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const [filter, setFilter] = useState<string | null>(null);
  const debouncedFilter = useDebouncedValue(filter, 200);
  const [command, setCommand] = useState('');
  const [menu, setMenu] = useState(false);
  const [history, setHistory] = useState<string[]>(readHistory);

  const offline = live.state === null || ['offline', 'stopped'].includes(live.state.toLowerCase());
  const disabled = Boolean(server?.suspended) || live.installing || offline;

  const send = useAction((value: string) => sendCommand(id, value), {
    error: 'Failed to send the command',
    onSuccess: (_, value) => {
      setCommand('');
      const next = [value, ...history.filter((h) => h !== value)].slice(0, 8);
      setHistory(next);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // History is a convenience only.
      }
    },
  });

  const visible = useMemo(() => {
    const q = debouncedFilter?.trim().toLowerCase();
    return q ? live.lines.filter((l) => l.text.toLowerCase().includes(q)) : live.lines;
  }, [live.lines, debouncedFilter]);

  useEffect(() => {
    const el = scroller.current;
    if (el && follow) el.scrollTop = el.scrollHeight;
  }, [visible, follow]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (atBottom !== follow) setFollow(atBottom);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = command.trim();
    if (value && !send.isPending && !disabled) send.mutate(value);
  };

  const placeholder = server?.suspended
    ? 'This server is suspended.'
    : !live.connected
      ? 'Connecting to the console…'
      : offline
        ? 'The server is offline. Start it to see its output.'
        : 'Waiting for output…';

  return (
    <Screen
      title="Console"
      back={`/server/${encodeURIComponent(id)}`}
      fill
      actions={
        <>
          <BarButton label="Filter output" onClick={() => setFilter(filter === null ? '' : null)}>
            {filter === null ? <Search size={19} /> : <X size={19} />}
          </BarButton>
          <BarButton label="Console options" onClick={() => setMenu(true)}>
            <Ellipsis size={20} />
          </BarButton>
        </>
      }
    >
      {filter !== null && (
        <label className="app-search app-search--bar">
          <Search size={16} />
          <input autoFocus type="search" placeholder="Filter output" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
      )}

      <div className="app-terminal" ref={scroller} onScroll={onScroll}>
        <ConsoleLines lines={visible} emptyMessage={debouncedFilter ? 'No line matches this filter.' : placeholder} />
      </div>

      {!follow && (
        <button
          className="app-jump"
          onClick={() => {
            setFollow(true);
            const el = scroller.current;
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
          }}
        >
          <ArrowDown size={14} /> Latest
        </button>
      )}

      {history.length > 0 && !disabled && (
        <div className="app-chips">
          {history.map((h) => (
            <button key={h} className="app-chip" onClick={() => setCommand(h)}>
              {h}
            </button>
          ))}
        </div>
      )}

      <form className="app-console-form" onSubmit={submit}>
        <input
          className="app-input"
          placeholder={disabled ? 'Console unavailable' : 'Type a command'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          value={command}
          disabled={disabled}
          onChange={(e) => setCommand(e.target.value)}
        />
        <button className="app-icon-button" type="submit" aria-label="Send" disabled={disabled || !command.trim() || send.isPending}>
          {send.isPending ? <LoaderCircle size={16} className="app-spin" /> : <CornerDownLeft size={16} />}
        </button>
      </form>

      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title="Console"
        actions={[
          { label: 'Copy output', onSelect: () => copyText(visible.map((l) => l.text).join('\n'), 'Output copied') },
          { label: follow ? 'Stop following output' : 'Follow output', onSelect: () => setFollow(!follow) },
          { label: 'Clear console', destructive: true, onSelect: () => live.clearConsole() },
        ]}
      />
    </Screen>
  );
}
