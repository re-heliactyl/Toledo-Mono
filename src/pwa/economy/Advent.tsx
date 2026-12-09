import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Gift, Lock, X } from 'lucide-react';
import { dashboardKey } from '../queries';
import { useAction } from '../hooks';
import { haptic } from '../haptics';
import { Screen } from '../nav/Screen';
import { Sheet } from '../nav/Sheet';
import { useIsTopScreen } from '../nav/Stack';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import { fetchAdvent, openAdventDay, type AdventDay } from './api';
import { formatCountdown } from './shared';
import { adventKey } from './Rewards';
import { transactionsKey, walletKey } from './Wallet';

interface Reveal {
  day: number;
  label: string;
  description: string;
  nothing: boolean;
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

export function AdventCalendar() {
  const isTop = useIsTopScreen();
  const visible = usePageVisible();
  const active = isTop && visible;
  const { data, isError } = useQuery({ queryKey: adventKey, queryFn: fetchAdvent, refetchInterval: active ? 60_000 : false });
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const nextUnlockMs = data?.nextUnlockAt ? new Date(data.nextUnlockAt).getTime() : null;

  useEffect(() => {
    if (!active || nextUnlockMs === null) return;
    const current = Date.now();
    setNow(current);
    if (nextUnlockMs <= current) return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (nextUnlockMs <= t) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, nextUnlockMs]);

  const open = useAction((day: number) => openAdventDay(day), {
    error: "Couldn't open this box",
    invalidate: [adventKey, walletKey, transactionsKey, dashboardKey],
    onSuccess: (reward, day) => setReveal({ day, label: reward.label, description: reward.description, nothing: reward.type === 'nothing' }),
  });

  const unlockIn = data?.nextUnlockAt ? new Date(data.nextUnlockAt).getTime() - now : null;

  return (
    <Screen
      title="Advent calendar"
      back="/rewards"
      subtitle={
        data
          ? data.phase === 'upcoming'
            ? 'Opens on December 1'
            : data.phase === 'ended'
              ? 'This year is over'
              : `${data.openedCount} of ${data.days.length} opened`
          : undefined
      }
    >
      {data === null ? (
        <Section>
          <EmptyPanel title="No advent calendar" text="It isn't running right now." />
        </Section>
      ) : !data ? (
        <Section>{isError ? <EmptyPanel title="Couldn't load the calendar" text="Pull down to try again." /> : <SkeletonPanel rows={4} />}</Section>
      ) : (
        <Section aside={unlockIn != null && unlockIn > 0 ? `Next box in ${formatCountdown(unlockIn)}` : undefined} title="One box a day">
          <div className="app-advent">
            {data.days.map((day, i) => (
              <AdventTile key={day.day} day={day} index={i} opening={open.isPending && open.variables === day.day} onOpen={() => open.mutate(day.day)} />
            ))}
          </div>
        </Section>
      )}

      <Sheet open={reveal !== null} onClose={() => setReveal(null)} title={reveal ? `Day ${reveal.day}` : undefined}>
        {reveal && (
          <motion.div
            className="app-reveal"
            initial={{ scale: 0.6, opacity: 0, rotate: -6 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.1 }}
          >
            <div className="app-reveal-icon">{reveal.nothing ? <X size={30} /> : <Gift size={30} />}</div>
            <h3>{reveal.nothing ? 'Empty this time' : reveal.label}</h3>
            <p>{reveal.nothing ? 'Come back tomorrow for another box.' : reveal.description || 'Added to your account.'}</p>
            <button className="app-button app-button--primary app-button--block" onClick={() => setReveal(null)}>
              {reveal.nothing ? 'OK' : 'Nice'}
            </button>
          </motion.div>
        )}
      </Sheet>
    </Screen>
  );
}

function AdventTile({ day, index, opening, onOpen }: { day: AdventDay; index: number; opening: boolean; onOpen: () => void }) {
  const available = day.status === 'available';
  return (
    <motion.button
      type="button"
      className={`app-advent-tile app-advent-tile--${day.status}`}
      disabled={!available || opening}
      initial={{ opacity: 0, scale: 0.92 }}
      animate={opening ? { rotateY: 90, opacity: 0.6 } : { opacity: 1, scale: 1, rotateY: 0 }}
      transition={opening ? { duration: 0.35 } : { delay: Math.min(index * 0.015, 0.3), duration: 0.25 }}
      whileTap={available ? { scale: 0.94 } : undefined}
      onClick={() => {
        haptic();
        onOpen();
      }}
    >
      <span className="app-advent-day">{day.day}</span>
      {day.status === 'opened' && day.reward ? (
        <span className="app-advent-reward">
          {day.reward.type === 'nothing' ? '—' : day.reward.label}
        </span>
      ) : day.status === 'locked' ? (
        <Lock size={13} className="app-advent-icon" />
      ) : available ? (
        <Gift size={16} className="app-advent-icon" />
      ) : null}
    </motion.button>
  );
}
