import { apiClient, unwrapApiResponse } from '@/lib/api';
import { asNumber, asRecord, asRecordList, asString } from '../data';

/** Leaves the app for a Stripe checkout page; Stripe sends the user back to /billing/…-success. */
function redirectTo(raw: unknown): void {
  const url = asString(asRecord(raw).url);
  if (!url) throw new Error('No checkout link was returned');
  window.location.href = url;
}

/* ───────────── Wallet & packs ───────────── */

export interface CoinPackage {
  amount: number;
  price: number;
  finalPrice: number;
  discountLabel: string | null;
}

export interface WalletInfo {
  coins: number;
  credit: number;
  packages: CoinPackage[];
}

export async function fetchWallet(): Promise<WalletInfo> {
  const result = await apiClient.GET('/api/v5/billing/info');
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load wallet'));
  const balances = asRecord(raw.balances);
  return {
    coins: asNumber(balances.coins),
    credit: asNumber(balances.credit_eur),
    packages: asRecordList(raw.coin_packages).map((item) => {
      const p = asRecord(item);
      const discount = asRecord(p.discount);
      return {
        amount: asNumber(p.amount),
        price: asNumber(p.price_eur),
        finalPrice: asNumber(p.discounted_price_eur ?? p.price_eur),
        discountLabel: asString(discount.label) || null,
      };
    }),
  };
}

export type PackType = 'auto_renew' | 'upgraded_pack' | 'god_pack';

export interface ActivePack {
  type: PackType;
  expiresAt: string;
  daysRemaining: number;
  status: string;
}

export interface PackStatus {
  prices: Record<PackType, number>;
  subscriptionDays: number;
  active: ActivePack[];
  hasGodPack: boolean;
  hasUpgradedPack: boolean;
}

const PACK_TYPES: PackType[] = ['auto_renew', 'upgraded_pack', 'god_pack'];

export async function fetchPacks(): Promise<PackStatus> {
  const result = await apiClient.GET('/api/bundles/status');
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load packs'));
  const prices = asRecord(raw.prices);
  const active = asRecord(raw.activePacks);
  return {
    prices: { auto_renew: asNumber(prices.auto_renew), upgraded_pack: asNumber(prices.upgraded_pack), god_pack: asNumber(prices.god_pack) },
    subscriptionDays: asNumber(raw.subscriptionDays) || 30,
    active: PACK_TYPES.filter((type) => active[type]).map((type) => {
      const p = asRecord(active[type]);
      return { type, expiresAt: asString(p.expiresAt), daysRemaining: asNumber(p.daysRemaining), status: asString(p.status) };
    }),
    hasGodPack: raw.hasGodPack === true,
    hasUpgradedPack: raw.hasUpgradedPack === true,
  };
}

/** Best automatic promotion per pack, when one applies to this user. */
export async function fetchPackPromotions(): Promise<Partial<Record<PackType, number>>> {
  const raw = asRecord(
    await apiClient
      .GET('/api/v5/promotions')
      .then((r) => unwrapApiResponse(r))
      .catch(() => ({}))
  );
  const bundles = asRecord(raw.bundles);
  const out: Partial<Record<PackType, number>> = {};
  for (const type of PACK_TYPES) {
    const entry = asRecord(bundles[type]);
    if (entry.finalPrice != null) out[type] = asNumber(entry.finalPrice);
  }
  return out;
}

export async function topUp(amountEur: number): Promise<void> {
  const result = await apiClient.POST('/api/v5/billing/checkout', {
    body: { amount_eur: amountEur, tosAccepted: true },
  });
  redirectTo(unwrapApiResponse(result, 'Failed to start checkout'));
}

export const buyCoins = async (amount: number): Promise<unknown> => {
  // Backend requireTosAcceptance middleware inspects tosAccepted before schema validation.
  const body: { package_id: number; tosAccepted: true } = { package_id: amount, tosAccepted: true };
  const result = await apiClient.POST('/api/v5/billing/purchase-coins', { body });
  return unwrapApiResponse(result, 'Failed to purchase coins');
};

export async function subscribePack(type: PackType): Promise<void> {
  // Backend requireSessionAndTos middleware inspects tosAccepted before schema validation.
  const body: { type: PackType; tosAccepted: true } = { type, tosAccepted: true };
  const result = await apiClient.POST('/api/bundles/create-checkout', { body });
  redirectTo(unwrapApiResponse(result, 'Failed to start checkout'));
}

export async function openBillingPortal(): Promise<void> {
  const result = await apiClient.GET('/api/bundles/portal');
  redirectTo(unwrapApiResponse(result, 'Failed to open billing portal'));
}

export const transferCoins = async (recipient: string, amount: number): Promise<unknown> => {
  const result = await apiClient.POST('/api/v5/billing/transfer-coins', {
    body: { recipientEmail: recipient, amount },
  });
  return unwrapApiResponse(result, 'Failed to transfer coins');
};

