import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { CalendarDays, ChevronRight, Flame, LoaderCircle, Moon, Shield, Trophy } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { dashboardKey } from '../queries';
import { useAction } from '../hooks';
import { IOS_EASE, useIsTopScreen } from '../nav/Stack';
import { Screen } from '../nav/Screen';
import { ConfirmSheet } from '../nav/Sheet';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import { buyProtection, claimDaily, fetchAdvent, fetchDaily, PROTECTION_LEVELS, type DailyClaim, type ProtectionLevel } from './api';
import { economyKey, formatCoins, formatCountdown } from './shared';
import { transactionsKey, walletKey } from './Wallet';

export const dailyKey = economyKey('daily');
export const adventKey = economyKey('advent');

function msToMidnight(): number {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** Counts up to `value` with a spring, like a balance updating. */
function CountUp({ value }: { value: number }) {
  const motionValue = useMotionValue(0);
  const rounded = useTransform(motionValue, (v) => Math.round(v).toLocaleString('en-US'));
  useEffect(() => {
    const controls = animate(motionValue, value, { duration: 0.9, ease: IOS_EASE });
    return () => controls.stop();
  }, [motionValue, value]);
  return <motion.span>{rounded}</motion.span>;
}

/** Small burst of particles behind the reward amount. */
function Burst() {
  const pieces = Array.from({ length: 14 }, (_, i) => i);
  return (
    <div className="app-burst" aria-hidden="true">
      {pieces.map((i) => {
        const angle = (i / pieces.length) * Math.PI * 2;
        const distance = 70 + (i % 3) * 18;
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
            animate={{ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, scale: 1, opacity: 0 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
          />
        );
      })}
    </div>
  );
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === 'visible');
    const hide = () => setVisible(false);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', sync);
    };
  }, []);
  return visible;
}

