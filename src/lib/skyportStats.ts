/**
 * Normalizes WebSocket `stats` payloads from Skyport's `skyportd` daemon
 * (JSON object with Docker stats strings) as well as legacy JSON-string payloads.
 */

const UNIT_MULTIPLIERS: Record<string, number> = {
  b: 1,
  kb: 1000,
  kib: 1024,
  mb: 1000 ** 2,
  mib: 1024 ** 2,
  gb: 1000 ** 3,
  gib: 1024 ** 3,
  tb: 1000 ** 4,
  tib: 1024 ** 4,
};

export function parseByteString(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'string') {
    return 0;
  }
  const match = value.trim().match(/^([\d.]+)\s*([a-zA-Z]+)?$/);
  if (!match) {
    return 0;
  }
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) {
    return 0;
  }
  const unit = (match[2] || 'b').toLowerCase();
  const multiplier = UNIT_MULTIPLIERS[unit] ?? 1;
  return num * multiplier;
}

export function parseCpuPercent(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'string') {
    return 0;
  }
  const parsed = Number.parseFloat(value.replace('%', '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseSlashPair(value: unknown): [number, number] {
  if (typeof value !== 'string' || !value.includes('/')) {
    return [0, 0];
  }
  const [first, second] = value.split('/');
  return [parseByteString(first), parseByteString(second)];
}

export interface SkyportStats {
  cpuPercent: number;
  memoryBytes: number;
  diskBytes: number;
  rxBytes: number;
  txBytes: number;
  state: string | null;
  running: boolean;
  uptime: number | string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseSkyportStats(rawArg: unknown): SkyportStats | null {
  if (rawArg === undefined || rawArg === null) {
    return null;
  }

  let data = rawArg;
  if (typeof rawArg === 'string') {
    try {
      data = JSON.parse(rawArg);
    } catch {
      return null;
    }
  }

  if (!isRecord(data)) {
    return null;
  }

  // Skyport `skyportd` native object format
  if ('stats' in data || 'running' in data || 'server' in data) {
    const dockerStats = isRecord(data.stats) ? data.stats : {};
    const cpuPercent = parseCpuPercent(dockerStats.CPUPerc);
    const [memoryBytes] = parseSlashPair(dockerStats.MemUsage);
    const [rxBytes, txBytes] = parseSlashPair(dockerStats.NetIO);
    const diskBytes = Number(data.disk_bytes) || 0;
    const state = typeof data.state === 'string' && data.state ? data.state : (data.running ? 'running' : 'offline');

    return {
      cpuPercent,
      memoryBytes,
      diskBytes,
      rxBytes,
      txBytes,
      state,
      running: Boolean(data.running ?? state === 'running'),
      uptime: typeof data.uptime === 'string' || typeof data.uptime === 'number' ? data.uptime : 0,
    };
  }

  // Legacy Wings JSON format fallback
  const network = isRecord(data.network) ? data.network : {};
  return {
    cpuPercent: Number(data.cpu_absolute) || 0,
    memoryBytes: Number(data.memory_bytes) || 0,
    diskBytes: Number(data.disk_bytes) || 0,
    rxBytes: Number(network.rx_bytes) || 0,
    txBytes: Number(network.tx_bytes) || 0,
    state: typeof data.state === 'string' && data.state ? data.state : null,
    running: data.state === 'running',
    uptime: typeof data.uptime === 'string' || typeof data.uptime === 'number' ? data.uptime : 0,
  };
}
