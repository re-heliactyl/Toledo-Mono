import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, type Location } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSettings } from '@/hooks/useSettings';
import { fetchSessionStatus } from './data';
import { Loading, TabBar } from './ui';
import { Stack } from './nav/Stack';
import { Banned, SignIn, TwoFactor } from './screens/SignIn';
import { clearPendingPwaDiscordFlow } from './lib/pwaDiscordFlow';
import { notificationsKey, useNotifications } from './queries';
import { resyncPush, setAppBadge } from './push';
import { NotificationPrompt } from './NotificationPrompt';
import { PwaServerAccessGate } from './ads/PwaAds';
import { sessionQueryKey, useSessionUserId } from '@/lib/sessionCache';

// Lazy-loaded PWA route/page screens (code-split per screen)
const Home = lazy(() => import('./screens/Home').then((m) => ({ default: m.Home })));
const Servers = lazy(() => import('./screens/Servers').then((m) => ({ default: m.Servers })));
const ServerOverview = lazy(() => import('./server/Overview').then((m) => ({ default: m.ServerOverview })));
const ServerConsole = lazy(() => import('./server/Console').then((m) => ({ default: m.ServerConsole })));
const ServerFiles = lazy(() => import('./server/Files').then((m) => ({ default: m.ServerFiles })));
const FileEditor = lazy(() => import('./server/Editor').then((m) => ({ default: m.FileEditor })));
const ServerNetwork = lazy(() => import('./server/Network').then((m) => ({ default: m.ServerNetwork })));
const ServerBackups = lazy(() => import('./server/Backups').then((m) => ({ default: m.ServerBackups })));
const ServerDatabases = lazy(() => import('./server/Databases').then((m) => ({ default: m.ServerDatabases })));
const ServerUsers = lazy(() => import('./server/Users').then((m) => ({ default: m.ServerUsers })));
const ServerSettings = lazy(() => import('./server/Settings').then((m) => ({ default: m.ServerSettings })));
const ServerActivity = lazy(() => import('./server/Activity').then((m) => ({ default: m.ServerActivity })));
const CreateServer = lazy(() => import('./server/Create').then((m) => ({ default: m.CreateServer })));
const Inbox = lazy(() => import('./screens/Inbox').then((m) => ({ default: m.Inbox })));
const Wallet = lazy(() => import('./economy/Wallet').then((m) => ({ default: m.Wallet })));
const WalletActivity = lazy(() => import('./economy/Activity').then((m) => ({ default: m.WalletActivity })));
const Invoices = lazy(() => import('./economy/Invoices').then((m) => ({ default: m.Invoices })));
const Leaderboard = lazy(() => import('./economy/Leaderboard').then((m) => ({ default: m.Leaderboard })));
const Saving = lazy(() => import('./economy/Saving').then((m) => ({ default: m.Saving })));
const PaymentResult = lazy(() => import('./economy/Payment').then((m) => ({ default: m.PaymentResult })));
const Store = lazy(() => import('./economy/Store').then((m) => ({ default: m.Store })));
const Rewards = lazy(() => import('./economy/Rewards').then((m) => ({ default: m.Rewards })));
const AdventCalendar = lazy(() => import('./economy/Advent').then((m) => ({ default: m.AdventCalendar })));
const AfkScreen = lazy(() => import('./economy/Afk').then((m) => ({ default: m.AfkScreen })));
const NewTicket = lazy(() => import('./support/Support').then((m) => ({ default: m.NewTicket })));
const SupportList = lazy(() => import('./support/Support').then((m) => ({ default: m.SupportList })));
const TicketThread = lazy(() => import('./support/Support').then((m) => ({ default: m.TicketThread })));
const Account = lazy(() => import('./screens/Account').then((m) => ({ default: m.Account })));
const NotificationSettings = lazy(() =>
  import('./screens/Notifications').then((m) => ({ default: m.NotificationSettings })),
);

