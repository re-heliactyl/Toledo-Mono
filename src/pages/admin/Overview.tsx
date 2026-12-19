import { useState, useEffect, useMemo, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  Save,
  Archive,
  FileCode,
  Check,
  RotateCcw,
  Users,
  Server,
  ArrowRight,
  ArrowUpRight,
  CircuitBoard,
  Trash,
  Globe,
  Zap,
  Palette,
  PiggyBank,
  LayoutDashboard,
  Sliders,
  Upload,
  Undo2,
  Sparkles,
  Ticket,
  type LucideIcon,
} from 'lucide-react';
import { apiClient, unwrapApiResponse, getApiErrorMessage } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { formatDate } from '@/lib/format';
import { useSettings } from '@/hooks/useSettings';
import { ThemePreview } from '@/components/ThemePreview';
import { queryKeys } from '@/lib/queryKeys';

const WELCOME_MODAL_STORAGE_KEY = 'heliactyl-next-welcome-hidden';

type OverviewTab = 'overview' | 'config';

interface BackupEntry {
  name: string;
  timestamp: string;
}

interface SystemStatsData {
  servers: number;
  users: number;
  nodes: number;
  locations: number;
}

interface SftpSettingsResponse {
  mode?: 'node' | 'allocation';
}

interface AfkConfigResponse {
  enabled?: boolean;
  dailyCap?: number;
}

interface StakingConfigResponse {
  enabled?: boolean;
  activeStakesCount?: number;
  activeUsersCount?: number;
  totalStakedCoins?: number;
  totalAccruedRewards?: number;
}

interface TicketsConfigResponse {
  enabled: boolean;
  openTicketsCount: number;
  closedTicketsCount: number;
  totalTicketsCount: number;
}

interface StakingToggleResponse {
  refundSummary?: {
    refundedStakesCount: number;
    refundedUsersCount: number;
    totalCoinsRefunded: number;
  };
}

interface ThemeItem {
  id: 'toledo' | 'skyport';
  name: string;
  preview: Record<string, string>;
}

interface AdminThemesResponse {
  themes?: ThemeItem[];
  defaultTheme?: 'toledo' | 'skyport';
  allowUserThemes?: boolean;
}

interface ConfigSummary {
  version?: string;
  platform_level?: string | number;
  platform_codename?: string;
}

interface RebootStatusResponse {
  needsReboot?: boolean;
}

