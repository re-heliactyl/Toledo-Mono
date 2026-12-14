import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Clock, Gift, RefreshCw, Snowflake, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSettings } from '@/hooks/useSettings';
import { formatPercent, rarityOf, rewardMeta } from '@/lib/adventRewards';
import { CardSnow, ConfettiBurst, RollingText, Sparkles } from '@/components/seasonal/AdventEffects';

const ADVENT_QUERY_KEY = ['advent-calendar'];

// Boxes are laid out out of order, like a paper advent calendar.
const DOOR_ORDER = [7, 18, 3, 12, 22, 1, 15, 9, 24, 5, 20, 11, 2, 16, 13, 23, 6, 19, 10, 4, 21, 14, 8, 17];

// Festive ribbon colours, shared with the seasonal garland bulbs.
const RIBBONS = [
  { bg: 'bg-red-400/70', text: 'text-red-400' },
  { bg: 'bg-emerald-400/60', text: 'text-emerald-400' },
  { bg: 'bg-amber-300/70', text: 'text-amber-300' },
  { bg: 'bg-sky-300/60', text: 'text-sky-300' },
] as const;

type Ribbon = (typeof RIBBONS)[number];

interface AdventReward {
  type: string;
  label: string;
  description?: string;
  probability: number;
}

interface AdventBox {
  day: number;
  status: string;
  reward?: AdventReward | null;
}

interface AdventWinner {
  id: string | number;
  username: string;
  openedAt: string;
  reward: AdventReward;
}

interface AdventCalendarData {
  year?: number;
  phase?: string;
  today: number;
  openedCount: number;
  totalDays: number;
  nextUnlockAt?: string | null;
  timeZone?: string;
  days: AdventBox[];
  recentWinners?: AdventWinner[];
}

interface OpenBoxResult {
  day: number;
  reward: AdventReward;
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const clock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return days > 0 ? `${days}d ${clock}` : clock;
}