function DailyCard() {
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const active = isTop && visible;
  const { data, isError } = useQuery({ queryKey: dailyKey, queryFn: fetchDaily, refetchInterval: active ? 60_000 : false });
  const [claimed, setClaimed] = useState<DailyClaim | null>(null);
  const [left, setLeft] = useState(msToMidnight);

  const needsCountdown = active && !claimed && Boolean(data) && !data?.canClaim;
  useEffect(() => {
    if (!needsCountdown) return;
    setLeft(msToMidnight());
    const timer = window.setInterval(() => setLeft(msToMidnight()), 1000);
    return () => window.clearInterval(timer);
  }, [needsCountdown]);

  const claim = useAction(() => claimDaily(), {
    error: "Couldn't claim today's reward",
    invalidate: [dailyKey, walletKey, transactionsKey, dashboardKey],
    onSuccess: (result) => setClaimed(result),
  });

  if (!data) {
    return isError ? <EmptyPanel title="Couldn't load your daily reward" text="Pull down to try again." /> : <SkeletonPanel rows={2} />;
  }

  const streak = claimed ? claimed.streak : data.currentStreak;
  const losing = data.canClaim && !data.streakWillMaintain && data.currentStreak > 1;

  return (
    <div className="app-panel app-daily">
      <div className="app-daily-streak">
        <Flame size={18} />
        <span>
          {streak > 0 ? `${streak}-day streak` : 'No streak yet'}
          {data.longestStreak > streak && <small> · best {data.longestStreak}</small>}
        </span>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {claimed ? (
          <motion.div
            key="claimed"
            className="app-daily-body"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
          >
            <Burst />
            <div className="app-daily-amount">
              +<CountUp value={claimed.reward} />
            </div>
            <p>{claimed.milestone || (claimed.protectionUsed ? 'Your streak protection kept your streak alive.' : 'Added to your wallet. See you tomorrow!')}</p>
          </motion.div>
        ) : data.canClaim ? (
          <motion.div key="ready" className="app-daily-body" exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.15 }}>
            <div className="app-daily-amount">{data.nextReward.toLocaleString('en-US')}</div>
            <p>
              coins waiting for day {data.projectedStreak}
              {data.willUseProtection ? ' · protection will save your streak' : ''}
            </p>
            <button className="app-button app-button--primary app-button--block app-button--large" disabled={claim.isPending} onClick={() => claim.mutate()}>
              {claim.isPending && <LoaderCircle size={16} className="app-spin" />}
              Claim reward
            </button>
            {losing && <p className="app-daily-warning">You missed a day, so your streak starts over today.</p>}
          </motion.div>
        ) : (
          <motion.div key="done" className="app-daily-body" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Moon size={26} className="app-daily-moon" />
            <div className="app-daily-next">{formatCountdown(left)}</div>
            <p>until your next reward</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProtectionRow() {
  const { data } = useQuery({ queryKey: dailyKey, queryFn: fetchDaily });
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<ProtectionLevel>('silver');
  const choice = PROTECTION_LEVELS.find((p) => p.level === level) ?? PROTECTION_LEVELS[0];

  const buy = useAction(() => buyProtection(level), {
    success: () => `${choice.days}-day streak protection active`,
    error: "Couldn't buy streak protection",
    invalidate: [dailyKey, walletKey, transactionsKey, dashboardKey],
  });

  return (
    <>
      <button className="app-row app-row--compact" onClick={() => setOpen(true)}>
        <span className="app-row-icon"><Shield size={16} /></span>
        <div className="app-row-main">
          <div className="app-row-name">Streak protection</div>
          <div className="app-row-meta">
            {data && data.protectionDays > 0 ? `Covers ${data.protectionDays} missed day${data.protectionDays === 1 ? '' : 's'}` : 'Keep your streak if you miss a day'}
          </div>
        </div>
        <ChevronRight size={16} />
      </button>
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Streak protection"
        message="If you miss days, protection keeps your streak going instead of starting over."
        confirmLabel={`Buy for ${formatCoins(choice.price)}`}
        onConfirm={() => buy.mutateAsync()}
      >
        <div className="app-panel">
          {PROTECTION_LEVELS.map((p) => (
            <button key={p.level} type="button" className="app-row app-row--compact" onClick={() => setLevel(p.level)}>
              <div className="app-row-main">
                <div className="app-row-name">
                  {p.days} day{p.days === 1 ? '' : 's'}
                </div>
                <div className="app-row-meta">{formatCoins(p.price)}</div>
              </div>
              <span className={`app-check${p.level === level ? ' app-check--on' : ''}`} />
            </button>
          ))}
        </div>
      </ConfirmSheet>
    </>
  );
}

export function Rewards() {
  const { settings } = useSettings();
  const adventEnabled = settings?.features?.adventCalendar !== false;
  const advent = useQuery({ queryKey: adventKey, queryFn: fetchAdvent, enabled: adventEnabled });
  const showAdvent = adventEnabled && advent.data && advent.data.phase !== 'ended';
  const adventReady = advent.data?.days.some((d) => d.status === 'available');

  return (
    <Screen title="Rewards">
      <Section title="Daily reward">
        <DailyCard />
      </Section>

      <Section delayed>
        <div className="app-panel">
          <ProtectionRow />
        </div>
      </Section>

      <Section title="Earn more" delayed>
        <div className="app-panel">
          {showAdvent && (
            <Link to="/rewards/advent" className="app-row app-row--compact app-row--link">
              <span className="app-row-icon"><CalendarDays size={16} /></span>
              <div className="app-row-main">
                <div className="app-row-name">Advent calendar</div>
                <div className="app-row-meta">
                  {advent.data?.phase === 'upcoming'
                    ? 'Opens soon'
                    : adventReady
                      ? `Day ${advent.data?.today} is ready to open`
                      : `${advent.data?.openedCount ?? 0} of 24 opened`}
                </div>
              </div>
              {adventReady && <span className="app-dot" />}
              <ChevronRight size={16} />
            </Link>
          )}
          <Link to="/rewards/afk" className="app-row app-row--compact app-row--link">
            <span className="app-row-icon"><Moon size={16} /></span>
            <div className="app-row-main">
              <div className="app-row-name">AFK</div>
              <div className="app-row-meta">Earn coins while this screen stays open</div>
            </div>
            <ChevronRight size={16} />
          </Link>
          <Link to="/wallet/leaderboard" className="app-row app-row--compact app-row--link">
            <span className="app-row-icon"><Trophy size={16} /></span>
            <span className="app-row-main app-row-name">Leaderboard</span>
            <ChevronRight size={16} />
          </Link>
        </div>
      </Section>
    </Screen>
  );
}
