import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { paths } from '@/lib/api/client';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import {
  CalendarDays,
  Coins,
  Gift,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Users,
  Webhook,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Navigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { useSettings } from '@/hooks/useSettings';
import { ADVENT_REWARD_TYPES, formatCoins, formatPercent, rarityOf, rewardMeta } from '@/lib/adventRewards';

const ADMIN_QUERY_KEY = ['admin', 'advent-calendar'] as const;
const CALENDAR_DAYS = 24;

type AdventPhase = 'upcoming' | 'active' | 'ended';

const PHASE_LABELS: Record<AdventPhase, string> = {
  upcoming: 'Not started',
  active: 'Running',
  ended: 'Ended',
};

interface AdventReward {
  id: string;
  label: string;
  type: paths['/api/admin/advent-calendar']['put']['requestBody']['content']['application/json']['rewards'][number]['type'];
  amount: number;
  weight: number;
  coinValue: number;
}

interface AdventRewardWithOdds extends AdventReward {
  probability: number;
  expectedValue: number;
  seasonProbability: number;
}

interface AdventStatsByReward {
  rewardId: string;
  label: string;
  type: string;
  count: number;
}

interface AdventRecentOpening {
  id: string;
  day: number;
  user?: {
    username?: string;
  } | null;
  reward: {
    label: string;
    description?: string;
  };
  ipAddress?: string | null;
  createdAt: string;
}

interface AdventAdminResponse {
  phase: AdventPhase;
  today?: number | null;
  timeZone: string;
  year?: number;
  config: {
    webhookUrl?: string;
    rewards: AdventReward[];
  };
  defaultRewards?: AdventReward[];
  stats?: {
    totalOpenings?: number;
    uniqueUsers?: number;
    openedToday?: number;
    byReward?: AdventStatsByReward[];
    recent?: AdventRecentOpening[];
  };
}

const toInt = (value: string | number): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const stripOdds = ({ id, label, type, amount, weight, coinValue }: AdventReward): AdventReward => ({
  id,
  label,
  type,
  amount,
  weight,
  coinValue,
});

function computeOdds(rewards: AdventReward[]) {
  const totalWeight = rewards.reduce((sum, r) => sum + r.weight, 0);
  const rows: AdventRewardWithOdds[] = rewards.map((r) => {
    const probability = totalWeight > 0 ? r.weight / totalWeight : 0;
    const coinValue = r.type === 'coins' ? r.amount : r.coinValue;
    return {
      ...r,
      probability,
      expectedValue: probability * coinValue,
      seasonProbability: 1 - Math.pow(1 - probability, CALENDAR_DAYS),
    };
  });
  const expectedValuePerBox = rows.reduce((sum, r) => sum + r.expectedValue, 0);
  return { rows, totalWeight, expectedValuePerBox };
}

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
  hasHint?: boolean;
  loading: boolean;
}