function RedirectWithSearch({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

function ScreenFallback() {
  return (
    <div className="app-screen" style={{ display: 'flex' }}>
      <Loading />
    </div>
  );
}

function renderRoute(location: Location) {
  return (
    <Suspense fallback={<ScreenFallback />}>
      <Routes location={location}>
        <Route path="/dashboard" element={<Home />} />
        <Route path="/servers" element={<Servers />} />
        <Route path="/account" element={<Account />} />
        <Route path="/account/notifications" element={<NotificationSettings />} />
        <Route path="/notifications" element={<Inbox />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/wallet/activity" element={<WalletActivity />} />
        <Route path="/wallet/invoices" element={<Invoices />} />
        <Route path="/wallet/leaderboard" element={<Leaderboard />} />
        <Route path="/wallet/saving" element={<Saving />} />
        <Route path="/store" element={<Store />} />
        <Route path="/rewards" element={<Rewards />} />
        <Route path="/rewards/advent" element={<AdventCalendar />} />
        <Route path="/rewards/afk" element={<AfkScreen />} />
        <Route path="/support" element={<SupportList />} />
        <Route path="/support/new" element={<NewTicket />} />
        <Route path="/support/:ticketId" element={<TicketThread />} />
        <Route path="/billing/success" element={<PaymentResult />} />
        <Route path="/billing/subscription-success" element={<PaymentResult />} />
        {/* Classic dashboard links (emails, Stripe cancel pages, bookmarks). */}
        <Route path="/billing" element={<Navigate to="/wallet" replace />} />
        <Route path="/coins/store" element={<Navigate to="/store" replace />} />
        <Route path="/coins/staking" element={<Navigate to="/wallet/saving" replace />} />
        <Route path="/coins/daily" element={<RedirectWithSearch to="/rewards" />} />
        <Route path="/coins/afk" element={<Navigate to="/rewards/afk" replace />} />
        <Route path="/advent" element={<Navigate to="/rewards/advent" replace />} />
        <Route path="/boosts" element={<Navigate to="/store?tab=boosts" replace />} />
        <Route element={<PwaServerAccessGate />}>
          <Route path="/servers/new" element={<CreateServer />} />
          <Route path="/server/:id" element={<ServerOverview />} />
          <Route path="/server/:id/overview" element={<ServerOverview />} />
          <Route path="/server/:id/console" element={<ServerConsole />} />
          <Route path="/server/:id/files" element={<ServerFiles />} />
          <Route path="/server/:id/edit" element={<FileEditor />} />
          <Route path="/server/:id/network" element={<ServerNetwork />} />
          <Route path="/server/:id/subdomains" element={<ServerNetwork />} />
          <Route path="/server/:id/backups" element={<ServerBackups />} />
          <Route path="/server/:id/databases" element={<ServerDatabases />} />
          <Route path="/server/:id/users" element={<ServerUsers />} />
          <Route path="/server/:id/settings" element={<ServerSettings />} />
          <Route path="/server/:id/logs" element={<ServerActivity />} />
          <Route path="/server/:id/activity" element={<ServerActivity />} />
          {/* Other classic dashboard deep links (/server/:id/plugins…) open the server overview. */}
          <Route path="/server/:id/*" element={<ServerOverview />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

/** Keeps the icon badge, the inbox and notification taps in step with pushes. */
function usePushBridge() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: inbox } = useNotifications();

  useEffect(() => {
    if (inbox) setAppBadge(inbox.unread);
  }, [inbox]);

  useEffect(() => {
    void resyncPush();
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const message: unknown = event.data;
      if (!message || typeof message !== 'object') return;
      const { type, path } = message as { type?: unknown; path?: unknown };
      if (type === 'push') void queryClient.invalidateQueries({ queryKey: notificationsKey });
      if (type === 'navigate' && typeof path === 'string' && path.startsWith('/')) navigate(path);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate, queryClient]);
}

function PushBridge() {
  usePushBridge();
  return null;
}

function SignedIn() {
  useEffect(() => {
    clearPendingPwaDiscordFlow();
  }, []);
  return (
    <>
      <PushBridge />
      <Stack render={renderRoute} />
      <TabBar />
      <NotificationPrompt />
    </>
  );
}

export function PwaApp() {
  const { settings } = useSettings();
  const userId = useSessionUserId();
  const { data: session } = useQuery({
    queryKey: sessionQueryKey,
    queryFn: fetchSessionStatus,
    staleTime: 0,
  });

  useEffect(() => {
    if (settings?.name) document.title = settings.name;
  }, [settings?.name]);

  let content;
  if (!session || session === 'signing_out') content = <Loading />;
  else if (session === 'banned') content = <Banned />;
  else if (session === 'two_factor') content = <TwoFactor />;
  else if (session === 'signed_out') content = <SignIn />;
  else content = userId ? <SignedIn key={userId} /> : <Loading />;

  return <div className="app">{content}</div>;
}