export async function verifyCheckout(sessionId: string, subscription: boolean): Promise<string> {
  try {
    if (subscription) {
      const result = await apiClient.GET('/api/bundles/verify-checkout', {
        params: { query: { session_id: sessionId } },
      });
      const raw = asRecord(unwrapApiResponse(result, 'Failed to verify checkout'));
      return `Your ${packName(asString(raw.type) as PackType)} is now active.`;
    }
    const result = await apiClient.GET('/api/v5/billing/verify-checkout', {
      params: { query: { session_id: sessionId } },
    });
    unwrapApiResponse(result, 'Failed to verify checkout');
    return 'Your payment went through and your balance has been updated.';
  } catch (error) {
    const message = asString(asRecord(asRecord(asRecord(error).response).data).error);
    if (message === 'This payment has already been processed') return 'This payment was already processed.';
    throw error;
  }
}

export function packName(type: PackType): string {
  return type === 'auto_renew' ? 'Auto Renew' : type === 'upgraded_pack' ? 'Upgraded Pack' : 'God Pack';
}

/* ───────────── Transactions, invoices, leaderboard ───────────── */

export interface Transaction {
  id: string;
  type: string;
  title: string;
  /** Signed, already formatted amount ("+120 coins", "-4.99 €"). */
  amount: string;
  positive: boolean;
  timestamp: string;
}

const RESOURCE_NAMES: Record<string, string> = { ram: 'memory', disk: 'storage', cpu: 'CPU', servers: 'server slot' };
const CURRENCY_TYPES = new Set(['credit_purchase', 'bundle_purchase', 'credit_spend', 'spend']);
const NEGATIVE_TYPES = new Set(['spend', 'credit_spend']);

function describeTransaction(type: string, d: Record<string, unknown>, description: string): string {
  switch (type) {
    case 'credit_purchase':
      return 'Balance top-up';
    case 'coin_purchase':
      return `${asNumber(d.package_amount).toLocaleString('en-US')} coins`;
    case 'transfer_sent':
      return `Sent to ${asString(d.to, 'someone')}`;
    case 'transfer_received':
      return `Received from ${asString(d.from, 'someone')}`;
    case 'store_purchase':
    case 'store purchase':
      return `Bought ${asNumber(d.amount) || 1}× ${RESOURCE_NAMES[asString(d.resource)] ?? asString(d.resource, 'resource')}`;
    case 'daily_claim':
    case 'daily claim':
      return `Daily reward · day ${asNumber(d.streak)}`;
    case 'advent_reward':
      return asString(d.description) || 'Advent calendar';
    case 'purchase':
      if (d.package_amount) return `${asNumber(d.package_amount).toLocaleString('en-US')} coins`;
      if (d.amount_eur) return 'Balance top-up';
      break;
  }
  return asString(d.description) || description || type.replace(/_/g, ' ');
}

export async function fetchTransactions(): Promise<Transaction[]> {
  const result = await apiClient.GET('/api/v5/billing/transactions');
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load transactions'));
  return asRecordList(raw.transactions).map((item) => {
    const t = asRecord(item);
    const type = asString(t.type);
    const d = asRecord(t.details);
    const value = asNumber(t.amount);
    const currency = CURRENCY_TYPES.has(type) || (type === 'purchase' && Boolean(d.amount_eur));
    const negative = value < 0 || NEGATIVE_TYPES.has(type);
    const sign = value === 0 ? '' : negative ? '-' : '+';
    const abs = Math.abs(value);
    return {
      id: asString(t.id),
      type,
      title: describeTransaction(type, d, asString(t.description)),
      amount: currency ? `${sign}${(abs / 100).toFixed(2)} €` : `${sign}${abs.toLocaleString('en-US')} coins`,
      positive: !negative && value !== 0,
      timestamp: asString(t.timestamp) || asString(t.createdAt),
    };
  });
}

export interface Invoice {
  id: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
}

export async function fetchInvoices(): Promise<Invoice[]> {
  const result = await apiClient.GET('/api/v5/billing/invoices');
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load invoices'));
  return asRecordList(raw.invoices).map((item) => {
    const i = asRecord(item);
    return { id: asString(i.id), date: asString(i.date), amount: asNumber(i.amount), currency: asString(i.currency, 'EUR'), description: asString(i.description) };
  });
}

export const invoiceUrl = (id: string) => `/api/v5/billing/invoices/${encodeURIComponent(id)}/download`;

export interface RankEntry {
  rank: number;
  username: string;
  value: number;
  me?: boolean;
}

export async function fetchCoinLeaderboard(): Promise<{ entries: RankEntry[]; me: RankEntry & { inTop: boolean } }> {
  const result = await apiClient.GET('/api/v5/billing/leaderboard');
  const raw = asRecord(unwrapApiResponse(result, 'Failed to load leaderboard'));
  const me = asRecord(raw.userRank);
  return {
    entries: asRecordList(raw.leaderboard).map((item) => {
      const e = asRecord(item);
      return { rank: asNumber(e.rank), username: asString(e.username), value: asNumber(e.coins) };
    }),
    me: { rank: asNumber(me.rank), username: asString(me.username), value: asNumber(me.coins), inTop: me.inTop === true },
  };
}
