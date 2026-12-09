import { useCallback, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { parseSkyportStats } from '@/lib/skyportStats';
import { fetchSocketCredentials } from './data';

/*
 * Live connection to a server (power state, resource usage, console).
 * One WebSocket per server, shared by every screen showing it and closed a
 * few seconds after the last one goes away.
 */

interface SocketMessage {
  event: string;
  args: unknown[];
}

function parseMessage(raw: unknown): SocketMessage | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    return {
      event: typeof record.event === 'string' ? record.event : '',
      args: Array.isArray(record.args) ? record.args : [],
    };
  } catch {
    return null;
  }
}

// eslint-disable-next-line no-control-regex
const ANSI_PATTERN = /\u001b\[[0-9;?]*[A-Za-z]/g;

export function cleanLine(line: string): string {
  return line.replace(ANSI_PATTERN, '').replace(/\r/g, '');
}

export interface LiveStats {
  cpu: number;
  memoryBytes: number;
  diskBytes: number;
  rxRate: number;
  txRate: number;
  uptime: string;
}

export interface ConsoleLine {
  id: number;
  text: string;
}

export interface ServerSocket {
  state: string | null;
  installing: boolean;
  stats: LiveStats | null;
  /** Recent CPU % and memory bytes, oldest first, for sparklines. */
  history: { cpu: number[]; memory: number[] };
  lines: ConsoleLine[];
  connected: boolean;
  error: string | null;
  eulaPrompt: boolean;
}

const MAX_LINES = 500;
const MAX_HISTORY = 40;

function formatUptime(raw: unknown): string {
  if (typeof raw === 'string' && raw) return raw;
  const ms = typeof raw === 'number' ? raw : 0;
  if (ms <= 0) return '';
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${total % 60}s`;
}

const EMPTY: ServerSocket = {
  state: null,
  installing: false,
  stats: null,
  history: { cpu: [], memory: [] },
  lines: [],
  connected: false,
  error: null,
  eulaPrompt: false,
};

class Connection {
  snapshot: ServerSocket = EMPTY;
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private disposed = false;
  private lineId = 0;
  private prevNet: { rx: number; tx: number; at: number } | null = null;

  constructor(private readonly id: string) {}

  private update(patch: Partial<ServerSocket>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.closeTimer) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
    if (!this.socket && !this.retry) {
      this.disposed = false;
      void this.connect();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.closeTimer = setTimeout(() => this.close(), 5000);
      }
    };
  }

  send(event: string, args: unknown[] = []) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ event, args }));
    }
  }

  clearConsole() {
    this.update({ lines: [] });
  }

  dismissEula() {
    this.update({ eulaPrompt: false });
  }

  private pushLines(text: string) {
    const entries = cleanLine(text)
      .split('\n')
      .map((t) => ({ id: this.lineId++, text: t }));
    const eula = entries.some((e) => e.text.toLowerCase().includes('agree to the eula'));
    this.update({
      lines: [...this.snapshot.lines, ...entries].slice(-MAX_LINES),
      ...(eula ? { eulaPrompt: true } : {}),
    });
  }

  private async reauth() {
    try {
      const creds = await fetchSocketCredentials(this.id);
      this.send('auth', [creds.token]);
    } catch {
      // The socket closes on expiry and reconnects with fresh credentials.
    }
  }

  private async connect() {
    try {
      const creds = await fetchSocketCredentials(this.id);
      if (this.disposed) return;
      const ws = new WebSocket(creds.socket);
      this.socket = ws;

      ws.onopen = () => ws.send(JSON.stringify({ event: 'auth', args: [creds.token] }));

      ws.onmessage = (event: MessageEvent) => {
        const message = parseMessage(event.data);
        if (!message) return;
        switch (message.event) {
          case 'auth success':
            this.attempts = 0;
            this.update({ connected: true, error: null });
            this.send('send logs');
            this.send('send stats');
            break;
          case 'console output':
          case 'daemon message':
          case 'install output':
            this.pushLines(String(message.args[0] ?? ''));
            break;
          case 'status': {
            const installing = Boolean((message.args[1] as { is_installing?: boolean } | undefined)?.is_installing);
            if (typeof message.args[0] === 'string') this.update({ state: message.args[0], installing });
            break;
          }
          case 'install started':
            this.update({ installing: true });
            break;
          case 'install completed':
            this.update({ installing: false });
            break;
          case 'stats':
            this.onStats(message.args[0]);
            break;
          case 'token expiring':
            void this.reauth();
            break;
          case 'daemon error':
          case 'jwt error':
            this.update({ error: String(message.args[0] ?? 'Connection error') });
            break;
        }
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.socket = null;
        this.update({ connected: false });
        this.scheduleRetry();
      };
    } catch {
      if (this.disposed) return;
      this.update({ error: 'Unable to reach this server' });
      this.scheduleRetry();
    }
  }

  private onStats(raw: unknown) {
    const parsed = parseSkyportStats(raw);
    if (!parsed) return;
    const now = Date.now();
    const rx = Number(parsed.rxBytes) || 0;
    const tx = Number(parsed.txBytes) || 0;
    let rxRate = 0;
    let txRate = 0;
    if (this.prevNet && now > this.prevNet.at) {
      const seconds = Math.max((now - this.prevNet.at) / 1000, 0.25);
      if (rx >= this.prevNet.rx) rxRate = (rx - this.prevNet.rx) / seconds;
      if (tx >= this.prevNet.tx) txRate = (tx - this.prevNet.tx) / seconds;
    }
    this.prevNet = { rx, tx, at: now };
    const cpu = Number(parsed.cpuPercent) || 0;
    const memoryBytes = Number(parsed.memoryBytes) || 0;
    this.update({
      ...(parsed.state ? { state: String(parsed.state) } : {}),
      stats: {
        cpu,
        memoryBytes,
        diskBytes: Number(parsed.diskBytes) || 0,
        rxRate,
        txRate,
        uptime: formatUptime(parsed.uptime),
      },
      history: {
        cpu: [...this.snapshot.history.cpu, cpu].slice(-MAX_HISTORY),
        memory: [...this.snapshot.history.memory, memoryBytes].slice(-MAX_HISTORY),
      },
    });
  }

  private scheduleRetry() {
    if (this.disposed) return;
    this.attempts += 1;
    // Backoff capped at 15s; credentials are fetched again on every attempt.
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.connect();
    }, Math.min(1000 * 2 ** this.attempts, 15_000));
  }

  private close() {
    this.disposed = true;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const current = this.socket;
    this.socket = null;
    current?.close();
    connections.delete(this.id);
  }
}

const connections = new Map<string, Connection>();

function connectionFor(id: string): Connection {
  let connection = connections.get(id);
  if (!connection) {
    connection = new Connection(id);
    connections.set(id, connection);
  }
  return connection;
}

export interface ServerSocketControls extends ServerSocket {
  clearConsole: () => void;
  dismissEula: () => void;
}

/** Live data for one server. Screens showing the same server share one connection. */
export function useServerSocket(id: string): ServerSocketControls {
  const connection = connectionFor(id);
  const subscribe = useCallback((listener: () => void) => connection.subscribe(listener), [connection]);
  const snapshot = useSyncExternalStore(subscribe, () => connection.snapshot);
  return {
    ...snapshot,
    clearConsole: () => connection.clearConsole(),
    dismissEula: () => connection.dismissEula(),
  };
}

/** One-shot probe of a server's power state, used by server lists. */
async function probeServerState(id: string): Promise<string> {
  const live = connections.get(id)?.snapshot.state;
  if (live) return live;
  const creds = await fetchSocketCredentials(id);
  return new Promise((resolve) => {
    const ws = new WebSocket(creds.socket);
    const finish = (value: string) => {
      clearTimeout(timer);
      ws.onclose = null;
      ws.close();
      resolve(value);
    };
    const timer = setTimeout(() => finish('offline'), 4000);
    ws.onopen = () => ws.send(JSON.stringify({ event: 'auth', args: [creds.token] }));
    ws.onmessage = (event: MessageEvent) => {
      const message = parseMessage(event.data);
      if (!message) return;
      if (message.event === 'auth success') {
        ws.send(JSON.stringify({ event: 'send stats', args: [] }));
      } else if (message.event === 'status' && typeof message.args[0] === 'string') {
        finish(message.args[0]);
      } else if (message.event === 'stats') {
        const parsed = parseSkyportStats(message.args[0]);
        if (parsed?.state) finish(String(parsed.state));
      }
    };
    ws.onerror = () => finish('offline');
    ws.onclose = () => finish('offline');
  });
}

export function useServerState(id: string, enabled: boolean): string | null {
  const { data } = useQuery({
    queryKey: ['pwa', 'server-state', id],
    queryFn: () => probeServerState(id).catch(() => 'offline'),
    enabled,
    staleTime: 20_000,
    refetchInterval: enabled ? 30_000 : false,
  });
  return data ?? null;
}