function DoorFace({ box, ribbon, isAvailable }: { box: AdventBox; ribbon: Ribbon; isAvailable: boolean }) {
  return (
    <>
      <span aria-hidden="true" className={`absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 ${ribbon.bg} opacity-40`} />
      <span aria-hidden="true" className={`absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 ${ribbon.bg} opacity-40`} />
      <span className={`absolute left-2 top-1.5 text-sm font-semibold tabular-nums ${isAvailable ? 'text-white' : 'text-th-muted'}`}>
        {box.day}
      </span>
      {/* Door knob */}
      <span aria-hidden="true" className="absolute right-2 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-white/25" />
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center">
        {isAvailable && (
          <motion.span
            className="flex flex-col items-center gap-1"
            animate={{ rotate: [0, -8, 8, -5, 5, 0], y: [0, -2, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 2.4, ease: 'easeInOut' }}
          >
            <Gift className="h-6 w-6 text-amber-300" />
            <span className="text-[11px] font-medium text-white">Open</span>
          </motion.span>
        )}
        {box.status === 'locked' && (
          <svg aria-hidden="true" viewBox="0 0 24 16" className={`h-4 w-6 ${ribbon.text} opacity-80`}>
            <path d="M12 8 C8 1, 2 2, 4 7 C5 10, 9 10, 12 8 Z M12 8 C16 1, 22 2, 20 7 C19 10, 15 10, 12 8 Z" fill="currentColor" />
            <path d="M12 8 L9 15 M12 8 L15 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="12" cy="8" r="1.8" fill="currentColor" />
          </svg>
        )}
      </span>
    </>
  );
}

function Door({
  box,
  index,
  onOpen,
  opening,
  justOpened,
}: {
  box: AdventBox;
  index: number;
  onOpen: (day: number) => void;
  opening: boolean;
  justOpened: boolean;
}) {
  const ribbon = RIBBONS[(box.day + index) % RIBBONS.length];
  const isAvailable = box.status === 'available';
  const isOpened = box.status === 'opened';
  const meta = isOpened ? rewardMeta(box.reward?.type) : null;
  const Icon = meta?.icon;
  const rarity = isOpened ? rarityOf(box.reward?.probability ?? 1, box.reward?.type) : null;

  const stateClass = isAvailable
    ? 'border-amber-300/40 bg-th-raised hover:border-amber-300/70 cursor-pointer'
    : isOpened
      ? 'border-th-line bg-th-card'
      : box.status === 'missed'
        ? 'border-th-line-faint bg-transparent opacity-45'
        : 'border-th-line bg-th-raised/60';

  return (
    <motion.button
      type="button"
      disabled={!isAvailable || opening}
      onClick={() => onOpen(box.day)}
      aria-label={isAvailable ? `Open box ${box.day}` : `Box ${box.day}, ${box.status}`}
      className={`relative aspect-square w-full rounded-lg border text-left transition-colors disabled:cursor-default ${stateClass}`}
      style={{ perspective: 700 }}
      initial={{ opacity: 0, y: 10, scale: 0.94 }}
      animate={opening
        ? { opacity: 1, y: 0, scale: 1, x: [0, -2, 2, -2, 2, 0] }
        : { opacity: 1, y: 0, scale: 1 }}
      transition={opening
        ? { x: { duration: 0.4, repeat: Infinity } }
        : { delay: index * 0.025, type: 'spring', stiffness: 260, damping: 22 }}
      whileHover={isAvailable ? { y: -3, rotateX: 6, rotateY: -6 } : undefined}
      whileTap={isAvailable ? { scale: 0.96 } : undefined}
    >
      {/* Inside of the box */}
      {isOpened && Icon && meta && box.reward && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 overflow-hidden rounded-lg px-2 text-center">
          <span className="absolute left-2 top-1.5 text-sm font-semibold tabular-nums text-th-muted">{box.day}</span>
          <motion.span
            initial={justOpened ? { scale: 0, rotate: -20 } : false}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: justOpened ? 0.35 : 0, type: 'spring', stiffness: 300, damping: 14 }}
          >
            <Icon className={`h-5 w-5 ${meta.color}`} />
          </motion.span>
          <span className="line-clamp-2 text-[11px] leading-tight text-white/80">{box.reward.label}</span>
          {rarity && box.reward.type !== 'nothing' && rarity.label !== 'Common' && (
            <span className={`absolute bottom-1.5 rounded border px-1 text-[9px] uppercase tracking-wide ${rarity.className}`}>{rarity.label}</span>
          )}
        </span>
      )}
      {box.status === 'missed' && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="absolute left-2 top-1.5 text-sm font-semibold tabular-nums text-th-muted">{box.day}</span>
          <span className="text-[11px] text-th-muted">Missed</span>
        </span>
      )}

      {/* Door panel: swings open on its left hinge when the box is opened */}
      {(!isOpened || justOpened) && box.status !== 'missed' && (
        <motion.span
          className={`absolute inset-0 overflow-hidden rounded-lg ${isOpened ? 'border border-amber-300/40 bg-th-raised' : ''}`}
          style={{ transformOrigin: 'left center', backfaceVisibility: 'hidden' }}
          initial={false}
          animate={isOpened ? { rotateY: -115, opacity: 0 } : { rotateY: 0, opacity: 1 }}
          transition={{ duration: 0.75, ease: [0.3, 0.7, 0.3, 1], opacity: { delay: 0.45, duration: 0.3 } }}
        >
          <DoorFace box={box} ribbon={ribbon} isAvailable={isAvailable || isOpened} />
          {isAvailable && !opening && <Sparkles />}
        </motion.span>
      )}
    </motion.button>
  );
}

