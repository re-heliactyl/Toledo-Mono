import React, { Suspense, useEffect, useState, type ButtonHTMLAttributes, type ComponentType, type HTMLAttributes, type ReactNode } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, Info } from 'lucide-react';
import { useSettings } from './hooks/useSettings';
import { resyncPush } from './lib/push';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import {
  assertSessionCurrent,
  bindSessionUser,
  clearPrivateSession,
  getSessionSignal,
  isSigningOut as isSessionSigningOut,
  useIsSigningOut,
  useSessionUserId,
} from './lib/sessionCache';
import {
  Card as RawCard,
  CardContent as RawCardContent,
  CardDescription as RawCardDescription,
  CardHeader as RawCardHeader,
  CardTitle as RawCardTitle,
} from "@/components/ui/card";
import {
  Accordion as RawAccordion,
  AccordionContent as RawAccordionContent,
  AccordionItem as RawAccordionItem,
  AccordionTrigger as RawAccordionTrigger,
} from "@/components/ui/accordion";
import { Button as RawButton } from "@/components/ui/button";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  asChild?: boolean;
}

interface AccordionProps extends HTMLAttributes<HTMLDivElement> {
  type?: 'single' | 'multiple';
  collapsible?: boolean;
}

interface AccordionItemProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

const Card = RawCard as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardContent = RawCardContent as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardDescription = RawCardDescription as unknown as ComponentType<HTMLAttributes<HTMLParagraphElement>>;
const CardHeader = RawCardHeader as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardTitle = RawCardTitle as unknown as ComponentType<HTMLAttributes<HTMLHeadingElement>>;
const Accordion = RawAccordion as unknown as ComponentType<AccordionProps>;
const AccordionContent = RawAccordionContent as unknown as ComponentType<HTMLAttributes<HTMLDivElement>>;
const AccordionItem = RawAccordionItem as unknown as ComponentType<AccordionItemProps>;
const AccordionTrigger = RawAccordionTrigger as unknown as ComponentType<HTMLAttributes<HTMLButtonElement>>;
const Button = RawButton as unknown as ComponentType<ButtonProps>;

// MainLayout stays eager — it's the app shell rendered on every protected route
import MainLayout from '@/components/layouts/MainLayout';

// Lazy-loaded page components (code-split per route)
const Overview = React.lazy(() => import('@/pages/server/Overview'));
const FileManagerPage = React.lazy(() => import('./pages/server/FileManagerPage'));
const PluginManagerPage = React.lazy(() => import('./pages/server/PluginManagerPage'));
const Network = React.lazy(() => import('./pages/server/Network'));
const Subdomains = React.lazy(() => import('./pages/server/Subdomains'));
const UserManagerPage = React.lazy(() => import('./pages/server/UserManagerPage'));
const Players = React.lazy(() => import('./pages/server/Players'));
const Backups = React.lazy(() => import('./pages/server/Backups'));
const Settings = React.lazy(() => import('./pages/server/Settings'));
const Package = React.lazy(() => import('./pages/server/Package'));
const Logs = React.lazy(() => import('./pages/server/Logs'));

const Website = React.lazy(() => import('./pages/Website'));
const Banned = React.lazy(() => import('./pages/Banned'));

const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const ServersPage = React.lazy(() => import('./pages/Servers'));
const Auth = React.lazy(() => import('./pages/Auth'));
const TwoFactorVerification = React.lazy(() => import('./pages/TwoFactorVerification'));
const NotFound = React.lazy(() => import('./pages/NotFound'));
const Boosts = React.lazy(() => import('./pages/Boosts'));

const AFKPage = React.lazy(() => import('./pages/coins/AFKPage'));
const Store = React.lazy(() => import('./pages/coins/Store'));
const Staking = React.lazy(() => import('./pages/coins/Staking'));
const Daily = React.lazy(() => import('./pages/coins/Daily'));
const AdventCalendar = React.lazy(() => import('./pages/Advent'));
const Wallet = React.lazy(() => import('./pages/coins/Wallet'));
const BillingSuccess = React.lazy(() => import('./pages/billing/Success'));
const AccountPage = React.lazy(() => import('./pages/Account'));
const PasskeyManager = React.lazy(() => import('./pages/Passkeys'));

