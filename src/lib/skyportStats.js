/**
 * Normalizes WebSocket `stats` payloads from Skyport's `skyportd` daemon
 * (JSON object with Docker stats strings) as well as legacy JSON-string payloads.
 */

const UNIT_MULTIPLIERS = {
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

export function parseByteString(value) {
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

export function parseCpuPercent(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'string') {
    return 0;
  }
  const parsed = Number.parseFloat(value.replace('%', '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseSlashPair(value) {
  if (typeof value !== 'string' || !value.includes('/')) {
    return [0, 0];
  }
  const [first, second] = value.split('/');
  return [parseByteString(first), parseByteString(second)];
}

export function parseSkyportStats(rawArg) {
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

  if (!data || typeof data !== 'object') {
    return null;
  }

  // Skyport `skyportd` native object format
  if ('stats' in data || 'running' in data || 'server' in data) {
    const dockerStats = data.stats && typeof data.stats === 'object' ? data.stats : {};
    const cpuPercent = parseCpuPercent(dockerStats.CPUPerc);
    const [memoryBytes] = parseSlashPair(dockerStats.MemUsage);
    const [rxBytes, txBytes] = parseSlashPair(dockerStats.NetIO);
    const diskBytes = Number(data.disk_bytes) || 0;
    const state = data.state || (data.running ? 'running' : 'offline');

    return {
      cpuPercent,
      memoryBytes,
      diskBytes,
      rxBytes,
      txBytes,
      state,
      running: Boolean(data.running ?? state === 'running'),
      uptime: data.uptime ?? 0,
    };
  }

  // Legacy Wings JSON format fallback
  return {
    cpuPercent: Number(data.cpu_absolute) || 0,
    memoryBytes: Number(data.memory_bytes) || 0,
    diskBytes: Number(data.disk_bytes) || 0,
    rxBytes: Number(data.network?.rx_bytes) || 0,
    txBytes: Number(data.network?.tx_bytes) || 0,
    state: data.state || null,
    running: data.state === 'running',
    uptime: data.uptime ?? 0,
  };
}
