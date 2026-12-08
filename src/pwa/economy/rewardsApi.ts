import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';
import { httpGet, httpSend } from '../http';
import type { RankEntry } from './billingApi';

/* ───────────── Daily rewards ───────────── */

export interface DailyStatus {
  canClaim: boolean;
  currentStreak: number;
  longestStreak: number;
  projectedStreak: number;
  streakWillMaintain: boolean;
  willUseProtection: boolean;
  nextReward: number;
  protectionDays: number;
  totalCoinsEarned: number;
}

export async function fetchDaily(): Promise<DailyStatus> {
  const d = asRecord(await httpGet('/daily-rewards/status'));
  return {
    canClaim: d.canClaim === true,
    currentStreak: asNumber(d.currentStreak),
    longestStreak: asNumber(d.longestStreak),
    projectedStreak: asNumber(d.projectedStreak),
    streakWillMaintain: d.streakWillMaintain !== false,
    willUseProtection: d.willUseProtection === true,
    nextReward: asNumber(asRecord(d.nextReward).amount ?? d.nextReward),
    protectionDays: asNumber(d.streakProtection),
    totalCoinsEarned: asNumber(d.totalCoinsEarned),
  };
}

export interface DailyClaim {
  reward: number;
  streak: number;
  milestone: string;
  protectionUsed: boolean;
}

export async function claimDaily(): Promise<DailyClaim> {
  const d = asRecord(await httpSend('post', '/daily-rewards/claim'));
  return {
    reward: asNumber(d.reward),
    streak: asNumber(d.streak),
    milestone: asString(d.milestoneMessage),
    protectionUsed: d.streakProtectionUsed === true,
  };
}

export type ProtectionLevel = 'bronze' | 'silver' | 'gold';

/** Mirrors the server's fixed streak-protection offer. */
export const PROTECTION_LEVELS: { level: ProtectionLevel; days: number; price: number }[] = [
  { level: 'bronze', days: 1, price: 100 },
  { level: 'silver', days: 3, price: 250 },
  { level: 'gold', days: 7, price: 500 },
];

export const buyProtection = (level: ProtectionLevel) => httpSend('post', '/daily-rewards/protection', { level });

export async function fetchStreakLeaderboard(): Promise<RankEntry[]> {
  const raw = await httpGet('/daily-rewards/leaderboard', { limit: 10 });
  return asRecordList(raw).map((item, index) => {
    const e = asRecord(item);
    return { rank: index + 1, username: asString(e.username), value: asNumber(e.currentStreak) };
  });
}

/* ───────────── Advent calendar ───────────── */

export interface AdventDay {
  day: number;
  status: 'locked' | 'available' | 'opened' | 'missed';
  reward: { label: string; type: string; description: string } | null;
}

export interface Advent {
  enabled: boolean;
  phase: 'upcoming' | 'active' | 'ended';
  today: number | null;
  nextUnlockAt: string | null;
  openedCount: number;
  days: AdventDay[];
}

function parseAdventReward(value: unknown): AdventDay['reward'] {
  const r = asRecord(value);
  if (!r.label && !r.type) return null;
  return { label: asString(r.label), type: asString(r.type), description: asString(r.description) };
}

export async function fetchAdvent(): Promise<Advent | null> {
  try {
    const result = await apiClient.GET('/api/v5/advent-calendar');
    const raw = asRecord(unwrapApiResponse(result, 'Failed to load advent calendar'));
    const phase = asString(raw.phase);
    return {
      enabled: raw.enabled !== false,
      phase: phase === 'active' || phase === 'ended' ? phase : 'upcoming',
      today: raw.today == null ? null : asNumber(raw.today),
      nextUnlockAt: asString(raw.nextUnlockAt) || null,
      openedCount: asNumber(raw.openedCount),
      days: asRecordList(raw.days).map((item) => {
        const d = asRecord(item);
        const status = asString(d.status);
        return {
          day: asNumber(d.day),
          status: status === 'available' || status === 'opened' || status === 'missed' ? status : 'locked',
          reward: parseAdventReward(d.reward),
        };
      }),
    };
  } catch (error) {
    // 404 means the calendar is switched off on this instance.
    if (asNumber(asRecord(asRecord(error).response).status) === 404) return null;
    throw error;
  }
}

export async function openAdventDay(day: number): Promise<{ label: string; type: string; description: string }> {
  const result = await apiClient.POST('/api/v5/advent-calendar/open', { body: { day } });
  const raw = asRecord(unwrapApiResponse(result, 'Failed to open advent day'));
  return parseAdventReward(raw.reward) ?? { label: 'Nothing this time', type: 'nothing', description: '' };
}

/* ───────────── AFK ───────────── */

export async function fetchAfkConfig(): Promise<{ enabled: boolean; dailyCap: number }> {
  const raw = asRecord(await httpGet('/afk/config'));
  return { enabled: raw.enabled !== false, dailyCap: asNumber(raw.dailyCap) };
}