const AdminOverview = React.lazy(() => import('./pages/admin/Overview'));
const AdminServers = React.lazy(() => import('./pages/admin/Servers'));
const AdminUsers = React.lazy(() => import('./pages/admin/Users'));
const AdminNodes = React.lazy(() => import('./pages/admin/Nodes'));
const AdminTickets = React.lazy(() => import('./pages/admin/Tickets'));
const AdminRadar = React.lazy(() => import('./pages/admin/Radar'));
const AdminEggs = React.lazy(() => import('./pages/admin/Eggs'));
const AdminUpdater = React.lazy(() => import('./pages/admin/Updater'));
const AdminBilling = React.lazy(() => import('./pages/admin/Billing'));
const AdminAdvent = React.lazy(() => import('./pages/admin/Advent'));

const Support = React.lazy(() => import('./pages/Support'));
const NotificationsPage = React.lazy(() => import('./pages/Notifications'));

// Suspense fallback matching the app's dark theme
const PageFallback = () => (
  <div className="min-h-screen bg-th-deep flex items-center justify-center p-4">
    <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
  </div>
);

interface ErrorBoundaryProps {
  siteName?: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  countdown: number;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      countdown: 15
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error: error
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  componentDidUpdate(_prevProps: ErrorBoundaryProps, prevState: ErrorBoundaryState): void {
    if (this.state.hasError && !prevState.hasError) {
      this.startCountdown();
    }
  }

  startCountdown = (): void => {
    if (this.countdownInterval !== null) {
      clearInterval(this.countdownInterval);
    }
    this.countdownInterval = setInterval(() => {
      this.setState(state => ({
        countdown: state.countdown - 1
      }), () => {
        if (this.state.countdown === 0) {
          if (this.countdownInterval !== null) {
            clearInterval(this.countdownInterval);
            this.countdownInterval = null;
          }
          window.location.reload();
        }
      });
    }, 1000);
  };

  componentWillUnmount(): void {
    if (this.countdownInterval !== null) {
      clearInterval(this.countdownInterval);
    }
  }

