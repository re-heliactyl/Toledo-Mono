import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { resolveErrorDetails } from '@/lib/errorCatalog';
import { haptic } from './haptics';
import { Sheet } from './nav/Sheet';
import { enablePush, fetchPushState, pushKey, type PushState } from './push';

const PUSH_PROMPTED_KEY = 'pwa_push_prompted';

function hasPromptedPush(): boolean {
  try {
    return localStorage.getItem(PUSH_PROMPTED_KEY) === '1';
  } catch {
    return false;
  }
}

function markPushPrompted(): void {
  try {
    localStorage.setItem(PUSH_PROMPTED_KEY, '1');
  } catch {
    // Ignore storage errors (e.g., private mode quota).
  }
}

/** Prompts the user once on first launch to enable push notifications. */
export function NotificationPrompt() {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [prompted, setPrompted] = useState(hasPromptedPush);
  const [open, setOpen] = useState(false);
  const [enabling, setEnabling] = useState(false);

  const { data: state } = useQuery({
    queryKey: pushKey,
    queryFn: fetchPushState,
    enabled: !prompted,
    staleTime: 0,
  });

  useEffect(() => {
    if (prompted || !state) return;
    if (state.kind === 'on' || state.kind === 'blocked') {
      markPushPrompted();
      setPrompted(true);
      return;
    }
    if (state.kind === 'off' && pathname !== '/account/notifications') {
      setOpen(true);
    }
  }, [prompted, state, pathname]);

  const dismiss = () => {
    if (enabling) return;
    markPushPrompted();
    setPrompted(true);
    setOpen(false);
  };

  // Must run straight from the tap so iOS allows the system permission prompt.
  const turnOn = () => {
    setEnabling(true);
    enablePush()
      .then((preferences) => {
        haptic('success');
        markPushPrompted();
        setPrompted(true);
        setOpen(false);
        const next: PushState = { kind: 'on', preferences };
        queryClient.setQueryData(pushKey, next);
        toast.success('Notifications are on');
      })
      .catch((error: unknown) => {
        haptic('warning');
        toast.error(resolveErrorDetails(error, 'Could not turn on notifications').message);
        void queryClient.invalidateQueries({ queryKey: pushKey });
        if (typeof Notification !== 'undefined' && Notification.permission !== 'default') {
          markPushPrompted();
          setPrompted(true);
          setOpen(false);
        }
      })
      .finally(() => setEnabling(false));
  };

  return (
    <Sheet open={open} onClose={dismiss} ariaLabel="Turn on notifications">
      <div className="app-notify-hero app-notify-hero--sheet">
        <span className="app-notify-icon">
          <Bell size={22} />
        </span>
        <div className="app-notify-title">Stay in the loop</div>
        <div className="app-notify-text">
          Get notified about your account, servers that go offline and announcements, even when the app is closed.
        </div>
      </div>
      <div className="app-sheet-actions">
        <button
          type="button"
          className="app-button app-button--primary app-button--block"
          disabled={enabling}
          onClick={turnOn}
        >
          {enabling && <LoaderCircle size={16} className="app-spin" />}
          {enabling ? 'Turning on…' : 'Turn on notifications'}
        </button>
        <button
          type="button"
          className="app-button app-button--ghost app-button--block"
          disabled={enabling}
          onClick={dismiss}
        >
          Not now
        </button>
      </div>
    </Sheet>
  );
}