function StatCard({ icon: Icon, label, value, hint, hasHint, loading }: StatCardProps) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-4">
          <div className="rounded-lg bg-th-raised p-3">
            <Icon className="h-6 w-6 text-neutral-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-neutral-400">{label}</p>
            {loading ? <Skeleton className="mt-1 h-8 w-20" /> : <p className="truncate text-2xl font-bold text-white">{value}</p>}
            {loading && hasHint ? (
              <Skeleton className="mt-1 h-3.5 w-32" />
            ) : !loading && hint ? (
              <p className="mt-0.5 text-xs text-th-muted">{hint}</p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface RewardRowProps {
  row: AdventRewardWithOdds;
  onChange: (patch: Partial<AdventReward>) => void;
  onRemove: () => void;
  canRemove: boolean;
}

function RewardRow({ row, onChange, onRemove, canRemove }: RewardRowProps) {
  const meta = rewardMeta(row.type);
  const Icon = meta.icon;
  const isEmpty = row.type === 'nothing';
  const isCoins = row.type === 'coins';

  return (
    <TableRow>
      <TableCell className="min-w-[180px]">
        <div className="flex items-center gap-2">
          <Icon className={`h-4 w-4 shrink-0 ${meta.color}`} />
          <Input value={row.label} maxLength={120} onChange={(e) => onChange({ label: e.target.value })} className="h-8" aria-label="Reward label" />
        </div>
      </TableCell>
      <TableCell className="min-w-[150px]">
        <Select value={row.type} onValueChange={(value) => {
          const type = ADVENT_REWARD_TYPES.find((reward) => reward.id === value)?.id as AdventReward['type'] | undefined;
          if (type) onChange({ type, amount: type === 'nothing' ? 0 : row.amount || 1 });
        }}>
          <SelectTrigger className="h-8" aria-label="Reward type"><SelectValue /></SelectTrigger>
          <SelectContent>
            {ADVENT_REWARD_TYPES.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="min-w-[130px]">
        {isEmpty ? (
          <span className="text-th-muted">—</span>
        ) : (
          <div className="flex items-center gap-1.5">
            <Input type="number" min={1} value={row.amount} onChange={(e) => onChange({ amount: toInt(e.target.value) })} className="h-8 w-24" aria-label="Amount" />
            <span className="text-xs text-th-muted">{meta.unit}</span>
          </div>
        )}
      </TableCell>
      <TableCell className="min-w-[90px]">
        <Input type="number" min={0} value={row.weight} onChange={(e) => onChange({ weight: toInt(e.target.value) })} className="h-8 w-20" aria-label="Weight" />
      </TableCell>
      <TableCell className="min-w-[110px]">
        {isEmpty ? (
          <span className="text-th-muted">0</span>
        ) : (
          <Input
            type="number"
            min={0}
            value={isCoins ? row.amount : row.coinValue}
            disabled={isCoins}
            title={isCoins ? 'A coins reward is worth its own amount' : 'What this reward is worth in coins'}
            onChange={(e) => onChange({ coinValue: toInt(e.target.value) })}
            className="h-8 w-24"
            aria-label="Value in coins"
          />
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-right tabular-nums">{formatPercent(row.probability)}</TableCell>
      <TableCell className="whitespace-nowrap text-right tabular-nums">{isEmpty ? '0' : `${formatCoins(row.expectedValue)} coins`}</TableCell>
      <TableCell className="whitespace-nowrap text-right tabular-nums">
        {isEmpty ? '—' : (
          <span className={`rounded border px-1.5 py-0.5 text-xs ${rarityOf(row.probability, row.type).className}`}>
            {formatPercent(row.seasonProbability)}
          </span>
        )}
      </TableCell>
      <TableCell className="w-10">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onRemove} disabled={!canRemove} aria-label="Remove reward">
          <Trash2 className="h-4 w-4" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeResponse = (err as { response?: { data?: { details?: Array<{ message?: string }>; error?: string } } }).response;
    const details = maybeResponse?.data?.details;
    if (Array.isArray(details) && details.length) {
      return details.map((d) => d.message || '').filter(Boolean).join(' · ') || fallback;
    }
    if (maybeResponse?.data?.error) {
      return maybeResponse.data.error;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export default function AdminAdventCalendar() {
  const { toast } = useToast();
  const { settings } = useSettings();
  const featureEnabled = settings?.features?.adventCalendar === true;
  const queryClient = useQueryClient();
  const [rewards, setRewards] = useState<AdventReward[] | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [dirty, setDirty] = useState(false);

  const { data, isLoading, isError } = useQuery<AdventAdminResponse>({
    queryKey: ADMIN_QUERY_KEY,
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/advent-calendar'), 'Failed to load advent calendar') as unknown as AdventAdminResponse,
    enabled: featureEnabled,
    refetchInterval: 60 * 1000,
  });

  // Load the saved configuration into the editor, unless there are unsaved edits.
  useEffect(() => {
    if (!data || dirty) return;
    setRewards(data.config.rewards.map(stripOdds));
    setWebhookUrl(data.config.webhookUrl || '');
  }, [data, dirty]);

  const odds = useMemo(() => computeOdds(rewards || []), [rewards]);

  const saveMutation = useMutation({
    mutationFn: async () => unwrapApiResponse(await apiClient.PUT('/api/admin/advent-calendar', {
      body: {
        webhookUrl: webhookUrl.trim(),
        rewards: (rewards || []).map((r) => ({ ...r, label: r.label.trim(), coinValue: r.type === 'coins' ? r.amount : r.coinValue })),
      },
    }), 'Failed to save settings'),
    onSuccess: () => {
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
      toast({ title: 'Saved', description: 'Advent calendar settings updated.' });
    },
    onError: (err: unknown) => toast({ variant: 'destructive', title: 'Error', description: getApiErrorMessage(err, 'Failed to save settings') }),
  });

  const testMutation = useMutation({
    mutationFn: async () => unwrapApiResponse(await apiClient.POST('/api/admin/advent-calendar/webhook-test', {
      body: webhookUrl.trim() ? { webhookUrl: webhookUrl.trim() } : {},
    }), 'Failed to send the test message'),
    onSuccess: () => toast({ title: 'Test sent', description: 'Check your Discord channel.' }),
    onError: (err: unknown) => toast({ variant: 'destructive', title: 'Webhook failed', description: getApiErrorMessage(err, 'Failed to send the test message') }),
  });

  const updateReward = (index: number, patch: Partial<AdventReward>) => {
    setDirty(true);
    setRewards((current) => (current || []).map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const addReward = () => {
    setDirty(true);
    setRewards((current) => [
      ...(current || []),
      { id: `reward_${Date.now().toString(36)}`, label: '100 coins', type: 'coins', amount: 100, weight: 10, coinValue: 100 },
    ]);
  };

  const removeReward = (index: number) => {
    setDirty(true);
    setRewards((current) => (current || []).filter((_, i) => i !== index));
  };

  const resetDefaults = () => {
    if (!data?.defaultRewards?.length) return;
    setDirty(true);
    setRewards(data.defaultRewards.map(stripOdds));
  };

  const discardChanges = () => {
    setDirty(false);
  };

  // Hidden entirely unless `[advent_calendar] enabled = true` in config.toml.
  if (settings && !featureEnabled) return <Navigate to="/admin/overview" replace />;

  const stats = data?.stats;

  return (
    <div className="mx-auto max-w-screen-2xl space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Advent Calendar</h1>
          <p className="text-th-muted">Rewards, odds and Discord notifications for the December 1–24 calendar.</p>
        </div>
        {isLoading ? (
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-24" />
          </div>
        ) : data && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded border border-th-line bg-th-raised px-2 py-1 text-th-muted">
              {PHASE_LABELS[data.phase]}{data.today ? ` · day ${data.today}` : ''}
            </span>
            <span className="rounded border border-th-line bg-th-raised px-2 py-1 text-th-muted">{data.timeZone}</span>
          </div>
        )}
      </div>


      {isError && (
        <div className="rounded-md border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-500">
          Could not load the advent calendar settings.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Gift} label={`Boxes opened${data?.year ? ` (${data.year})` : ''}`} value={formatCoins(stats?.totalOpenings)} loading={isLoading} />
        <StatCard icon={Users} label="Players" value={formatCoins(stats?.uniqueUsers)} loading={isLoading} />
        <StatCard icon={CalendarDays} label="Opened today" value={formatCoins(stats?.openedToday)} loading={isLoading} />
        <StatCard
          icon={Coins}
          label="Average value / box"
          value={`≈ ${formatCoins(odds.expectedValuePerBox)} coins`}
          hint={`≈ ${formatCoins(odds.expectedValuePerBox * CALENDAR_DAYS)} coins over ${CALENDAR_DAYS} boxes`}
          hasHint
          loading={isLoading || !rewards}
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Rewards &amp; odds</CardTitle>
            <p className="mt-1 text-sm text-th-muted">
              Each box draws one reward with probability weight ÷ total weight. Values only feed the statistics.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={resetDefaults} disabled={!rewards || !data?.defaultRewards?.length}>
              <RotateCcw className="mr-2 h-4 w-4" /> Default table
            </Button>
            <Button variant="outline" size="sm" onClick={addReward} disabled={!rewards || rewards.length >= 50}>
              <Plus className="mr-2 h-4 w-4" /> Add reward
            </Button>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {!rewards ? (
            <div className="space-y-2">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="[&>th]:whitespace-nowrap">
                  <TableHead>Reward</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Value (coins)</TableHead>
                  <TableHead className="text-right">% / day</TableHead>
                  <TableHead className="text-right">Avg value / box</TableHead>
                  <TableHead className="text-right">At least 1× in 24 days</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {odds.rows.map((row, index) => (
                  <RewardRow
                    key={row.id}
                    row={row}
                    onChange={(patch) => updateReward(index, patch)}
                    onRemove={() => removeReward(index)}
                    canRemove={rewards.length > 1}
                  />
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={3} className="font-medium">Total</TableCell>
                  <TableCell className="tabular-nums font-medium">{formatCoins(odds.totalWeight)}</TableCell>
                  <TableCell />
                  <TableCell className="text-right tabular-nums font-medium">{odds.totalWeight > 0 ? '100 %' : '0 %'}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">≈ {formatCoins(odds.expectedValuePerBox)} coins</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          )}
          {rewards && odds.totalWeight === 0 && (
            <p className="mt-3 text-sm text-amber-400">At least one reward needs a weight above 0.</p>
          )}
          <p className="mt-3 text-xs text-th-muted">
            RAM and disk amounts are in MB (1024 MB = 1 GB). Pack rewards add that many days, or extend the pack if the user already has it.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Webhook className="h-4 w-4" /> Discord webhook</CardTitle>
          <p className="text-sm text-th-muted">
            Dedicated to the advent calendar. Every opened box posts who opened it, what they won, the odds, their client, IP address and approximate location.
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="advent-webhook">Webhook URL</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="advent-webhook"
              type="url"
              placeholder="https://discord.com/api/webhooks/…"
              value={webhookUrl}
              onChange={(e) => { setDirty(true); setWebhookUrl(e.target.value); }}
              autoComplete="off"
            />
            <Button variant="outline" onClick={() => testMutation.mutate()} disabled={testMutation.isPending || !webhookUrl.trim()}>
              {testMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send test
            </Button>
          </div>
          <p className="text-xs text-th-muted">Leave empty to disable notifications.</p>
        </CardContent>
      </Card>

      <div className="sticky bottom-4 z-10 flex justify-end gap-2">
        {dirty && <Button variant="outline" onClick={discardChanges}>Discard</Button>}
        <Button onClick={() => saveMutation.mutate()} disabled={!dirty || !rewards || saveMutation.isPending || odds.totalWeight === 0}>
          {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save changes
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Rewards given</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? (
              <ul className="space-y-2" aria-busy="true" aria-label="Loading reward statistics">
                {Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Skeleton className="h-4 w-4 rounded" />
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-4 w-8" />
                  </li>
                ))}
              </ul>
            ) : !stats?.byReward?.length ? (
              <p className="text-sm text-th-muted">No box opened yet.</p>
            ) : (
              <ul className="space-y-2">
                {stats.byReward.map((r) => {
                  const meta = rewardMeta(r.type);
                  const Icon = meta.icon;
                  return (
                    <li key={r.rewardId} className="flex items-center gap-2 text-sm">
                      <Icon className={`h-4 w-4 ${meta.color}`} />
                      <span className="flex-1 truncate">{r.label}</span>
                      <span className="tabular-nums text-th-muted">{formatCoins(r.count)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Latest openings</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            {isLoading ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading recent openings">
                {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : !stats?.recent?.length ? (
              <p className="text-sm text-th-muted">No box opened yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Day</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Reward</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead className="text-right">When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.recent.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="tabular-nums">{o.day}</TableCell>
                      <TableCell>{o.user?.username || 'Deleted user'}</TableCell>
                      <TableCell>
                        <span className="text-white">{o.reward.label}</span>
                        <span className="block text-xs text-th-muted">{o.reward.description}</span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-th-muted">{o.ipAddress || '—'}</TableCell>
                      <TableCell className="whitespace-nowrap text-right text-xs text-th-muted">
                        {new Date(o.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
