import {
  Coins,
  Cpu,
  HardDrive,
  Infinity as InfinityIcon,
  MemoryStick,
  Server,
  Shield,
  Snowflake,
  Star,
} from 'lucide-react';

// Shared presentation for advent calendar rewards (user page + admin page).
// `unit` describes what the `amount` field means for each reward type.
export const ADVENT_REWARD_TYPES = [
  { id: 'nothing', label: 'Empty box', icon: Snowflake, color: 'text-th-muted', unit: '' },
  { id: 'coins', label: 'Coins', icon: Coins, color: 'text-emerald-400', unit: 'coins' },
  { id: 'servers', label: 'Server slots', icon: Server, color: 'text-sky-400', unit: 'slots' },
  { id: 'ram', label: 'RAM', icon: MemoryStick, color: 'text-sky-400', unit: 'MB' },
  { id: 'disk', label: 'Disk', icon: HardDrive, color: 'text-sky-400', unit: 'MB' },
  { id: 'cpu', label: 'CPU', icon: Cpu, color: 'text-sky-400', unit: '%' },
  { id: 'auto_renew', label: 'Auto Renew', icon: InfinityIcon, color: 'text-blue-400', unit: 'days' },
  { id: 'upgraded_pack', label: 'Upgraded Pack', icon: Star, color: 'text-purple-400', unit: 'days' },
  { id: 'god_pack', label: 'God Pack', icon: Shield, color: 'text-amber-400', unit: 'days' },
];

export const ADVENT_REWARD_BY_TYPE = Object.fromEntries(ADVENT_REWARD_TYPES.map((t) => [t.id, t]));

export function rewardMeta(type) {
  return ADVENT_REWARD_BY_TYPE[type] || ADVENT_REWARD_BY_TYPE.nothing;
}

// Rarity tier from the per-day probability, matching the Discord embed colours.
export function rarityOf(probability, type) {
  if (type === 'nothing') return { label: 'Empty', className: 'text-th-muted border-th-line bg-th-raised' };
  if (probability < 0.01) return { label: 'Legendary', className: 'text-amber-300 border-amber-500/30 bg-amber-500/10' };
  if (probability < 0.05) return { label: 'Epic', className: 'text-purple-300 border-purple-500/30 bg-purple-500/10' };
  return { label: 'Common', className: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' };
}

export function formatPercent(probability) {
  const pct = (probability || 0) * 100;
  if (pct === 0) return '0 %';
  if (pct >= 99.95) return '~100 %';
  return `${pct < 1 ? pct.toFixed(2) : pct.toFixed(1)} %`;
}

export function formatCoins(value) {
  return Math.round(value || 0).toLocaleString('en-US');
}