  handleRefreshNow = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                <CardTitle>Something went wrong with {this.props.siteName || "Heliactyl"}</CardTitle>
              </div>
              <CardDescription>
                An error occurred while rendering the page.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4 text-xs md:text-sm font-mono overflow-auto max-h-[200px]">
                {this.state.error?.message || 'Unknown error'}
              </div>

              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="system-info">
                  <AccordionTrigger className="text-sm">
                    <div className="flex items-center gap-2">
                      <Info className="h-4 w-4" />
                      System information
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2 text-sm text-muted-foreground">
                      <p>Version: {this.props.siteName || "Heliactyl"} 10.x.x</p>
                      <p>Codename: Toledo</p>
                      <p>Platform: 305</p>
                      <p>User Agent: {navigator.userAgent}</p>
                      <p>Timestamp: {new Date().toISOString()}</p>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>

              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Refreshing in {this.state.countdown}...
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={this.handleRefreshNow}
                  className="gap-2 text-black"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh Now
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

const getDomainHostname = (domainStr: string | undefined | null): string | null => {
  if (!domainStr || typeof domainStr !== 'string') return null;
  const trimmed = domainStr.trim();
  if (!trimmed) return null;
  try {
    const url = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? new URL(trimmed)
      : new URL(`https://${trimmed}`);
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
};

const getApexDomain = (hostname: string | undefined | null): string | null => {
  if (!hostname || typeof hostname !== 'string') return null;
  const parts = hostname.toLowerCase().split('.');
  if (parts.length <= 1) return null;
  if (parts.every(p => /^[0-9]+$/.test(p))) return null;
  const twoPartTlds = ['co.uk', 'com.br', 'co.jp', 'org.uk', 'com.au', 'asso.fr'];
  const lastTwo = parts.slice(-2).join('.');
  if (twoPartTlds.includes(lastTwo)) {
    return parts.length >= 3 ? parts.slice(-3).join('.') : null;
  }
  return parts.slice(-2).join('.');
};

// Root redirect component that checks origin and settings to route accordingly
const RootRedirect = () => {
  const { settings, isLoading } = useSettings();
  const hostname = window.location.hostname.toLowerCase();

  if (isLoading && !settings) {
    return <PageFallback />;
  }

  const configuredHost = getDomainHostname(settings?.domain);

  if (configuredHost) {
    const configuredApex = getApexDomain(configuredHost);

    if (configuredApex) {
      const isConfiguredSubdomain =
        configuredHost !== configuredApex &&
        configuredHost !== `www.${configuredApex}`;

      if (isConfiguredSubdomain) {
        // Direct panel subdomain access (e.g. panel.example.com) goes to dashboard
        if (hostname === configuredHost) {
          return <Navigate to="/dashboard" replace />;
        }
      }

      // Apex domain or www subdomain renders the public website
      if (hostname === configuredApex || hostname === `www.${configuredApex}`) {
        return <Website />;
      }
    }
  }

  // Panel subdomains go to dashboard
  if (
    hostname.startsWith('console.') ||
    hostname.startsWith('panel.') ||
    hostname.startsWith('dash.') ||
    hostname.startsWith('dashboard.') ||
    hostname.startsWith('client.')
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  // Default to dashboard for direct panel access, localhost, or when settings are absent
  return <Navigate to="/dashboard" replace />;
};

// Protected Route
const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const [isChecking, setIsChecking] = useState(true);
  const [requires2FA, setRequires2FA] = useState(false);
  const navigate = useNavigate();
  const sessionUserId = useSessionUserId();
  const isSigningOut = useIsSigningOut();

  useEffect(() => {
    const checkAuth = async () => {
      if (isSessionSigningOut()) return;
      const signal = getSessionSignal();
      try {
        const result = await apiClient.GET('/api/v5/state', { signal });
        assertSessionCurrent(signal);

        if (!result.response.ok) {
          const rawError: unknown = result.error;
          const errCode =
            typeof rawError === 'object' &&
            rawError !== null &&
            'code' in rawError
              ? (rawError as { code?: unknown }).code
              : undefined;
          if (result.response.status === 403 && errCode === 'USER_BANNED') {
            clearPrivateSession('banned');
            navigate('/banned', { replace: true });
            return;
          }
          throw new Error('Unauthorized');
        }

        const data = unwrapApiResponse(result);
        assertSessionCurrent(signal);
        if (!data) {
          throw new Error('Unauthorized');
        }
        if (data.banned) {
          clearPrivateSession('banned');
          navigate('/banned', { replace: true });
          return;
        }

        if (data.twoFactorPending) {
          clearPrivateSession('two_factor');
          setRequires2FA(true);
          navigate('/auth/2fa', {
            state: {
              redirectUrl: window.location.pathname
            }
          });
          return;
        }

        const rawUser: unknown = data.user;
        const userId =
          typeof rawUser === 'object' && rawUser !== null && 'id' in rawUser
            ? (rawUser as { id?: string | number }).id
            : undefined;
        if (data.authenticated === false || !bindSessionUser(userId)) {
          throw new Error('Unauthorized');
        }
        setIsChecking(false);
      } catch (error) {
        if (signal.aborted) return;
        clearPrivateSession();
        console.error('Auth check failed:', error);
        window.location.href = '/auth';
      }
    };

    void checkAuth();
    window.addEventListener('focus', checkAuth);
    return () => window.removeEventListener('focus', checkAuth);
  }, []);

  if (isChecking) {
    return (
      <div className="min-h-screen bg-th-deep flex items-center justify-center p-4">
        <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
      </div>
    );
  }

  if (requires2FA) {
    return null; // Will redirect to 2FA page
  }

  if (isSigningOut) return <PageFallback />;
  if (!sessionUserId) return <Navigate to="/auth" replace />;

  return <React.Fragment key={sessionUserId}>{children}</React.Fragment>;
};

export default function App() {
  const { settings } = useSettings();
  const siteName = settings?.name || "Heliactyl";
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (settings?.name) {
      document.title = settings.name;
    }
  }, [settings]);

