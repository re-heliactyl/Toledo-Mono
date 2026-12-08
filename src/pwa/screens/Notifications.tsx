import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, BellOff, Megaphone, Send, Server } from 'lucide-react';
import type { ReactNode } from 'react';
import { resolveErrorDetails } from '@/lib/errorCatalog';
import { haptic } from '../haptics';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ConfirmSheet } from '../nav/Sheet';
import { EmptyPanel, Section, SkeletonPanel } from '../ui';
import {
  disablePush,
  enablePush,
  fetchPushState,
  pushKey,
  sendTestPush,
  updatePushPreferences,
  type PushPreferences,
  type PushState,
} from '../push';

const CATEGORIES: Array<{ key: keyof PushPreferences; label: string; detail: string; icon: ReactNode }> = [
  {
    key: 'notifyInbox',
    label: 'Account activity',
    detail: 'Sign-ins, security, rewards and support replies',
    icon: <Bell size={16} />,
  },
  {
    key: 'notifyServers',
    label: 'Server went offline',
    detail: 'When a running server stops without a stop request',
    icon: <Server size={16} />,
  },
  {
    key: 'notifyBroadcasts',
    label: 'Announcements',
    detail: 'Maintenance and important news',
    icon: <Megaphone size={16} />,
  },
];

function Switch({ checked, label, onChange, disabled }: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`app-switch${checked ? ' app-switch--on' : ''}`}
      onClick={() => {
        haptic('light');
        onChange(!checked);
      }}
    >
      <span className="app-switch-thumb" />
    </button>
  );
}

export function NotificationSettings() {
  const queryClient = useQueryClient();
  const { data: state, isError, refetch } = useQuery({
    queryKey: pushKey,
    queryFn: fetchPushState,
    // Permission can change in the device settings while the app is in the background.
    staleTime: 0,
  });
  const [enabling, setEnabling] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  const setState = (next: PushState) => queryClient.setQueryData(pushKey, next);

  // Runs straight from the tap so the permission prompt is allowed to show.
  const turnOn = () => {
    setEnabling(true);
    enablePush()
      .then((preferences) => {
        haptic('success');
        setState({ kind: 'on', preferences });
        toast.success('Notifications are on');
      })
      .catch((error: unknown) => {
        haptic('warning');
        toast.error(resolveErrorDetails(error, 'Could not turn on notifications').message);
        void refetch();
      })
      .finally(() => setEnabling(false));
  };

  const update = useAction(updatePushPreferences, {
    error: 'Could not save this change',
    onSuccess: (preferences) => setState({ kind: 'on', preferences }),
  });

  const test = useAction(sendTestPush, { success: 'Test sent', error: 'Could not send the test' });

  const toggle = (key: keyof PushPreferences, next: boolean) => {
    if (state?.kind !== 'on') return;
    // Flip at once; the server answer settles it.
    setState({ kind: 'on', preferences: { ...state.preferences, [key]: next } });
    update.mutate({ [key]: next }, { onError: () => void refetch() });
  };

  let content: ReactNode;
  if (!state && !isError) {
    content = <SkeletonPanel rows={3} />;
  } else if (isError || !state) {
    content = (
      <EmptyPanel
        title="Couldn't load notifications"
        text="Check your connection and try again."
        action={<button className="app-button app-button--outline" onClick={() => void refetch()}>Try again</button>}
      />
    );
  } else if (state.kind === 'unsupported') {
    content = state.needsInstall ? (
      <EmptyPanel
        title="Open the app from your home screen"
        text="On iPhone and iPad, notifications work once the app is added to the home screen and opened from there."
      />
    ) : (
      <EmptyPanel title="Not supported here" text="This browser can't receive notifications." />
    );
  } else if (state.kind === 'unavailable') {
    content = <EmptyPanel title="Not available yet" text="Notifications aren't set up on this server yet." />;
  } else if (state.kind === 'blocked') {
    content = (
      <EmptyPanel
        title="Notifications are blocked"
        text="Allow notifications for this app in your device settings, then come back here."
      />
    );
  } else if (state.kind === 'off') {
    content = (
      <div className="app-panel app-notify-hero">
        <span className="app-notify-icon"><Bell size={22} /></span>
        <div className="app-notify-title">Stay in the loop</div>
        <div className="app-notify-text">
          Get notified about your account, servers that go offline and announcements, even when the app is closed.
        </div>
        <button className="app-button app-button--primary app-button--block" disabled={enabling} onClick={turnOn}>
          {enabling ? 'Turning on…' : 'Turn on notifications'}
        </button>
      </div>
    );
  } else {
    const { preferences } = state;
    content = (
      <>
        <div className="app-panel">
          {CATEGORIES.map((category) => (
            <div key={category.key} className="app-row">
              <span className="app-row-icon">{category.icon}</span>
              <div className="app-row-main">
                <div className="app-row-name">{category.label}</div>
                <div className="app-row-meta app-row-meta--wrap">{category.detail}</div>
              </div>
              <Switch
                checked={preferences[category.key]}
                label={category.label}
                onChange={(next) => toggle(category.key, next)}
              />
            </div>
          ))}
        </div>
        <div className="app-panel app-notify-actions">
          <button
            className="app-row app-row--compact"
            disabled={test.isPending}
            onClick={() => test.mutate()}
          >
            <span className="app-row-icon"><Send size={16} /></span>
            <span className="app-row-main app-row-name">{test.isPending ? 'Sending…' : 'Send a test notification'}</span>
          </button>
          <button className="app-row app-row--compact app-row--destructive" onClick={() => setConfirmOff(true)}>
            <span className="app-row-icon"><BellOff size={16} /></span>
            <span className="app-row-main app-row-name">Turn off on this device</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <Screen title="Notifications" back="/account">
      <Section title={state?.kind === 'on' ? 'Notify me about' : undefined}>{content}</Section>
      <ConfirmSheet
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        title="Turn off notifications?"
        message="This device will stop receiving notifications. Your other devices keep theirs."
        confirmLabel="Turn off"
        destructive
        onConfirm={async () => {
          await disablePush();
          setState({ kind: 'off' });
        }}
      />
    </Screen>
  );
}