function OverviewTabButton({
  active,
  icon: Icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: LucideIcon;
  label: string;
  badge?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 border-b-2 text-sm font-medium transition whitespace-nowrap ${
        active
          ? 'border-white text-white'
          : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
      }`}
    >
      <Icon className="w-4 h-4" />
      <span>{label}</span>
      {badge}
    </button>
  );
}

function WelcomeModal({
  isOpen,
  onClose,
  config,
}: {
  isOpen: boolean;
  onClose: () => void;
  config?: ConfigSummary;
}) {
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const { settings } = useSettings();
  const siteName = settings?.name || 'Heliactyl';

  const handleClose = () => {
    if (dontShowAgain) {
      localStorage.setItem(WELCOME_MODAL_STORAGE_KEY, 'true');
    }
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg bg-th-panel border-th-line p-6">
        <DialogHeader className="space-y-3 text-center sm:text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-th-line bg-th-raised">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <DialogTitle className="text-xl font-semibold text-white">
            Welcome to {siteName}
          </DialogTitle>
          <DialogDescription className="text-sm text-th-muted leading-relaxed">
            {config?.version ? (
              <>
                Running version <span className="font-mono text-white">{config.version}</span>
                {config.platform_codename ? ` (${config.platform_codename})` : ''}. Manage system features,
                appearance, and configuration directly from this overview.
              </>
            ) : (
              'Manage system features, appearance, and configuration directly from this overview.'
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <button
            type="button"
            className="flex items-center space-x-2 group cursor-pointer opacity-75 hover:opacity-100 transition-opacity"
            onClick={() => setDontShowAgain(!dontShowAgain)}
          >
            <Checkbox
              id="dontShowAgain"
              checked={dontShowAgain}
              onCheckedChange={(checked: boolean | 'indeterminate') => setDontShowAgain(Boolean(checked))}
              className="h-4 w-4 border-th-line-strong rounded-sm data-[state=checked]:bg-white data-[state=checked]:border-white data-[state=checked]:text-black shrink-0"
              onClick={(e: MouseEvent<HTMLButtonElement>) => e.stopPropagation()}
            />
            <span className="text-xs font-medium text-th-muted select-none">
              Don&apos;t show this again
            </span>
          </button>
          <Button
            onClick={handleClose}
            className="group w-full h-10 font-medium bg-white text-black hover:bg-neutral-200 flex items-center justify-center gap-2"
          >
            Get started
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SystemStats() {
  const { data: stats, isLoading, isError, refetch } = useQuery<SystemStatsData>({
    queryKey: ['system-stats'],
    queryFn: async () => {
      const [serversRes, usersRes, nodesRes, locationCountsRes] = await Promise.all([
        apiClient.GET('/api/servers'),
        apiClient.GET('/api/users'),
        apiClient.GET('/api/nodes'),
        apiClient.GET('/api/locations'),
      ]);
      const servers = unwrapApiResponse(serversRes, 'Failed to load servers') as {
        meta?: { pagination?: { total?: number } };
      };
      const users = unwrapApiResponse(usersRes, 'Failed to load users') as {
        meta?: { pagination?: { total?: number } };
      };
      unwrapApiResponse(nodesRes, 'Failed to load nodes');
      const locationCounts = unwrapApiResponse(locationCountsRes, 'Failed to load locations') as
        | { nodes?: number; locations?: number }
        | undefined;

      return {
        servers: servers.meta?.pagination?.total || 0,
        users: users.meta?.pagination?.total || 0,
        nodes: locationCounts?.nodes || 0,
        locations: locationCounts?.locations || 0,
      };
    },
    refetchInterval: 60000,
  });

  if (isError) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Failed to load system metrics.</span>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const statCards = [
    {
      icon: Server,
      label: 'Total Servers',
      value: stats?.servers ?? 0,
      to: '/admin/servers',
      hint: 'View servers',
    },
    {
      icon: Users,
      label: 'Total Users',
      value: stats?.users ?? 0,
      to: '/admin/users',
      hint: 'Manage users',
    },
    {
      icon: Globe,
      label: 'Locations',
      value: stats?.locations ?? 0,
      to: '/admin/nodes',
      hint: 'View regions',
    },
    {
      icon: CircuitBoard,
      label: 'Active Nodes',
      value: stats?.nodes ?? 0,
      to: '/admin/nodes',
      hint: 'Inspect nodes',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {statCards.map((stat) => (
        <Link key={stat.label} to={stat.to} className="group block focus-visible:outline-none">
          <Card className="h-full transition-colors duration-150 hover:border-th-line-strong group-focus-visible:ring-2 group-focus-visible:ring-white/30">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-th-raised border border-th-line/60 text-th-muted group-hover:text-white transition-colors">
                  <stat.icon className="w-4 h-4" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-th-muted/60 transition-transform duration-150 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
              <div className="mt-4">
                <p className="text-xs font-medium text-th-muted">{stat.label}</p>
                <div className="mt-1 text-2xl font-bold tracking-tight text-white tabular-nums">
                  {isLoading ? (
                    <Skeleton className="h-8 w-20 bg-th-raised" />
                  ) : (
                    stat.value.toLocaleString()
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

function BackupsDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [selectedBackup, setSelectedBackup] = useState<BackupEntry | null>(null);
  const [backupToDelete, setBackupToDelete] = useState<BackupEntry | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showRebootPrompt, setShowRebootPrompt] = useState(false);
  const { toast } = useToast();

  const { data: backups, isLoading, refetch } = useQuery<BackupEntry[]>({
    queryKey: ['backups'],
    queryFn: async () =>
      unwrapApiResponse(await apiClient.GET('/api/config/backups'), 'Failed to load backups') as unknown as BackupEntry[],
    enabled: isOpen,
  });

  const handleRestore = async () => {
    if (!selectedBackup) return;
    try {
      setIsRestoring(true);
      unwrapApiResponse(
        await apiClient.POST('/api/config/backups/{file}/restore', {
          params: { path: { file: selectedBackup.name } },
        }),
        'Failed to restore backup'
      );
      toast({ title: 'Configuration restored', description: 'Configuration restored from backup.' });
      setSelectedBackup(null);
      setShowRebootPrompt(true);
      void refetch();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Restore failed',
        description: getApiErrorMessage(err, 'Failed to restore backup'),
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDelete = async () => {
    if (!backupToDelete) return;
    try {
      setIsDeleting(true);
      unwrapApiResponse(
        await apiClient.DELETE('/api/config/backups/{file}', {
          params: { path: { file: backupToDelete.name } },
        }),
        'Failed to delete backup'
      );
      toast({ title: 'Backup deleted', description: 'Backup removed successfully.' });
      setBackupToDelete(null);
      void refetch();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Delete failed',
        description: getApiErrorMessage(err, 'Failed to delete backup'),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReboot = async () => {
    try {
      unwrapApiResponse(await apiClient.POST('/api/reboot'), 'Failed to reboot dashboard');
      onClose();
      setTimeout(() => window.location.reload(), 7000);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to reboot dashboard' });
    }
  };

  if (showRebootPrompt) {
    return (
      <AlertDialog open={true} onOpenChange={() => setShowRebootPrompt(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Configuration Restored</AlertDialogTitle>
            <AlertDialogDescription>
              The configuration has been restored. Would you like to reboot the dashboard now to apply the changes?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowRebootPrompt(false);
                onClose();
              }}
            >
              Later
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleReboot}>Reboot Now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl bg-th-panel border-th-line">
        <DialogHeader>
          <DialogTitle className="text-white">Configuration Backups</DialogTitle>
          <DialogDescription>
            View, restore, or delete automatic snapshots of your dashboard configuration.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="h-[380px] rounded-lg border border-th-line bg-th-deep/60">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-th-line hover:bg-transparent">
                  <TableHead className="text-th-muted">Created</TableHead>
                  <TableHead className="text-th-muted">Filename</TableHead>
                  <TableHead className="text-right text-th-muted">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, index) => (
                    <TableRow key={index} className="border-th-line">
                      <TableCell>
                        <Skeleton className="h-4 w-32 bg-th-raised" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-48 bg-th-raised" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-8 w-32 bg-th-raised" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : Array.isArray(backups) && backups.length > 0 ? (
                  backups.map((backup) => (
                    <TableRow key={backup.name} className="border-th-line">
                      <TableCell className="text-sm text-white whitespace-nowrap">
                        {formatDate(backup.timestamp)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-th-muted">
                        {backup.name}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.open(`/api/config/backups/${backup.name}`, '_blank')}
                          >
                            <FileCode className="w-3.5 h-3.5 mr-1.5" />
                            View
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedBackup(backup)}
                          >
                            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                            Restore
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-th-muted hover:text-red-400 hover:bg-red-500/10"
                            aria-label={`Delete ${backup.name}`}
                            onClick={() => setBackupToDelete(backup)}
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="py-12 text-center text-sm text-th-muted">
                      No configuration backups found. Saving configuration changes creates a snapshot automatically.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </ScrollArea>

        {selectedBackup && (
          <AlertDialog open={true} onOpenChange={() => setSelectedBackup(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Restore Configuration</AlertDialogTitle>
                <AlertDialogDescription>
                  Restore the configuration from {formatDate(selectedBackup.timestamp)}? This overwrites your current
                  configuration file and requires a dashboard reboot.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setSelectedBackup(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleRestore} disabled={isRestoring}>
                  {isRestoring ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Restoring...
                    </>
                  ) : (
                    'Restore Configuration'
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}

        {backupToDelete && (
          <AlertDialog open={true} onOpenChange={() => setBackupToDelete(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Backup</AlertDialogTitle>
                <AlertDialogDescription>
                  Delete the backup from {formatDate(backupToDelete.timestamp)}? This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setBackupToDelete(null)}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    'Delete Backup'
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SFTPModeSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedMode, setSelectedMode] = useState<'node' | 'allocation'>('node');
  const [pendingMode, setPendingMode] = useState<'node' | 'allocation' | null>(null);

  const { data, isLoading } = useQuery<SftpSettingsResponse>({
    queryKey: ['sftp-settings'],
    queryFn: async () =>
      unwrapApiResponse(await apiClient.GET('/api/settings/sftp'), 'Failed to load SFTP settings') as SftpSettingsResponse,
  });

  useEffect(() => {
    if (data?.mode) {
      setSelectedMode(data.mode);
    }
  }, [data]);

  const handleModeChange = async (mode: 'node' | 'allocation') => {
    if (mode === selectedMode || pendingMode !== null) {
      return;
    }

    try {
      setPendingMode(mode);
      unwrapApiResponse(
        await apiClient.PATCH('/api/settings/sftp', {
          body: { mode },
        }),
        'Failed to update SFTP mode'
      );
      setSelectedMode(mode);
      queryClient.setQueryData(['sftp-settings'], { mode });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sftp-settings'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.servers.all }),
      ]);
      toast({
        title: 'SFTP mode updated',
        description:
          mode === 'allocation'
            ? 'SFTP now uses the primary allocation IP.'
            : 'SFTP now uses the panel node host.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to update SFTP mode',
        description: getApiErrorMessage(err, 'Unable to save the SFTP IP mode right now.'),
      });
    } finally {
      setPendingMode(null);
    }
  };

  const options: {
    id: 'node' | 'allocation';
    title: string;
    description: string;
    icon: LucideIcon;
  }[] = [
    {
      id: 'node',
      title: 'Node host',
      description: 'Uses the daemon node host (sftp_details.ip).',
      icon: Server,
    },
    {
      id: 'allocation',
      title: 'Allocation IP',
      description: 'Uses the server primary allocation IP or alias (useful behind a proxy).',
      icon: Globe,
    },
  ];

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Upload className="w-4 h-4 text-th-muted" />
          SFTP Connection Host
        </CardTitle>
        <CardDescription>
          Choose which address is displayed in SFTP connection details on server pages.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="SFTP IP mode">
          {options.map((option) => {
            const active = selectedMode === option.id;
            const savingThis = pendingMode === option.id;
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isLoading || pendingMode !== null}
                onClick={() => void handleModeChange(option.id)}
                className={`flex flex-col items-start gap-2 rounded-lg border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-white/40 bg-th-raised/80'
                    : 'border-th-line bg-th-deep/40 hover:border-th-line-strong hover:bg-th-raised/40'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-th-muted'}`} />
                    <span className="text-sm font-medium text-white">{option.title}</span>
                  </div>
                  {savingThis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-th-muted" />
                  ) : active ? (
                    <Check className="w-3.5 h-3.5 text-white" />
                  ) : null}
                </div>
                <p className="text-xs text-th-muted leading-relaxed">{option.description}</p>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function TicketsFeatureRow() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<TicketsConfigResponse>({
    queryKey: ['admin-tickets-config'],
    queryFn: async () =>
      unwrapApiResponse(
        await apiClient.GET('/api/admin/tickets/config'),
        'Failed to load tickets configuration'
      ) as TicketsConfigResponse,
  });

  const mutation = useMutation<{ success?: boolean; enabled: boolean }, unknown, boolean>({
    mutationFn: async (enabled: boolean) =>
      unwrapApiResponse(
        await apiClient.PATCH('/api/admin/tickets/config', {
          body: { enabled },
        }),
        'Failed to update tickets configuration'
      ) as { success?: boolean; enabled: boolean },
    onSuccess: (payload, enabled) => {
      const nextEnabled = payload?.enabled ?? enabled;
      queryClient.setQueryData<TicketsConfigResponse | undefined>(['admin-tickets-config'], (prev) =>
        prev
          ? { ...prev, enabled: nextEnabled }
          : { enabled: nextEnabled, openTicketsCount: 0, closedTicketsCount: 0, totalTicketsCount: 0 }
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-tickets-config'] });
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      void queryClient.invalidateQueries({ queryKey: ['user-tickets'] });
      void queryClient.invalidateQueries({ queryKey: ['ticket-counts'] });
      void queryClient.invalidateQueries({ queryKey: ['pwa', 'support', 'tickets'] });

      toast({
        title: nextEnabled ? 'Support tickets enabled' : 'Support tickets disabled',
        description: nextEnabled
          ? 'Users can now access the Support page and open new tickets.'
          : 'Support tickets are hidden for users. Admins can still manage existing tickets.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update tickets setting',
        description: getApiErrorMessage(err, 'Unable to update tickets status right now.'),
      });
    },
  });

  const isEnabled = data?.enabled !== false;
  const openTicketsCount = data?.openTicketsCount ?? 0;
  const closedTicketsCount = data?.closedTicketsCount ?? 0;
  const totalTicketsCount = data?.totalTicketsCount ?? 0;

  return (
    <div className="space-y-4 py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-th-raised border border-th-line/60 text-th-muted">
            <Ticket className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <p id="tickets-feature-label" className="text-sm font-medium text-white">
                Support Tickets
              </p>
              <Badge
                variant="outline"
                className={
                  isEnabled
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[11px] font-medium'
                    : 'border-th-line bg-th-raised text-th-muted text-[11px] font-medium'
                }
              >
                {isEnabled ? 'Enabled' : 'Disabled'}
              </Badge>
            </div>
            <p className="text-xs text-th-muted leading-relaxed">
              Allow users to create and reply to support tickets. Disabling hides user access while preserving admin
              management.
            </p>
          </div>
        </div>
        <Switch
          aria-labelledby="tickets-feature-label"
          checked={isEnabled}
          disabled={isLoading || mutation.isPending}
          onCheckedChange={(checked: boolean) => mutation.mutate(checked)}
        />
      </div>

      <div className="pl-11 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-th-line/70 bg-th-deep/50 px-3 py-2">
            <p className="text-[11px] text-th-muted">Open tickets</p>
            <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
              {isLoading ? '—' : openTicketsCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-th-line/70 bg-th-deep/50 px-3 py-2">
            <p className="text-[11px] text-th-muted">Closed tickets</p>
            <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
              {isLoading ? '—' : closedTicketsCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-th-line/70 bg-th-deep/50 px-3 py-2">
            <p className="text-[11px] text-th-muted">Total tickets</p>
            <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
              {isLoading ? '—' : totalTicketsCount.toLocaleString()}
            </p>
          </div>
        </div>

        <Link
          to="/admin/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-th-muted hover:text-white transition-colors"
        >
          <span>Manage tickets</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

function AfkFeatureRow() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(false);
  const [dailyCap, setDailyCap] = useState(45);
  const [isSaving, setIsSaving] = useState(false);

  const { data, isLoading } = useQuery<AfkConfigResponse>({
    queryKey: ['admin-afk-config'],
    queryFn: async () =>
      unwrapApiResponse(await apiClient.GET('/api/admin/afk/config'), 'Failed to load AFK config') as AfkConfigResponse,
  });

  useEffect(() => {
    if (data?.enabled !== undefined) {
      setEnabled(data.enabled);
    }
    if (data?.dailyCap !== undefined) {
      setDailyCap(data.dailyCap);
    }
  }, [data]);

  const isDirty =
    data !== undefined && (enabled !== Boolean(data.enabled) || dailyCap !== (data.dailyCap ?? 45));

  const saveConfig = async (nextEnabled: boolean, nextCap: number) => {
    const safeCap = Number.isFinite(nextCap) && nextCap >= 1 ? Math.floor(nextCap) : 1;
    try {
      setIsSaving(true);
      unwrapApiResponse(
        await apiClient.POST('/api/admin/afk/config', {
          body: { enabled: nextEnabled, dailyCap: safeCap },
        }),
        'Failed to update AFK settings'
      );
      setEnabled(nextEnabled);
      setDailyCap(safeCap);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-afk-config'] }),
        queryClient.invalidateQueries({ queryKey: ['afk-config'] }),
      ]);
      toast({
        title: 'AFK settings updated',
        description: nextEnabled
          ? `AFK rewards enabled with a daily cap of ${safeCap.toLocaleString()} coins.`
          : 'AFK rewards disabled.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to update AFK settings',
        description: getApiErrorMessage(err, 'Unable to save AFK settings right now.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-th-raised border border-th-line/60 text-th-muted">
            <Zap className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <p id="afk-feature-label" className="text-sm font-medium text-white">
                AFK Coins
              </p>
              <Badge
                variant="outline"
                className={
                  enabled
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[11px] font-medium'
                    : 'border-th-line bg-th-raised text-th-muted text-[11px] font-medium'
                }
              >
                {enabled ? 'Enabled' : 'Disabled'}
              </Badge>
            </div>
            <p className="text-xs text-th-muted leading-relaxed">
              Reward active users with coins on the AFK page, capped per day.
            </p>
          </div>
        </div>
        <Switch
          aria-labelledby="afk-feature-label"
          checked={enabled}
          disabled={isLoading || isSaving}
          onCheckedChange={(checked: boolean) => void saveConfig(checked, dailyCap)}
        />
      </div>

      <div className="pl-11 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 max-w-[200px] space-y-1.5">
          <label htmlFor="afk-daily-cap" className="text-xs font-medium text-th-muted">
            Daily cap (coins)
          </label>
          <Input
            id="afk-daily-cap"
            type="number"
            value={dailyCap}
            onChange={(e) => setDailyCap(Number(e.target.value))}
            min={1}
            disabled={isLoading || isSaving}
            className="h-9 bg-th-deep border-th-line tabular-nums"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant={isDirty ? 'default' : 'outline'}
          disabled={isLoading || isSaving || !isDirty}
          onClick={() => void saveConfig(enabled, dailyCap)}
          className="h-9"
        >
          {isSaving ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
          Save cap
        </Button>
      </div>
    </div>
  );
}

function SavingFeatureRow() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isDisableDialogOpen, setIsDisableDialogOpen] = useState(false);

  const { data, isLoading } = useQuery<StakingConfigResponse>({
    queryKey: ['admin-staking-config'],
    queryFn: async () =>
      unwrapApiResponse(
        await apiClient.GET('/api/admin/staking/config'),
        'Failed to load staking config'
      ) as StakingConfigResponse,
  });

  const mutation = useMutation<StakingToggleResponse, unknown, boolean>({
    mutationFn: async (enabled: boolean) =>
      unwrapApiResponse(
        await apiClient.POST('/api/admin/staking/config', {
          body: { enabled },
        }),
        'Failed to update staking config'
      ) as StakingToggleResponse,
    onSuccess: (payload, enabled) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-staking-config'] });
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      void queryClient.invalidateQueries({ queryKey: ['staking-stakes'] });
      void queryClient.invalidateQueries({ queryKey: ['staking-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['staking-history'] });
      void queryClient.invalidateQueries({ queryKey: ['billingInfo'] });
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
      setIsDisableDialogOpen(false);

      if (!enabled && payload?.refundSummary) {
        const { refundedStakesCount, refundedUsersCount, totalCoinsRefunded } = payload.refundSummary;
        toast({
          title: 'Saving disabled',
          description:
            refundedStakesCount > 0
              ? `Refunded ${totalCoinsRefunded.toLocaleString()} coins across ${refundedStakesCount} stake(s) for ${refundedUsersCount} user(s).`
              : 'Saving is now disabled. No active stakes required a refund.',
        });
      } else {
        toast({
          title: 'Saving enabled',
          description: 'Users can now access Saving and create new stakes.',
        });
      }
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update Saving',
        description: getApiErrorMessage(err, 'Unable to update Saving status right now.'),
      });
    },
  });

  const isEnabled = data?.enabled !== false;
  const activeStakesCount = data?.activeStakesCount ?? 0;
  const activeUsersCount = data?.activeUsersCount ?? 0;
  const totalStakedCoins = data?.totalStakedCoins ?? 0;
  const totalAccruedRewards = Math.floor(data?.totalAccruedRewards ?? 0);

  const handleToggleChange = (nextEnabled: boolean) => {
    if (isLoading || mutation.isPending) return;
    if (!nextEnabled) {
      setIsDisableDialogOpen(true);
    } else {
      mutation.mutate(true);
    }
  };

  return (
    <>
      <div className="space-y-4 py-5 first:pt-0 last:pb-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-th-raised border border-th-line/60 text-th-muted">
              <PiggyBank className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <p id="saving-feature-label" className="text-sm font-medium text-white">
                  Wallet Saving
                </p>
                <Badge
                  variant="outline"
                  className={
                    isEnabled
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[11px] font-medium'
                      : 'border-th-line bg-th-raised text-th-muted text-[11px] font-medium'
                  }
                >
                  {isEnabled ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>
              <p className="text-xs text-th-muted leading-relaxed">
                Enable coin staking in the user wallet. Disabling refunds all active stakes without penalty.
              </p>
            </div>
          </div>
          <Switch
            aria-labelledby="saving-feature-label"
            checked={isEnabled}
            disabled={isLoading || mutation.isPending}
            onCheckedChange={handleToggleChange}
          />
        </div>

        <div className="pl-11 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-th-line/70 bg-th-deep/50 px-3 py-2">
            <p className="text-[11px] text-th-muted">Active stakes</p>
            <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
              {activeStakesCount}{' '}
              <span className="text-xs font-normal text-th-muted">
                ({activeUsersCount} user{activeUsersCount !== 1 ? 's' : ''})
              </span>
            </p>
          </div>
          <div className="rounded-lg border border-th-line/70 bg-th-deep/50 px-3 py-2">
            <p className="text-[11px] text-th-muted">Staked coins</p>
            <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
              {totalStakedCoins.toLocaleString()}
            </p>
          </div>
          <div className="rounded-lg border border-th-line/70 bg-th-deep/50 px-3 py-2">
            <p className="text-[11px] text-th-muted">Accrued rewards</p>
            <p className="mt-0.5 text-sm font-semibold text-emerald-400 tabular-nums">
              +{totalAccruedRewards.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      <AlertDialog open={isDisableDialogOpen} onOpenChange={setIsDisableDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disable Wallet Saving?</AlertDialogTitle>
            <AlertDialogDescription>
              {activeStakesCount > 0 ? (
                <>
                  This will disable the Saving tab and immediately close{' '}
                  <span className="text-white font-medium">{activeStakesCount}</span> active stake(s) across{' '}
                  <span className="text-white font-medium">{activeUsersCount}</span> user(s), refunding{' '}
                  <span className="text-white font-medium">
                    {(totalStakedCoins + totalAccruedRewards).toLocaleString()}
                  </span>{' '}
                  coins (principal + accrued rewards, zero penalty) back to their wallets.
                </>
              ) : (
                'This will hide the Saving tab and prevent users from creating new stakes until re-enabled.'
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => mutation.mutate(false)}
              disabled={mutation.isPending}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {mutation.isPending ? 'Refunding & Disabling...' : 'Disable & Refund'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ThemeSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery<AdminThemesResponse>({
    queryKey: queryKeys.adminThemes(),
    queryFn: async () =>
      unwrapApiResponse(await apiClient.GET('/api/admin/themes'), 'Failed to load themes') as AdminThemesResponse,
  });

  const mutation = useMutation<
    { success?: boolean } & AdminThemesResponse,
    unknown,
    { defaultTheme?: 'toledo' | 'skyport'; allowUserThemes?: boolean }
  >({
    mutationFn: async (patch) =>
      unwrapApiResponse(
        await apiClient.PATCH('/api/admin/themes', {
          body: patch,
        }),
        'Failed to update themes'
      ) as { success?: boolean } & AdminThemesResponse,
    onSuccess: (payload) => {
      const { success: _success, ...settings } = payload;
      queryClient.setQueryData(queryKeys.adminThemes(), settings);
      void queryClient.invalidateQueries({ queryKey: queryKeys.theme() });
    },
  });

  const save = async (
    patch: { defaultTheme?: 'toledo' | 'skyport'; allowUserThemes?: boolean },
    successMessage: string
  ) => {
    if (mutation.isPending) return;
    try {
      await mutation.mutateAsync(patch);
      toast({ title: 'Theme settings updated', description: successMessage });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to update theme settings',
        description: getApiErrorMessage(err, 'Unable to save theme settings right now.'),
      });
    }
  };

  const themes = data?.themes || [];

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Palette className="w-4 h-4 text-th-muted" />
          Dashboard Theme
        </CardTitle>
        <CardDescription>
          Default interface theme applied to all users.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isError ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <span>Failed to load theme settings.</span>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              Retry
            </Button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Default theme">
          {isLoading ? (
            <>
              <Skeleton className="h-28 w-full rounded-lg bg-th-raised" />
              <Skeleton className="h-28 w-full rounded-lg bg-th-raised" />
            </>
          ) : (
            themes.map((theme) => {
              const active = data?.defaultTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isLoading || isError || !data || mutation.isPending}
                  onClick={() =>
                    !active && save({ defaultTheme: theme.id }, `${theme.name} is now the default theme.`)
                  }
                  className={`w-full rounded-lg border p-2 text-left transition-colors active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${
                    active
                      ? 'border-white/40 bg-th-raised/60'
                      : 'border-th-line hover:border-th-line-strong'
                  }`}
                >
                  <ThemePreview preview={theme.preview} />
                  <div className="mt-2 flex items-center justify-between px-1">
                    <span className="text-sm font-medium text-white">{theme.name}</span>
                    {active ? <Check className="w-4 h-4 text-white" /> : null}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-th-line bg-th-deep/40 p-3">
          <div>
            <p id="godpack-theme-selection-label" className="text-sm font-medium text-white">
              God Pack theme selection
            </p>
            <p className="text-xs text-th-muted">
              Allow God Pack members to choose their own theme from account settings.
            </p>
          </div>
          <Switch
            aria-labelledby="godpack-theme-selection-label"
            checked={data?.allowUserThemes ?? false}
            disabled={isLoading || isError || !data || mutation.isPending}
            onCheckedChange={(checked: boolean) =>
              void save(
                { allowUserThemes: checked },
                checked ? 'God Pack members can now choose their theme.' : 'Everyone now uses the default theme.'
              )
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminOverview() {
  const [activeTab, setActiveTab] = useState<OverviewTab>('overview');
  const [showWelcome, setShowWelcome] = useState(false);
  const [configContent, setConfigContent] = useState('');
  const [savedConfigContent, setSavedConfigContent] = useState('');
  const [isLoadingConfigText, setIsLoadingConfigText] = useState(true);
  const [isRebootDialogOpen, setIsRebootDialogOpen] = useState(false);
  const [isBackupsDialogOpen, setIsBackupsDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRebooting, setIsRebooting] = useState(false);
  const { toast } = useToast();
  const { settings } = useSettings();
  const queryClient = useQueryClient();

  const { data: config, isLoading: loadingConfig } = useQuery<ConfigSummary>({
    queryKey: ['config'],
    queryFn: async () =>
      unwrapApiResponse(await apiClient.GET('/api/config'), 'Failed to load config') as ConfigSummary,
  });

  const { data: rebootStatus, isLoading: loadingReboot } = useQuery<RebootStatusResponse>({
    queryKey: ['rebootStatus'],
    queryFn: async () =>
      unwrapApiResponse(
        await apiClient.GET('/api/reboot/status'),
        'Failed to load reboot status'
      ) as RebootStatusResponse,
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (!settings) {
      return;
    }
    setShowWelcome(localStorage.getItem(WELCOME_MODAL_STORAGE_KEY) !== 'true');
  }, [settings]);

  useEffect(() => {
    let active = true;
    const fetchConfigContent = async () => {
      try {
        setIsLoadingConfigText(true);
        const data = unwrapApiResponse(
          await apiClient.GET('/api/config/raw', { parseAs: 'text' }),
          'Failed to load configuration file'
        ) as string;
        if (active) {
          setConfigContent(data);
          setSavedConfigContent(data);
        }
      } catch {
        if (active) {
          toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to load configuration file',
          });
        }
      } finally {
        if (active) {
          setIsLoadingConfigText(false);
        }
      }
    };
    void fetchConfigContent();
    return () => {
      active = false;
    };
  }, [toast]);

  const isConfigDirty = configContent !== savedConfigContent;
  const configLineCount = useMemo(
    () => (configContent ? configContent.split('\n').length : 0),
    [configContent]
  );

  const handleSaveConfig = async () => {
    if (isSaving) return;
    try {
      setIsSaving(true);
      unwrapApiResponse(
        await apiClient.POST('/api/config/raw', {
          body: configContent,
          headers: { 'Content-Type': 'text/plain' },
          bodySerializer: (body) => body as string,
        }),
        'Failed to save configuration'
      );
      setSavedConfigContent(configContent);
      void queryClient.invalidateQueries({ queryKey: ['rebootStatus'] });
      void queryClient.invalidateQueries({ queryKey: ['backups'] });
      toast({
        title: 'Configuration saved',
        description: 'A backup snapshot was created. Reboot the dashboard to apply changes.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: getApiErrorMessage(err, 'Failed to save configuration'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReboot = async () => {
    try {
      setIsRebooting(true);
      setIsRebootDialogOpen(false);
      unwrapApiResponse(await apiClient.POST('/api/reboot'), 'Failed to initiate reboot');
      setTimeout(() => window.location.reload(), 7000);
    } catch {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to initiate reboot' });
      setIsRebooting(false);
    }
  };

  if (loadingConfig || loadingReboot) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-36 bg-th-raised" />
            <Skeleton className="h-4 w-72 bg-th-raised" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-28 bg-th-raised" />
            <Skeleton className="h-9 w-36 bg-th-raised" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl bg-th-raised" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Skeleton className="xl:col-span-7 h-80 rounded-xl bg-th-raised" />
          <Skeleton className="xl:col-span-5 h-80 rounded-xl bg-th-raised" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <WelcomeModal isOpen={showWelcome} onClose={() => setShowWelcome(false)} config={config} />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">Overview</h1>
            {config?.version ? (
              <Badge
                variant="outline"
                className="border-th-line bg-th-raised/70 text-th-muted font-mono text-xs font-normal"
              >
                {config.version}
                {config.platform_level ? ` · Platform ${config.platform_level}` : ''}
                {config.platform_codename ? ` · ${config.platform_codename}` : ''}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-th-muted">
            Monitor system capacity, toggle platform features, and manage configuration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setIsBackupsDialogOpen(true)}>
            <Archive className="w-4 h-4 mr-2" />
            Backups
          </Button>
          <Button
            onClick={() => setIsRebootDialogOpen(true)}
            variant={rebootStatus?.needsReboot ? 'default' : 'outline'}
            disabled={isRebooting}
          >
            {isRebooting ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Rebooting...
              </>
            ) : rebootStatus?.needsReboot ? (
              <>
                <span className="mr-2 h-2 w-2 rounded-full bg-amber-400" />
                Reboot Required
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 mr-2" />
                Reboot Dashboard
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Pending Reboot Banner */}
      {rebootStatus?.needsReboot ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>Configuration changes are pending and require a dashboard reboot to take effect.</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="border-amber-500/40 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20 shrink-0"
            onClick={() => setIsRebootDialogOpen(true)}
            disabled={isRebooting}
          >
            Reboot now
          </Button>
        </div>
      ) : null}

      {/* Navigation Tabs */}
      <div className="border-b border-th-line overflow-x-auto">
        <div className="flex items-center gap-1">
          <OverviewTabButton
            active={activeTab === 'overview'}
            icon={LayoutDashboard}
            label="Overview"
            onClick={() => setActiveTab('overview')}
          />
          <OverviewTabButton
            active={activeTab === 'config'}
            icon={FileCode}
            label="Configuration"
            badge={
              isConfigDirty ? (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-label="Unsaved changes" />
              ) : undefined
            }
            onClick={() => setActiveTab('config')}
          />
        </div>
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' ? (
        <div className="space-y-6">
          <SystemStats />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Platform Features */}
            <div className="xl:col-span-7 space-y-6">
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sliders className="w-4 h-4 text-th-muted" />
                    Platform Features
                  </CardTitle>
                  <CardDescription>
                    Enable or disable optional dashboard modules in real time. Changes apply immediately.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-th-line/70">
                  <TicketsFeatureRow />
                  <AfkFeatureRow />
                  <SavingFeatureRow />
                </CardContent>
              </Card>
            </div>

            {/* Appearance & Connectivity */}
            <div className="xl:col-span-5 space-y-6">
              <ThemeSettings />
              <SFTPModeSettings />
            </div>
          </div>
        </div>
      ) : (
        /* Configuration Editor Tab */
        <Card className="flex flex-col">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCode className="w-4 h-4 text-th-muted" />
                  Configuration Editor
                </CardTitle>
                <Badge variant="outline" className="border-th-line bg-th-raised/70 font-mono text-[11px] text-th-muted">
                  config.toml
                </Badge>
                {isConfigDirty ? (
                  <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-300 text-[11px]">
                    Unsaved changes
                  </Badge>
                ) : null}
              </div>
              <CardDescription>
                Edit your dashboard configuration directly. Saving automatically creates a backup snapshot.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isConfigDirty ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfigContent(savedConfigContent)}
                  disabled={isSaving}
                >
                  <Undo2 className="w-3.5 h-3.5 mr-1.5" />
                  Revert
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsBackupsDialogOpen(true)}
              >
                <Archive className="w-3.5 h-3.5 mr-1.5" />
                Backups
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSaveConfig()}
                disabled={isSaving || isLoadingConfigText || !isConfigDirty}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                )}
                Save Changes
              </Button>
            </div>
          </CardHeader>

          <CardContent className="pb-4">
            {isLoadingConfigText ? (
              <Skeleton className="h-[520px] w-full rounded-lg bg-th-raised" />
            ) : (
              <textarea
                aria-label="Configuration file editor"
                value={configContent}
                onChange={(e) => setConfigContent(e.target.value)}
                className="w-full min-h-[480px] h-[calc(100vh-24rem)] p-4 bg-th-deep font-mono text-sm leading-relaxed text-white resize-y focus:outline-none focus-visible:ring-1 focus-visible:ring-th-line-strong border border-th-line rounded-lg"
                spellCheck={false}
              />
            )}
          </CardContent>

          <CardFooter className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-th-line/70 pt-4 text-xs text-th-muted">
            <span className="font-mono tabular-nums">{configLineCount} lines</span>
            <span>
              {rebootStatus?.needsReboot
                ? 'Pending changes require a reboot to apply.'
                : 'Syntax errors in config.toml may prevent the dashboard from starting.'}
            </span>
          </CardFooter>
        </Card>
      )}

      <BackupsDialog isOpen={isBackupsDialogOpen} onClose={() => setIsBackupsDialogOpen(false)} />

      <AlertDialog open={isRebootDialogOpen} onOpenChange={setIsRebootDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reboot Dashboard</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to reboot the dashboard? Active connections will be briefly interrupted while the
              server restarts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsRebootDialogOpen(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleReboot()} disabled={isRebooting}>
              {isRebooting ? 'Rebooting...' : 'Reboot Dashboard'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
