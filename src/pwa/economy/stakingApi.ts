import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';

export interface SavingPlan {
  id: string;
  name: string;
  apy: number;
  lockDays: number;
  penaltyPercent: number;
  minAmount: number;
}

export interface Stake {
  id: string;
  planId: string;
  planName: string;
  amount: number;
  rewards: number;
  status: string;
  createdAt: number;
  unlocksAt: number | null;
}

export interface Saving {
  enabled: boolean;
  totalStaked: number;
  totalRewards: number;
  available: number;
  plans: SavingPlan[];
  stakes: Stake[];
}

export async function fetchSaving(): Promise<Saving> {
  const [summaryRaw, plansRaw, stakesRaw] = await Promise.all([
    apiClient.GET('/api/staking/summary').then((r) => unwrapApiResponse(r, 'Failed to load staking summary')),
    apiClient.GET('/api/staking/plans').then((r) => unwrapApiResponse(r, 'Failed to load staking plans')),
    apiClient.GET('/api/staking/stakes').then((r) => unwrapApiResponse(r, 'Failed to load stakes')),
  ]);
  const summary = asRecord(summaryRaw);
  const plans = Object.values(asRecord(plansRaw)).map((item) => {
    const p = asRecord(item);
    return {
      id: asString(p.id),
      name: asString(p.name),
      apy: asNumber(p.apy),
      lockDays: Math.round(asNumber(p.minDuration) / 86_400_000),
      penaltyPercent: asNumber(p.penaltyPercent),
      minAmount: asNumber(p.minAmount),
    };
  });
  const stakes = (Array.isArray(stakesRaw) ? stakesRaw : asRecordList(asRecord(stakesRaw).data ?? asRecord(stakesRaw).stakes)).map((item) => {
    const s = asRecord(item);
    const plan = asRecord(s.planDetails);
    const lock = asNumber(plan.minDuration);
    const created = asNumber(s.createdAt);
    return {
      id: asString(s.id),
      planId: asString(s.planId),
      planName: asString(plan.name) || plans.find((p) => p.id === asString(s.planId))?.name || 'Saving',
      amount: asNumber(s.amount),
      rewards: asNumber(s.accruedRewards),
      status: asString(s.status),
      createdAt: created,
      unlocksAt: lock > 0 ? created + lock : null,
    };
  });
  return {
    enabled: summary.enabled !== false,
    totalStaked: asNumber(summary.totalStaked),
    totalRewards: asNumber(summary.totalRewards),
    available: asNumber(summary.availableBalance),
    plans,
    stakes,
  };
}

export const createStake = async (planId: string, amount: number): Promise<unknown> => {
  const result = await apiClient.POST('/api/staking/stakes', { body: { planId, amount } });
  return unwrapApiResponse(result, 'Failed to create stake');
};

export const claimStake = async (stakeId: string): Promise<unknown> => {
  const result = await apiClient.POST('/api/staking/stakes/{stakeId}/claim', {
    params: { path: { stakeId } },
  });
  return unwrapApiResponse(result, 'Failed to claim stake');
};