function RewardDialog({ result, onClose }: { result: OpenBoxResult | null; onClose: () => void }) {
  const reward = result?.reward;
  const meta = rewardMeta(reward?.type);
  const Icon = meta.icon;
  const rarity = reward ? rarityOf(reward.probability, reward.type) : null;
  const isEmpty = reward?.type === 'nothing';

  return (
    <Dialog open={Boolean(result)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm overflow-hidden text-center">
        <ConfettiBurst fire={Boolean(result) && !isEmpty} />
        <DialogHeader className="items-center text-center">
          <motion.div
            initial={{ scale: 0.4, rotate: -25, opacity: 0 }}
            animate={{ scale: [0.4, 1.15, 1], rotate: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="mx-auto mb-2 flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-th-raised"
          >
            <Icon className={`h-10 w-10 ${meta.color}`} />
          </motion.div>
          <DialogTitle className="text-xl">
            {isEmpty ? 'Empty box' : reward?.label}
          </DialogTitle>
          <DialogDescription>
            {isEmpty
              ? 'Nothing behind this door today. Come back tomorrow for another box!'
              : `Day ${result?.day}: ${reward?.description}. It has been added to your account.`}
          </DialogDescription>
        </DialogHeader>
        {rarity && reward && !isEmpty && (
          <motion.div className="flex justify-center" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
            <span className={`rounded border px-2 py-0.5 text-xs ${rarity.className}`}>
              {rarity.label} · {formatPercent(reward.probability)} chance
            </span>
          </motion.div>
        )}
        <Button onClick={onClose} className="mt-2 w-full">Continue</Button>
      </DialogContent>
    </Dialog>
  );
}

function timeAgo(iso: string, now: number) {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

function RecentWinners({ winners, loading, now }: { winners?: AdventWinner[]; loading: boolean; now: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-th-line">
      <div className="flex items-center justify-between border-b border-th-line p-4 pb-3">
        <h3 className="text-lg font-normal">Latest winners</h3>
        <span className="flex items-center gap-1.5 text-xs text-th-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" aria-hidden="true" />
          Live
        </span>
      </div>
      {loading ? (
        <ul className="divide-y divide-th-line" aria-busy="true" aria-label="Loading recent winners">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5">
              <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3 w-36" />
              </div>
              <Skeleton className="h-3 w-12 shrink-0" />
            </li>
          ))}
        </ul>
      ) : !winners?.length ? (
        <p className="px-4 py-6 text-center text-sm text-th-muted">No winners yet. Be the first!</p>
      ) : (
        <ul className="divide-y divide-th-line">
          <AnimatePresence initial={false}>
            {winners.map((winner) => {
              const meta = rewardMeta(winner.reward.type);
              const Icon = meta.icon;
              return (
                <motion.li
                  key={winner.id}
                  layout
                  initial={{ opacity: 0, x: 16, backgroundColor: 'rgba(250, 204, 21, 0.08)' }}
                  animate={{ opacity: 1, x: 0, backgroundColor: 'rgba(250, 204, 21, 0)' }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4, backgroundColor: { duration: 1.6 } }}
                  className="flex items-center gap-3 px-4 py-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-th-raised">
                    <Icon className={`h-4 w-4 ${meta.color}`} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-white">{winner.username}</p>
                    <p className="truncate text-xs text-th-muted">won {winner.reward.label}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-th-muted">{timeAgo(winner.openedAt, now)}</span>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

export default function AdventCalendarPage() {
  const { settings } = useSettings();
  const queryClient = useQueryClient();
  const [result, setResult] = useState<OpenBoxResult | null>(null);
  const [justOpened, setJustOpened] = useState<number | null>(null);
  const [error, setError] = useState('');
  const now = useNow();
  const featureEnabled = settings?.features?.adventCalendar === true;

  const { data, isLoading, isError, refetch } = useQuery<AdventCalendarData>({
    queryKey: ADVENT_QUERY_KEY,
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/v5/advent-calendar')) as unknown as AdventCalendarData,
    enabled: featureEnabled,
    refetchInterval: 30 * 1000,
  });

  // Refresh once the next box unlocks at local midnight.
  const nextUnlockMs = data?.nextUnlockAt ? new Date(data.nextUnlockAt).getTime() : null;
  useEffect(() => {
    if (nextUnlockMs && now >= nextUnlockMs + 1000) refetch();
  }, [now, nextUnlockMs, refetch]);

  const openMutation = useMutation<OpenBoxResult, unknown, number>({
    mutationFn: async (day: number) => unwrapApiResponse(await apiClient.POST('/api/v5/advent-calendar/open', { body: { day } })) as unknown as OpenBoxResult,
    onMutate: () => setError(''),
    onSuccess: (payload) => {
      // Mark the box opened right away so its door swings, then reveal the reward.
      setJustOpened(payload.day);
      queryClient.setQueryData<AdventCalendarData>(ADVENT_QUERY_KEY, (current) => current && ({
        ...current,
        openedCount: current.openedCount + 1,
        days: current.days.map((d) => (d.day === payload.day ? { ...d, status: 'opened', reward: payload.reward } : d)),
      }));
      setTimeout(() => setResult(payload), 650);
      queryClient.invalidateQueries({ queryKey: ADVENT_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
    onError: (err) => {
      setError(getApiErrorMessage(err, 'Failed to open the box'));
      queryClient.invalidateQueries({ queryKey: ADVENT_QUERY_KEY });
    },
  });

  const doors = useMemo(() => {
    if (!data?.days) return [];
    const byDay = new Map(data.days.map((d) => [d.day, d]));
    return DOOR_ORDER.map((day) => byDay.get(day)).filter((b): b is AdventBox => Boolean(b));
  }, [data]);

  if (settings && !featureEnabled) return <Navigate to="/dashboard" replace />;

  const todayBox = data?.days?.find((d) => d.day === data.today);
  const countdown = nextUnlockMs ? formatCountdown(nextUnlockMs - now) : null;
  const progress = data ? Math.round((data.openedCount / data.totalDays) * 100) : 0;

  let headline = 'Open one box every day from December 1 to 24.';
  if (data?.phase === 'upcoming') headline = 'The calendar opens on December 1. Come back then for your first box!';
  else if (data?.phase === 'ended') headline = 'This year\'s calendar is over. Thanks for playing, see you next December!';
  else if (todayBox?.status === 'available') headline = `Box ${data?.today} is waiting for you.`;
  else if (todayBox?.status === 'opened') headline = `You opened today's box. Box ${(data?.today ?? 0) + 1} unlocks at midnight.`;

  return (
    <div className="mx-auto max-w-screen-2xl space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <motion.span animate={{ rotate: 360 }} transition={{ duration: 12, repeat: Infinity, ease: 'linear' }} className="inline-flex">
              <Snowflake className="h-5 w-5 text-sky-300/80" />
            </motion.span>
            Advent Calendar{data?.year ? ` ${data.year}` : ''}
          </h1>
          <p className="text-th-muted">{headline}</p>
        </div>
        {isLoading ? (
          <Skeleton className="h-8 w-44 rounded-md" />
        ) : countdown && (
          <div className="flex items-center gap-2 rounded-md border border-th-line bg-th-raised px-3 py-1.5 text-sm">
            <Clock className="h-4 w-4 text-th-muted" />
            <span className="text-th-muted">{data?.phase === 'upcoming' ? 'Opens in' : 'Next box in'}</span>
            <RollingText text={countdown} className="font-medium text-white" />
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start rounded-md border border-red-500/20 bg-red-500/10 p-3 text-red-500">
          <AlertCircle className="mr-2 mt-0.5 h-4 w-4 flex-shrink-0" />
          <span className="flex-1 text-sm">{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="relative overflow-hidden rounded-lg border border-th-line">
            {/* Festive stripe */}
            <div aria-hidden="true" className="flex h-1">
              {RIBBONS.concat(RIBBONS).map((c, i) => <span key={i} className={`flex-1 ${c.bg}`} />)}
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-th-line p-4 pb-3">
              <h3 className="text-lg font-normal">Your boxes</h3>
              {data && (
                <div className="flex items-center gap-3">
                  <div className="hidden h-1.5 w-32 overflow-hidden rounded-full bg-th-raised sm:block">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-red-400/80 via-amber-300/80 to-emerald-400/80"
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                    />
                  </div>
                  <span className="text-sm tabular-nums text-th-muted">{data.openedCount}/{data.totalDays} opened</span>
                </div>
              )}
            </div>
            <div className="relative p-4">
              <CardSnow />
              {isLoading && (
                <div className="relative grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {Array.from({ length: 24 }, (_, i) => <Skeleton key={i} className="aspect-square w-full rounded-lg" />)}
                </div>
              )}
              {isError && (
                <div className="flex flex-col items-center gap-3 py-10 text-center">
                  <p className="text-sm text-th-muted">Could not load the advent calendar.</p>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    <RefreshCw className="mr-2 h-4 w-4" /> Retry
                  </Button>
                </div>
              )}
              {data && (
                <div className="relative grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                  {doors.map((box, index) => (
                    <Door
                      key={box.day}
                      box={box}
                      index={index}
                      onOpen={(day) => openMutation.mutate(day)}
                      opening={openMutation.isPending && openMutation.variables === box.day}
                      justOpened={justOpened === box.day}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <RecentWinners winners={data?.recentWinners} loading={isLoading} now={now} />
          <p className="px-1 text-xs text-th-muted">
            One box per day. Boxes you don't open on their day are lost. New boxes unlock at midnight ({data?.timeZone || 'server time'}).
          </p>
        </div>
      </div>

      <RewardDialog result={result} onClose={() => setResult(null)} />
    </div>
  );
}
