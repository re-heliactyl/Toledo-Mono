import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Screen } from '../nav/Screen';
import { EmptyPanel, Section, Segmented, SkeletonPanel } from '../ui';
import { fetchCoinLeaderboard, fetchStreakLeaderboard, type RankEntry } from './api';
import { economyKey } from './shared';

type Board = 'coins' | 'streaks';

export function RankList({ entries, unit, me }: { entries: RankEntry[]; unit: (value: number) => string; me?: string }) {
  return (
    <div className="app-panel">
      {entries.map((entry) => (
        <div key={`${entry.rank}-${entry.username}`} className={entry.username === me ? 'app-row app-row--compact app-row--me' : 'app-row app-row--compact'}>
          <span className={`app-rank${entry.rank <= 3 ? ' app-rank--top' : ''}`}>{entry.rank}</span>
          <span className="app-row-main app-row-name">{entry.username}</span>
          <span className="app-amount">{unit(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}

const coins = (v: number) => v.toLocaleString('en-US');
const days = (v: number) => `${v} day${v === 1 ? '' : 's'}`;

export function Leaderboard() {
  const [board, setBoard] = useState<Board>('coins');
  const coinBoard = useQuery({ queryKey: economyKey('leaderboard', 'coins'), queryFn: fetchCoinLeaderboard, enabled: board === 'coins' });
  const streakBoard = useQuery({ queryKey: economyKey('leaderboard', 'streaks'), queryFn: fetchStreakLeaderboard, enabled: board === 'streaks' });

  return (
    <Screen title="Leaderboard" back="/wallet">
      <Segmented
        value={board}
        onChange={setBoard}
        options={[
          { value: 'coins', label: 'Coins' },
          { value: 'streaks', label: 'Daily streaks' },
        ]}
      />
      {board === 'coins' ? (
        <>
          {coinBoard.data && !coinBoard.data.me.inTop && coinBoard.data.me.rank > 0 && (
            <Section title="You">
              <RankList entries={[coinBoard.data.me]} unit={coins} me={coinBoard.data.me.username} />
            </Section>
          )}
          <Section title="Top 25">
            {!coinBoard.data ? (
              coinBoard.isError ? <EmptyPanel title="Couldn't load the leaderboard" text="Pull down to try again." /> : <SkeletonPanel rows={6} />
            ) : (
              <RankList entries={coinBoard.data.entries} unit={coins} me={coinBoard.data.me.username} />
            )}
          </Section>
        </>
      ) : (
        <Section title="Longest current streaks">
          {!streakBoard.data ? (
            streakBoard.isError ? <EmptyPanel title="Couldn't load the leaderboard" text="Pull down to try again." /> : <SkeletonPanel rows={6} />
          ) : streakBoard.data.length === 0 ? (
            <EmptyPanel title="No streaks yet" text="Claim your daily reward to start one." />
          ) : (
            <RankList entries={streakBoard.data} unit={days} />
          )}
        </Section>
      )}
    </Screen>
  );
}
