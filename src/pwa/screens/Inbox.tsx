import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, KeyRound, LifeBuoy, LogIn, ShieldCheck, Coins } from 'lucide-react';
import { formatRelative, markNotificationsRead, type Notifications } from '../data';
import { notificationsKey, useNotifications } from '../queries';
import { Screen } from '../nav/Screen';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';

function iconFor(action: string) {
  if (action.startsWith('ticket')) return <LifeBuoy size={15} />;
  if (action.startsWith('security:passkey')) return <KeyRound size={15} />;
  if (action.startsWith('security')) return <ShieldCheck size={15} />;
  if (action.startsWith('coins') || action.startsWith('billing') || action.startsWith('advent') || action.startsWith('staking')) return <Coins size={15} />;
  if (action.startsWith('user:auth')) return <LogIn size={15} />;
  return <Bell size={15} />;
}

export function Inbox() {
  const queryClient = useQueryClient();
  const { data, isError } = useNotifications();

  // Opening the inbox marks everything as read, like the desktop popover.
  const unread = data?.unread ?? 0;
  useEffect(() => {
    if (unread === 0) return;
    const timer = setTimeout(() => {
      void markNotificationsRead()
        .then(() => {
          queryClient.setQueryData<Notifications>(notificationsKey, (prev) =>
            prev ? { unread: 0, items: prev.items.map((i) => ({ ...i, read: true })) } : prev
          );
        })
        .catch(() => undefined);
    }, 1200);
    return () => clearTimeout(timer);
  }, [unread, queryClient]);

  return (
    <Screen title="Notifications" back="/dashboard">
      <Section>
        {!data ? (
          isError ? (
            <EmptyPanel title="Couldn't load notifications" text="Pull down to try again." />
          ) : (
            <SkeletonPanel />
          )
        ) : data.items.length === 0 ? (
          <EmptyPanel title="You're all caught up" text="Account and server activity will show up here." />
        ) : (
          <div className="app-panel">
            {data.items.map((item) => (
              <div key={item.id} className={item.read ? 'app-row' : 'app-row app-row--unread'}>
                <span className="app-row-icon">{iconFor(item.action)}</span>
                <div className="app-row-main">
                  <div className="app-row-name app-row-name--wrap">{item.title}</div>
                  <div className="app-row-meta">{formatRelative(item.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </Screen>
  );
}