  useEffect(() => {
    void resyncPush();
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const onMessage = (event: MessageEvent<unknown>): void => {
      const raw: unknown = event.data;
      if (!raw || typeof raw !== 'object') return;
      const msg = raw as { type?: unknown; path?: unknown };
      if (msg.type === 'push') {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      } else if (msg.type === 'navigate' && typeof msg.path === 'string' && msg.path.startsWith('/')) {
        navigate(msg.path);
      }
    };

    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate, queryClient]);

  // Otherwise render the console application
  return (
    <ErrorBoundary siteName={siteName}>
      <div className="dark text-white bg-th-surface-4 overflow-x-clip">
        <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* Root route with conditional redirect */}
          <Route path="/" element={<RootRedirect />} />

          {/* Auth routes */}
          <Route path="/auth" element={<Auth />} />
          <Route path="/auth/2fa" element={<TwoFactorVerification />} />
          <Route path="/banned" element={<Banned />} />

          {/* Protected routes with MainLayout */}
          <Route
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            {/* Server routes */}
            <Route path="/server/:id/overview" element={<Overview />} />
            <Route path="/server/:id/files" element={<FileManagerPage />} />
            <Route path="/server/:id/plugins" element={<PluginManagerPage />} />
            <Route path="/server/:id/network" element={<Network />} />
            <Route path="/server/:id/subdomains" element={<Subdomains />} />
            <Route path="/server/:id/users" element={<UserManagerPage />} />
            <Route path="/server/:id/players" element={<Players />} />
            <Route path="/server/:id/backups" element={<Backups />} />
            <Route path="/server/:id/settings" element={<Settings />} />
            <Route path="/server/:id/package" element={<Package />} />
            <Route path="/server/:id/logs" element={<Logs />} />

            {/* Dashboard routes */}
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/servers" element={<ServersPage />} />
            <Route path="/coins/afk" element={<AFKPage />} />
            <Route path="/coins/store" element={<Store />} />
            <Route path="/coins/staking" element={<Staking />} />
            <Route path="/coins/daily" element={<Daily />} />
            <Route path="/advent" element={<AdventCalendar />} />
            <Route path="/wallet" element={<Wallet />} />
            <Route path="/billing/success" element={<BillingSuccess />} />
            <Route path="/billing/subscription-success" element={<BillingSuccess />} />

            <Route path="/account" element={<AccountPage />} />
            <Route path="/passkeys" element={<PasskeyManager />} />
            <Route path="/support" element={<Support />} />
            <Route path="/notifications" element={<NotificationsPage />} />

            {/* Others */}
            <Route path="/boosts" element={<Boosts />} />

            {/* Admin routes */}
            <Route path="/admin/overview" element={<AdminOverview />} />
            <Route path="/admin/servers" element={<AdminServers />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/nodes" element={<AdminNodes />} />
            <Route path="/admin/tickets" element={<AdminTickets />} />
            <Route path="/admin/radar" element={<AdminRadar />} />
            <Route path="/admin/eggs" element={<AdminEggs />} />
            <Route path="/admin/billing" element={<AdminBilling />} />
            <Route path="/admin/advent" element={<AdminAdvent />} />
            <Route path="/admin/updater" element={<AdminUpdater />} />
          </Route>

          <Route path="/website" element={<Website />} />

          {/* 404 catch-all route */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </div>
    </ErrorBoundary>
  );
}
