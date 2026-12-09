import { useCallback, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError } from '@/lib/api/client';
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
const ERROR_LINE_PATTERN = /\b(error|exception|fatal|severe)\b/;
const WARN_LINE_PATTERN = /\bwarn(ing)?\b/;

export function cleanLine(line: string): string {
  return line.replace(ANSI_PATTERN, '').replace(/\r/g, '');
}

export type ConsoleLineTone = '' | 'app-line--error' | 'app-line--warn' | 'app-line--dim';

export function computeLineTone(text: string): ConsoleLineTone {
  const lower = text.toLowerCase();
  if (ERROR_LINE_PATTERN.test(lower)) return 'app-line--error';
  if (WARN_LINE_PATTERN.test(lower)) return 'app-line--warn';
  if (text.startsWith('>') || text.startsWith('[Skyport')) return 'app-line--dim';
  return '';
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
  tone: ConsoleLineTone;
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
const MAX_CONCURRENT_PROBES = 4;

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

function getErrorStatus(error: unknown): number | null {
  if (error instanceof ApiClientError) return error.status;
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status: unknown }).status;
    return typeof status === 'number' ? status : null;
  }
  return null;
}

function isNetworkPaused(): boolean {
  const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return hidden || offline;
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

type SubscriptionChannel = 'overview' | 'console';

class Connection {
  snapshot: ServerSocket = EMPTY;
  overviewSnapshot: ServerSocket = EMPTY;
  consoleSnapshot: ServerSocket = EMPTY;

  private overviewListeners = new Set<() => void>();
  private consoleListeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private connecting = false;
  private connectSeq = 0;
  private attempts = 0;
  private disposed = false;
  private terminalError = false;
  private waitingForResume = false;
  private resumeListenersAttached = false;
  private logsRequested = false;
  private lineId = 0;
  private pendingLines: ConsoleLine[] = [];
  private pendingEula = false;
  private flushHandle: number | null = null;
  private flushViaRaf = false;
  private prevNet: { rx: number; tx: number; at: number } | null = null;

  constructor(private readonly id: string) {}

  private get totalListeners(): number {
    return this.overviewListeners.size + this.consoleListeners.size;
  }

  private readonly handleEnvironmentChange = () => {
    if (this.disposed || this.terminalError) return;
    if (isNetworkPaused()) {
      if (this.retry) {
        clearTimeout(this.retry);
        this.retry = null;
        this.waitingForResume = true;
      }
      return;
    }
    if (this.waitingForResume && !this.socket && !this.connecting && this.totalListeners > 0) {
      this.waitingForResume = false;
      this.attempts = 0;
      void this.connect();
    }
  };

  private attachResumeListeners() {
    if (this.resumeListenersAttached) return;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleEnvironmentChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleEnvironmentChange);
      window.addEventListener('offline', this.handleEnvironmentChange);
    }
    this.resumeListenersAttached = true;
  }

  private detachResumeListeners() {
    if (!this.resumeListenersAttached) return;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleEnvironmentChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleEnvironmentChange);
      window.removeEventListener('offline', this.handleEnvironmentChange);
    }
    this.resumeListenersAttached = false;
  }

  private detachSocket(ws: WebSocket) {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
  }

  private cancelScheduledFlush() {
    if (this.flushHandle === null) return;
    if (this.flushViaRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.flushHandle);
    } else {
      clearTimeout(this.flushHandle);
    }
    this.flushHandle = null;
    this.flushViaRaf = false;
  }

  private update(patch: Partial<ServerSocket>, targets: { overview: boolean; console: boolean }) {
    this.snapshot = { ...this.snapshot, ...patch };
    if (targets.overview) {
      this.overviewSnapshot = { ...this.overviewSnapshot, ...patch };
      this.overviewListeners.forEach((listener) => listener());
    }
    if (targets.console) {
      this.consoleSnapshot = { ...this.consoleSnapshot, ...patch };
      this.consoleListeners.forEach((listener) => listener());
    }
  }

  subscribe(listener: () => void, channel: SubscriptionChannel): () => void {
    const set = channel === 'console' ? this.consoleListeners : this.overviewListeners;
    set.add(listener);

    if (this.closeTimer) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    this.attachResumeListeners();

    if (channel === 'console' && this.snapshot.connected && !this.logsRequested) {
      this.logsRequested = true;
      this.send('send logs');
    }

    if (!this.socket && !this.retry && !this.connecting && !this.terminalError) {
      this.disposed = false;
      if (isNetworkPaused()) {
        this.waitingForResume = true;
      } else {
        this.waitingForResume = false;
        void this.connect();
      }
    }

    return () => {
      set.delete(listener);
      if (this.totalListeners === 0) {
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
    this.cancelScheduledFlush();
    this.pendingLines = [];
    this.pendingEula = false;
    this.update({ lines: [] }, { overview: false, console: true });
  }

  dismissEula() {
    this.update({ eulaPrompt: false }, { overview: true, console: true });
  }

  private pushLines(text: string) {
    const entries: ConsoleLine[] = cleanLine(text)
      .split('\n')
      .map((t) => ({ id: this.lineId++, text: t, tone: computeLineTone(t) }));

    for (const entry of entries) {
      this.pendingLines.push(entry);
      if (!this.pendingEula && entry.text.toLowerCase().includes('agree to the eula')) {
        this.pendingEula = true;
      }
    }

    // Keep buffered lines bounded even if rAF is throttled while tab is hidden.
    if (this.pendingLines.length > MAX_LINES * 2) {
      this.pendingLines = this.pendingLines.slice(-MAX_LINES);
    }

    if (this.flushHandle === null) {
      if (typeof requestAnimationFrame === 'function') {
        this.flushViaRaf = true;
        this.flushHandle = requestAnimationFrame(() => this.flushPendingLines());
      } else {
        this.flushViaRaf = false;
        this.flushHandle = window.setTimeout(() => this.flushPendingLines(), 16);
      }
    }
  }

  private flushPendingLines() {
    this.flushHandle = null;
    this.flushViaRaf = false;
    if (this.disposed || this.pendingLines.length === 0) {
      this.pendingLines = [];
      this.pendingEula = false;
      return;
    }

    const batch = this.pendingLines;
    const triggerEula = this.pendingEula && !this.snapshot.eulaPrompt;
    this.pendingLines = [];
    this.pendingEula = false;

    const nextLines = [...this.snapshot.lines, ...batch].slice(-MAX_LINES);
    this.snapshot = {
      ...this.snapshot,
      lines: nextLines,
      ...(triggerEula ? { eulaPrompt: true } : {}),
    };
    this.consoleSnapshot = {
      ...this.consoleSnapshot,
      lines: nextLines,
      ...(triggerEula ? { eulaPrompt: true } : {}),
    };
    this.consoleListeners.forEach((listener) => listener());

    if (triggerEula) {
      this.overviewSnapshot = { ...this.overviewSnapshot, eulaPrompt: true };
      this.overviewListeners.forEach((listener) => listener());
    }
  }

  private async reauth() {
    try {
      const creds = await fetchSocketCredentials(this.id);
      if (this.disposed) return;
      this.send('auth', [creds.token]);
    } catch {
      // The socket closes on expiry and reconnects with fresh credentials.
    }
  }

  private async connect() {
    if (this.connecting || this.socket || this.disposed || this.terminalError) return;
    if (isNetworkPaused()) {
      this.waitingForResume = true;
      return;
    }

    this.connecting = true;
    const seq = ++this.connectSeq;

    try {
      const creds = await fetchSocketCredentials(this.id);
      if (this.disposed || seq !== this.connectSeq) return;

      const ws = new WebSocket(creds.socket);
      if (this.socket) {
        this.detachSocket(this.socket);
      }
      this.socket = ws;
      this.logsRequested = false;

      ws.onopen = () => {
        if (this.socket !== ws || this.disposed) return;
        ws.send(JSON.stringify({ event: 'auth', args: [creds.token] }));
      };

      ws.onmessage = (event: MessageEvent) => {
        if (this.socket !== ws || this.disposed) return;
        const message = parseMessage(event.data);
        if (!message) return;
        switch (message.event) {
          case 'auth success':
            this.attempts = 0;
            this.update({ connected: true, error: null }, { overview: true, console: true });
            if (this.consoleListeners.size > 0) {
              this.logsRequested = true;
              this.send('send logs');
            }
            this.send('send stats');
            break;
          case 'console output':
          case 'daemon message':
          case 'install output':
            this.pushLines(String(message.args[0] ?? ''));
            break;
          case 'status': {
            const installing = Boolean((message.args[1] as { is_installing?: boolean } | undefined)?.is_installing);
            if (typeof message.args[0] === 'string') {
              this.update({ state: message.args[0], installing }, { overview: true, console: true });
            }
            break;
          }
          case 'install started':
            this.update({ installing: true }, { overview: true, console: true });
            break;
          case 'install completed':
            this.update({ installing: false }, { overview: true, console: true });
            break;
          case 'stats':
            this.onStats(message.args[0]);
            break;
          case 'token expiring':
            void this.reauth();
            break;
          case 'daemon error':
          case 'jwt error':
            this.update({ error: String(message.args[0] ?? 'Connection error') }, { overview: true, console: true });
            break;
        }
      };

      ws.onerror = () => {
        // Browser fires onclose immediately after onerror; cleanup happens there.
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.detachSocket(ws);
        this.socket = null;
        this.logsRequested = false;
        this.update({ connected: false }, { overview: true, console: true });
        this.scheduleRetry();
      };
    } catch (error: unknown) {
      if (this.disposed || seq !== this.connectSeq) return;
      const status = getErrorStatus(error);
      if (status === 403 || status === 404) {
        this.terminalError = true;
        this.update(
          { error: status === 403 ? 'Access denied to this server' : 'Server not found' },
          { overview: true, console: true }
        );
        return;
      }
      this.update({ error: 'Unable to reach this server' }, { overview: true, console: true });
      this.scheduleRetry();
    } finally {
      if (seq === this.connectSeq) {
        this.connecting = false;
      }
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
    const nextState = parsed.state ? String(parsed.state) : undefined;
    const stateChanged = nextState !== undefined && nextState !== this.snapshot.state;

    const statsPatch: Partial<ServerSocket> = {
      ...(nextState !== undefined ? { state: nextState } : {}),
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
    };

    this.snapshot = { ...this.snapshot, ...statsPatch };
    this.overviewSnapshot = { ...this.overviewSnapshot, ...statsPatch };
    this.overviewListeners.forEach((listener) => listener());

    if (stateChanged) {
      this.consoleSnapshot = { ...this.consoleSnapshot, state: nextState };
      this.consoleListeners.forEach((listener) => listener());
    }
  }

  private scheduleRetry() {
    if (this.disposed || this.terminalError) return;
    if (isNetworkPaused()) {
      this.waitingForResume = true;
      return;
    }
    if (this.retry) return;
    this.attempts += 1;
    // Backoff capped at 15s; credentials are fetched again on every attempt.
    this.retry = setTimeout(() => {
      this.retry = null;
      if (this.disposed || this.terminalError) return;
      if (isNetworkPaused()) {
        this.waitingForResume = true;
        return;
      }
      void this.connect();
    }, Math.min(1000 * 2 ** this.attempts, 15_000));
  }

  private close() {
    this.disposed = true;
    this.connectSeq += 1;
    this.connecting = false;
    this.waitingForResume = false;
    this.logsRequested = false;
    this.cancelScheduledFlush();
    this.pendingLines = [];
    this.pendingEula = false;
    this.detachResumeListeners();
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const current = this.socket;
    this.socket = null;
    if (current) this.detachSocket(current);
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

export interface UseServerSocketOptions {
  /** Subscribe to console log output and request `send logs` from the daemon. */
  console?: boolean;
}

/** Live data for one server. Screens showing the same server share one connection. */
export function useServerSocket(id: string, options?: UseServerSocketOptions): ServerSocketControls {
  const wantConsole = options?.console === true;
  const connection = connectionFor(id);
  const subscribe = useCallback(
    (listener: () => void) => connection.subscribe(listener, wantConsole ? 'console' : 'overview'),
    [connection, wantConsole]
  );
  const getSnapshot = useCallback(
    () => (wantConsole ? connection.consoleSnapshot : connection.overviewSnapshot),
    [connection, wantConsole]
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  const clearConsole = useCallback(() => connection.clearConsole(), [connection]);
  const dismissEula = useCallback(() => connection.dismissEula(), [connection]);

  return {
    ...snapshot,
    clearConsole,
    dismissEula,
  };
}

interface QueuedProbe {
  run: () => void;
}

let activeProbes = 0;
const probeQueue: QueuedProbe[] = [];

function drainProbeQueue(): void {
  while (activeProbes < MAX_CONCURRENT_PROBES && probeQueue.length > 0) {
    const next = probeQueue.shift();
    if (next) {
      activeProbes += 1;
      next.run();
    }
  }
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function withProbeSlot<T>(signal: AbortSignal | undefined, task: () => Promise<T>): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const start = () => {
      if (signal?.aborted) {
        activeProbes = Math.max(0, activeProbes - 1);
        drainProbeQueue();
        reject(createAbortError());
        return;
      }
      task().then(
        (value) => {
          activeProbes = Math.max(0, activeProbes - 1);
          drainProbeQueue();
          resolve(value);
        },
        (error: unknown) => {
          activeProbes = Math.max(0, activeProbes - 1);
          drainProbeQueue();
          reject(error);
        }
      );
    };

    if (activeProbes < MAX_CONCURRENT_PROBES) {
      activeProbes += 1;
      start();
      return;
    }

    const onAbort = () => {
      const idx = probeQueue.indexOf(entry);
      if (idx !== -1) probeQueue.splice(idx, 1);
      reject(createAbortError());
    };

    const entry: QueuedProbe = {
      run: () => {
        signal?.removeEventListener('abort', onAbort);
        start();
      },
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    probeQueue.push(entry);
  });
}

/** One-shot probe of a server's power state, used by server lists. */
async function probeServerState(id: string, signal?: AbortSignal): Promise<string> {
  const live = connections.get(id)?.snapshot.state;
  if (live) return live;
  if (signal?.aborted) throw createAbortError();

  return withProbeSlot(signal, async () => {
    const liveAfterWait = connections.get(id)?.snapshot.state;
    if (liveAfterWait) return liveAfterWait;
    if (signal?.aborted) throw createAbortError();

    const creds = await fetchSocketCredentials(id);
    if (signal?.aborted) throw createAbortError();

    return new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(creds.socket);
      let settled = false;

      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };

      const finish = (value: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(createAbortError());
      };

      signal?.addEventListener('abort', onAbort, { once: true });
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
  });
}

export function useServerState(id: string, enabled: boolean): string | null {
  const { data } = useQuery({
    queryKey: ['pwa', 'server-state', id],
    queryFn: async ({ signal }) => {
      try {
        return await probeServerState(id, signal);
      } catch (error: unknown) {
        if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          throw error;
        }
        return 'offline';
      }
    },
    enabled,
    staleTime: 20_000,
    refetchInterval: enabled ? 30_000 : false,
  });
  return data ?? null;
}
