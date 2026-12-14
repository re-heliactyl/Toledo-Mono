import { useState, useEffect, type MouseEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { formatDate } from '@/lib/format';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  Save,
  Archive,
  FileCode,
  Upload,
  Check,
  RotateCcw,
  Users,
  Server,
  ChevronRight,
  ArrowRight,
  Box,
  CircuitBoard,
  Trash,
  Globe,
  Zap,
  Palette,
  PiggyBank
} from 'lucide-react';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { useSettings } from '../../hooks/useSettings';
import { Switch } from '@/components/ui/switch';
import { ThemePreview } from '@/components/ThemePreview';
import { queryKeys } from '@/lib/queryKeys';

const WELCOME_MODAL_STORAGE_KEY = 'heliactyl-next-welcome-hidden';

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

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const maybeResponse = (err as { response?: { data?: { error?: string } } }).response;
    if (maybeResponse?.data?.error) {
      return maybeResponse.data.error;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

// Welcome Modal Component
function WelcomeModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const { settings } = useSettings();
  const siteName = settings?.name || "Heliactyl";

  const handleClose = () => {
    if (dontShowAgain) {
      localStorage.setItem(WELCOME_MODAL_STORAGE_KEY, 'true');
    }
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl bg-[#0a0a0a] border-neutral-800 p-8">
        <DialogHeader className="sr-only">
          <DialogTitle>{siteName} welcome</DialogTitle>
          <DialogDescription>
            Welcome to the latest version of {siteName}. Review the overview and choose whether to hide this welcome message in the future.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 flex flex-col items-center">
          <div className="relative space-y-6 flex flex-col items-center text-center w-full">
            <img src="https://i.imgur.com/7rsHr8H.png" alt="Heliactyl Next Logo" width="96" height="96" loading="lazy" className="w-auto h-24 mb-4" />
            <div className="space-y-2">
              <h2 className="text-3xl font-bold text-white tracking-tight">Heliactyl Next 10.0.0 (Toledo)</h2>
              <p className="text-neutral-400 max-w-lg leading-relaxed">
                The next generation of Heliactyl Next is here. New year, new look, new features and improvements.
                We're excited to have you join us now that you've upgraded from Heliactyl!
              </p>
            </div>
          </div>

          <div className="w-full mt-10 space-y-4">
            <button
              type="button"
              className="flex items-center space-x-2 group cursor-pointer opacity-60 hover:opacity-100 transition-opacity ml-1"
              onClick={() => setDontShowAgain(!dontShowAgain)}
            >
              <Checkbox
                id="dontShowAgain"
                checked={dontShowAgain}
                onCheckedChange={(checked: boolean | 'indeterminate') => setDontShowAgain(Boolean(checked))}
                className="h-4 w-4 border-neutral-700 rounded-sm transition-all duration-200 group-hover:border-neutral-500 data-[state=checked]:bg-white data-[state=checked]:border-white data-[state=checked]:text-black shrink-0"
                onClick={(e: MouseEvent<HTMLButtonElement>) => e.stopPropagation()}
              />
              <span
                className="text-[0.7rem] uppercase tracking-widest font-bold text-neutral-400 cursor-pointer select-none whitespace-nowrap"
              >
                Don't show this again
              </span>
            </button>
            <Button
              onClick={handleClose}
              className="group w-full h-12 text-base font-bold transition-all duration-300 active:scale-[0.98] bg-white text-black hover:bg-neutral-100 flex items-center justify-center gap-2 rounded-xl"
            >
              Explore Heliactyl Next
              <ArrowRight className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-1" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}


// System Stats Component
function SystemStats() {
  const { data: stats, isLoading } = useQuery<SystemStatsData>({
    queryKey: ['system-stats'],
    queryFn: async () => {
      const [serversRes, usersRes, nodesRes, locationCountsRes] = await Promise.all([
        apiClient.GET('/api/servers'),
        apiClient.GET('/api/users'),
        apiClient.GET('/api/nodes'),
        apiClient.GET('/api/locations')
      ]);
      const servers = unwrapApiResponse(serversRes, 'Failed to load servers') as { meta: { pagination: { total?: number } } };
      const users = unwrapApiResponse(usersRes, 'Failed to load users') as { meta: { pagination: { total?: number } } };
      unwrapApiResponse(nodesRes, 'Failed to load nodes');
      const locationCounts = unwrapApiResponse(locationCountsRes, 'Failed to load locations') as { nodes?: number; locations?: number } | undefined;

      return {
        servers: servers.meta.pagination.total || 0,
        users: users.meta.pagination.total || 0,
        nodes: locationCounts?.nodes || 0,
        locations: locationCounts?.locations || 0
      };
    },
    refetchInterval: 60000
  });

  const statCards = [
    { icon: Server, label: 'Total Servers', value: stats?.servers || 0 },
    { icon: Users, label: 'Total Users', value: stats?.users || 0 },
    { icon: Globe, label: 'Locations', value: stats?.locations || 0 },
    { icon: CircuitBoard, label: 'Active Nodes', value: stats?.nodes || 0 }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {statCards.map((stat) => (
        <Card key={stat.label}>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-th-raised rounded-lg">
                <stat.icon className="w-6 h-6 text-neutral-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-400">{stat.label}</p>
                <div className="text-2xl font-bold text-white">
                  {isLoading ? (
                    <div className="h-8 w-16 bg-neutral-800 animate-pulse rounded" />
                  ) : (
                    (stat.value || 0).toLocaleString()
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// Backup Management Dialog
function BackupsDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [selectedBackup, setSelectedBackup] = useState<BackupEntry | null>(null);
  const [backupToDelete, setBackupToDelete] = useState<BackupEntry | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showRebootPrompt, setShowRebootPrompt] = useState(false);
  const { toast } = useToast();

  const { data: backups, isLoading, refetch } = useQuery<BackupEntry[]>({
    queryKey: ['backups'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/config/backups'), 'Failed to load backups') as unknown as BackupEntry[],
    enabled: isOpen
  });

  const handleRestore = async () => {
    if (!selectedBackup) return;
    try {
      setIsRestoring(true);
      unwrapApiResponse(await apiClient.POST('/api/config/backups/{file}/restore', {
        params: { path: { file: selectedBackup.name } },
      }), 'Failed to restore backup');
      toast({ title: "Success", description: "Configuration restored successfully." });
      setShowRebootPrompt(true);
      refetch();
    } catch (err) {
      toast({ variant: "destructive", title: "Error", description: getApiErrorMessage(err, 'Failed to restore backup') });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDelete = async () => {
    if (!backupToDelete) return;
    try {
      setIsDeleting(true);
      unwrapApiResponse(await apiClient.DELETE('/api/config/backups/{file}', {
        params: { path: { file: backupToDelete.name } },
      }), 'Failed to delete backup');
      toast({ title: "Success", description: "Backup deleted successfully." });
      setBackupToDelete(null);
      refetch();
    } catch (err) {
      toast({ variant: "destructive", title: "Error", description: getApiErrorMessage(err, 'Failed to delete backup') });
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
      toast({ variant: "destructive", title: "Error", description: 'Failed to reboot dashboard' });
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
            <AlertDialogCancel onClick={() => {
              setShowRebootPrompt(false);
              onClose();
            }}>Later</AlertDialogCancel>
            <AlertDialogAction onClick={handleReboot}>Reboot Now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl bg-[#0a0a0a] border-neutral-800">
        <DialogHeader>
          <DialogTitle className="text-white">Configuration Backups</DialogTitle>
          <DialogDescription>
            View and manage your dashboard configuration backups. You can restore to a previous version if needed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <ScrollArea className="h-[400px] rounded-md border border-neutral-800">
            <div className="overflow-x-auto"><Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-neutral-400">Date</TableHead>
                  <TableHead className="text-neutral-400">Filename</TableHead>
                  <TableHead className="text-right text-neutral-400">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={3}>
                      <div className="flex items-center justify-center py-4 text-white">
                        <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                        Loading backups...
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  <>
                    {Array.isArray(backups) && backups.map((backup) => (
                      <TableRow key={backup.name}>
                        <TableCell className="text-white">{formatDate(backup.timestamp)}</TableCell>
                        <TableCell className="font-mono text-sm text-neutral-300">{backup.name}</TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="bg-neutral-800 hover:bg-neutral-700 text-white border-neutral-700"
                            onClick={() => window.open(`/api/config/backups/${backup.name}`, '_blank')}
                          >
                            <FileCode className="w-4 h-4 mr-2" />
                            View
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="bg-white hover:bg-neutral-200 text-black border-white"
                            onClick={() => setSelectedBackup(backup)}
                          >
                            <RotateCcw className="w-4 h-4 mr-2" />
                            Restore
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="bg-red-500 hover:bg-red-600 text-white border-red-500"
                            onClick={() => setBackupToDelete(backup)}
                          >
                            <Trash className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {!backups?.length && (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-neutral-500">
                          No backups found
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                )}
              </TableBody>
            </Table></div>
          </ScrollArea>
        </div>

        {selectedBackup && (
          <AlertDialog open={true} onOpenChange={() => setSelectedBackup(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Restore Configuration</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to restore the configuration from {formatDate(selectedBackup.timestamp)}?
                  This will overwrite your current configuration and require a dashboard reboot.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setSelectedBackup(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction onClick={handleRestore} disabled={isRestoring}>
                  {isRestoring ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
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
                  Are you sure you want to delete the backup from {formatDate(backupToDelete.timestamp)}?
                  This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel onClick={() => setBackupToDelete(null)}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-red-500 hover:bg-red-600">
                  {isDeleting ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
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
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SFTPModeSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedMode, setSelectedMode] = useState<'node' | 'allocation'>('node');
  const [isSaving, setIsSaving] = useState(false);

  const { data, isLoading } = useQuery<SftpSettingsResponse>({
    queryKey: ['sftp-settings'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/settings/sftp'), 'Failed to load SFTP settings') as SftpSettingsResponse
  });

  useEffect(() => {
    if (data?.mode) {
      setSelectedMode(data.mode);
    }
  }, [data]);

  const handleModeChange = async (mode: 'node' | 'allocation') => {
    if (mode === selectedMode || isSaving) {
      return;
    }

    try {
      setIsSaving(true);
      unwrapApiResponse(await apiClient.PATCH('/api/settings/sftp', {
        body: { mode },
      }), 'Failed to update SFTP mode');
      setSelectedMode(mode);
      queryClient.setQueryData(['sftp-settings'], { mode });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sftp-settings'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.servers.all }),
      ]);
      toast({
        title: 'SFTP mode updated',
        description: mode === 'allocation'
          ? 'SFTP now uses the primary allocation IP.'
          : 'SFTP now uses the Skyport node host.'
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to update SFTP mode',
        description: getApiErrorMessage(err, 'Unable to save the SFTP IP mode right now.')
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="w-4 h-4" />
          SFTP IP Mode
        </CardTitle>
        <CardDescription>
          Controls which IP is shown in SFTP connection details across server pages.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button
          variant={selectedMode === 'node' ? 'default' : 'outline'}
          className="w-full justify-start"
          disabled={isLoading || isSaving}
          onClick={() => handleModeChange('node')}
        >
          {isLoading || (isSaving && selectedMode !== 'node') ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Server className="w-4 h-4 mr-2" />
          )}
          Node host
        </Button>

        <Button
          variant={selectedMode === 'allocation' ? 'default' : 'outline'}
          className="w-full justify-start"
          disabled={isLoading || isSaving}
          onClick={() => handleModeChange('allocation')}
        >
          {isLoading || (isSaving && selectedMode !== 'allocation') ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Globe className="w-4 h-4 mr-2" />
          )}
          Allocation IP
        </Button>

        <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-sm text-neutral-400 space-y-1">
          <p><span className="text-white">Node host:</span> uses the Skyport node host (<code className="text-neutral-200">sftp_details.ip</code>).</p>
          <p><span className="text-white">Allocation IP:</span> uses the server primary allocation IP or alias, useful behind a proxy.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function AFKSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(false);
  const [dailyCap, setDailyCap] = useState(45);
  const [isSaving, setIsSaving] = useState(false);

  const { data, isLoading } = useQuery<AfkConfigResponse>({
    queryKey: ['admin-afk-config'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/afk/config'), 'Failed to load AFK config') as AfkConfigResponse
  });

  useEffect(() => {
    if (data?.enabled !== undefined) {
      setEnabled(data.enabled);
    }
    if (data?.dailyCap !== undefined) {
      setDailyCap(data.dailyCap);
    }
  }, [data]);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      unwrapApiResponse(await apiClient.POST('/api/admin/afk/config', {
        body: { enabled, dailyCap },
      }), 'Failed to update AFK settings');
      queryClient.invalidateQueries({ queryKey: ['admin-afk-config'] });
      queryClient.invalidateQueries({ queryKey: ['afk-config'] });
      toast({
        title: 'AFK settings updated',
        description: enabled ? `AFK is now enabled with a daily cap of ${dailyCap} coins.` : 'AFK is now disabled.'
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to update AFK settings',
        description: getApiErrorMessage(err, 'Unable to save AFK settings right now.')
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Zap className="w-4 h-4" />
          AFK Coins
        </CardTitle>
        <CardDescription>
          Enable or disable the AFK coins feature and set daily earning limits.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Enable AFK</span>
          <Button
            variant={enabled ? 'default' : 'outline'}
            size="sm"
            disabled={isLoading}
            onClick={() => setEnabled(!enabled)}
          >
            {enabled ? 'Enabled' : 'Disabled'}
          </Button>
        </div>

        <div className="space-y-2">
          <label htmlFor="dailyCap" className="text-sm font-medium">Daily Cap</label>
          <Input
            id="dailyCap"
            type="number"
            value={dailyCap}
            onChange={(e) => setDailyCap(Number(e.target.value))}
            min={1}
            disabled={isLoading}
            className="bg-neutral-950"
          />
          <p className="text-xs text-neutral-500">
            Maximum coins a user can earn per day while AFK rewards are enabled.
          </p>
        </div>

        <Button onClick={handleSave} disabled={isSaving} className="w-full">
          {isSaving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-2" />
          )}
          Save Settings
        </Button>
      </CardContent>
    </Card>
  );
}

function SavingSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isDisableDialogOpen, setIsDisableDialogOpen] = useState(false);

  const { data, isLoading } = useQuery<StakingConfigResponse>({
    queryKey: ['admin-staking-config'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/staking/config'), 'Failed to load staking config') as StakingConfigResponse
  });

  const mutation = useMutation<StakingToggleResponse, unknown, boolean>({
    mutationFn: async (enabled: boolean) => unwrapApiResponse(await apiClient.POST('/api/admin/staking/config', {
      body: { enabled },
    }), 'Failed to update staking config') as StakingToggleResponse,
    onSuccess: (payload, enabled) => {
      queryClient.invalidateQueries({ queryKey: ['admin-staking-config'] });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['staking-stakes'] });
      queryClient.invalidateQueries({ queryKey: ['staking-summary'] });
      queryClient.invalidateQueries({ queryKey: ['staking-history'] });
      queryClient.invalidateQueries({ queryKey: ['billingInfo'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      setIsDisableDialogOpen(false);

      if (!enabled && payload?.refundSummary) {
        const { refundedStakesCount, refundedUsersCount, totalCoinsRefunded } = payload.refundSummary;
        toast({
          title: 'Saving disabled',
          description: refundedStakesCount > 0
            ? `Refunded ${totalCoinsRefunded.toLocaleString()} coins across ${refundedStakesCount} stake(s) for ${refundedUsersCount} user(s).`
            : 'Saving is now disabled. No active stakes required a refund.'
        });
      } else {
        toast({
          title: 'Saving enabled',
          description: 'Users can now access Saving and create new stakes.'
        });
      }
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update Saving',
        description: getApiErrorMessage(err, 'Unable to update Saving status right now.')
      });
    }
  });

  const isEnabled = data?.enabled !== false;
  const activeStakesCount = data?.activeStakesCount ?? 0;
  const activeUsersCount = data?.activeUsersCount ?? 0;
  const totalStakedCoins = data?.totalStakedCoins ?? 0;
  const totalAccruedRewards = Math.floor(data?.totalAccruedRewards ?? 0);

  const handleToggleRequest = () => {
    if (isLoading || mutation.isPending) return;
    if (isEnabled) {
      setIsDisableDialogOpen(true);
    } else {
      mutation.mutate(true);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PiggyBank className="w-4 h-4" />
            Wallet Saving
          </CardTitle>
          <CardDescription>
            Enable or disable coin saving/staking. Disabling immediately refunds all active stakes without penalty.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Status</span>
            <Button
              variant={isEnabled ? 'default' : 'outline'}
              size="sm"
              disabled={isLoading || mutation.isPending}
              onClick={handleToggleRequest}
            >
              {mutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : null}
              {isEnabled ? 'Enabled' : 'Disabled'}
            </Button>
          </div>

          <div className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3 text-xs text-neutral-400 space-y-1">
            <div className="flex justify-between">
              <span>Active stakes</span>
              <span className="text-white font-medium">{activeStakesCount} ({activeUsersCount} user{activeUsersCount !== 1 ? 's' : ''})</span>
            </div>
            <div className="flex justify-between">
              <span>Staked coins</span>
              <span className="text-white font-medium">{totalStakedCoins.toLocaleString()} coins</span>
            </div>
            <div className="flex justify-between">
              <span>Accrued rewards</span>
              <span className="text-emerald-400 font-medium">+{totalAccruedRewards.toLocaleString()} coins</span>
            </div>
          </div>
        </CardContent>
      </Card>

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
                  <span className="text-white font-medium">{(totalStakedCoins + totalAccruedRewards).toLocaleString()}</span>{' '}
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
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/admin/themes'), 'Failed to load themes') as AdminThemesResponse
  });

  const mutation = useMutation<
    { success?: boolean } & AdminThemesResponse,
    unknown,
    { defaultTheme?: 'toledo' | 'skyport'; allowUserThemes?: boolean }
  >({
    mutationFn: async (patch) => unwrapApiResponse(await apiClient.PATCH('/api/admin/themes', {
      body: patch,
    }), 'Failed to update themes') as { success?: boolean } & AdminThemesResponse,
    onSuccess: (payload) => {
      const { success: _success, ...settings } = payload;
      queryClient.setQueryData(queryKeys.adminThemes(), settings);
      queryClient.invalidateQueries({ queryKey: queryKeys.theme() });
    }
  });

  const save = async (patch: { defaultTheme?: 'toledo' | 'skyport'; allowUserThemes?: boolean }, successMessage: string) => {
    if (mutation.isPending) return;
    try {
      await mutation.mutateAsync(patch);
      toast({ title: 'Theme settings updated', description: successMessage });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to update theme settings',
        description: getApiErrorMessage(err, 'Unable to save theme settings right now.')
      });
    }
  };

  const themes = data?.themes || [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Palette className="w-4 h-4" />
          Dashboard Theme
        </CardTitle>
        <CardDescription>
          Default theme for every user. God Pack members can override it from their account.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isError ? (
          <div className="flex items-center justify-between gap-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <span>Failed to load theme settings.</span>
            <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : null}
        <div className="space-y-2" role="radiogroup" aria-label="Default theme">
          {isLoading && (
            <div className="flex h-24 items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-neutral-500" />
            </div>
          )}
          {themes.map((theme) => {
            const active = data?.defaultTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isLoading || isError || !data || mutation.isPending}
                onClick={() => !active && save({ defaultTheme: theme.id }, `${theme.name} is now the default theme.`)}
                className={`w-full rounded-lg border p-2 text-left transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${active ? 'border-white/40' : 'border-neutral-800 hover:border-neutral-700'}`}
              >
                <ThemePreview preview={theme.preview} />
                <div className="mt-2 flex items-center justify-between px-1">
                  <span className="text-sm font-medium">{theme.name}</span>
                  {active ? <Check className="w-4 h-4" /> : null}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-md border border-neutral-800 p-3">
          <div>
            <p id="godpack-theme-selection-label" className="text-sm font-medium">God Pack theme selection</p>
            <p className="text-xs text-neutral-500">Let God Pack members pick their own theme.</p>
          </div>
          <Switch
            aria-labelledby="godpack-theme-selection-label"
            checked={data?.allowUserThemes ?? false}
            disabled={isLoading || isError || !data || mutation.isPending}
            onCheckedChange={(checked: boolean) => save(
              { allowUserThemes: checked },
              checked ? 'God Pack members can now choose their theme.' : 'Everyone now uses the default theme.'
            )}
          />
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminOverview() {
  const [showWelcome, setShowWelcome] = useState(false);
  const [configContent, setConfigContent] = useState('');
  const [isRebootDialogOpen, setIsRebootDialogOpen] = useState(false);
  const [isBackupsDialogOpen, setIsBackupsDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRebooting, setIsRebooting] = useState(false);
  const { toast } = useToast();
  const { settings } = useSettings();

  const { data: config, isLoading: loadingConfig } = useQuery<ConfigSummary>({
    queryKey: ['config'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/config'), 'Failed to load config') as ConfigSummary
  });

  const { data: rebootStatus, isLoading: loadingReboot } = useQuery<RebootStatusResponse>({
    queryKey: ['rebootStatus'],
    queryFn: async () => unwrapApiResponse(await apiClient.GET('/api/reboot/status'), 'Failed to load reboot status') as RebootStatusResponse,
    refetchInterval: 5000
  });

  useEffect(() => {
    if (!settings) {
      return;
    }

    setShowWelcome(localStorage.getItem(WELCOME_MODAL_STORAGE_KEY) !== 'true');
  }, [settings]);

  useEffect(() => {
    const fetchConfigContent = async () => {
      try {
        const data = unwrapApiResponse(await apiClient.GET('/api/config/raw', { parseAs: 'text' }), 'Failed to load configuration file') as string;
        setConfigContent(data);
      } catch {
        toast({ variant: "destructive", title: "Error", description: 'Failed to load configuration file' });
      }
    };
    fetchConfigContent();
  }, [toast]);

  const handleSaveConfig = async () => {
    try {
      setIsSaving(true);

      unwrapApiResponse(await apiClient.POST('/api/config/raw', {
        body: configContent,
        headers: { 'Content-Type': 'text/plain' },
        bodySerializer: (body) => body as string,
      }), 'Failed to save configuration');

      toast({ title: "Success", description: "Configuration saved successfully. A reboot is required to apply changes." });
    } catch (err) {
      toast({ variant: "destructive", title: "Error", description: getApiErrorMessage(err, 'Failed to save configuration') });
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
      toast({ variant: "destructive", title: "Error", description: 'Failed to initiate reboot' });
      setIsRebooting(false);
    }
  };

  const handleCreateBackup = async () => {
    try {
      await handleSaveConfig();
      setIsBackupsDialogOpen(true);
    } catch {
      toast({ variant: "destructive", title: "Error", description: 'Failed to create backup' });
    }
  };

  if (loadingConfig || loadingReboot) {
    return (
      <div className="p-6">
        <div className="h-8 w-32 bg-neutral-800 rounded animate-pulse mb-6" />
        <div className="grid gap-6">
          <div className="h-40 bg-neutral-800 rounded animate-pulse" />
          <div className="h-40 bg-neutral-800 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950">
      <WelcomeModal
        isOpen={showWelcome}
        onClose={() => setShowWelcome(false)}
      />

      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Overview</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleCreateBackup}
            >
              <Archive className="w-4 h-4 mr-2" />
              Create Backup
            </Button>
            <Button
              onClick={() => setIsRebootDialogOpen(true)}
              variant={rebootStatus?.needsReboot ? "default" : "outline"}
              disabled={isRebooting}
            >
              {isRebooting ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Rebooting...
                </>
              ) : rebootStatus?.needsReboot ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2" />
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

        {/* System Overview Section */}
        <div className="grid gap-6 mb-6">
          <Card>
            <CardHeader>
              <CardTitle>System Overview</CardTitle>
              <CardDescription>Current system status and statistics</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-1">
                <div className="flex items-center text-sm">
                  <Badge variant="outline" className="mr-2">{config?.version}</Badge>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                  <span className="text-neutral-400">Platform {config?.platform_level}</span>
                  <ChevronRight className="w-4 h-4 text-neutral-500" />
                  <span className="text-neutral-400">"{config?.platform_codename}"</span>
                </div>
              </div>
              <SystemStats />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 grid-cols-1 lg:grid-cols-4">
          {/* Main Configuration Section */}
          <div className="col-span-1 lg:col-span-3">
            <Card className="flex flex-col h-[calc(100vh-20rem)]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileCode className="w-4 h-4" />
                  Configuration Editor
                </CardTitle>
                <CardDescription>
                  Edit your dashboard's configuration file directly. Be careful as incorrect changes may break your dashboard.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 pb-0">
                <div className="h-full">
                  <textarea
                    value={configContent}
                    onChange={(e) => setConfigContent(e.target.value)}
                    className="w-full h-full p-4 bg-neutral-950 font-mono text-sm text-white resize-none focus:outline-none border border-neutral-800 rounded-md"
                    spellCheck={false}
                  />
                </div>
              </CardContent>
              <CardFooter className="flex justify-between mt-4">
                <div className="text-sm text-neutral-500">
                  {rebootStatus?.needsReboot && (
                    <span className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-yellow-500" />
                      Reboot required to apply changes
                    </span>
                  )}
                </div>
                <Button onClick={handleSaveConfig} disabled={isSaving}>
                  {isSaving ? (
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}
                  Save Changes
                </Button>
              </CardFooter>
            </Card>
          </div>

          {/* Quick Actions Section */}
          <div className="space-y-6">
            <ThemeSettings />
            <SFTPModeSettings />
            <AFKSettings />
            <SavingSettings />
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Common administrative tasks</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => setIsBackupsDialogOpen(true)}
                  >
                    <Archive className="w-4 h-4 mr-2" />
                    Config Backups
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start hidden"
                    onClick={() => window.open('/api/config/backups', '_blank')}
                  >
                    <FileCode className="w-4 h-4 mr-2" />
                    View Backup Files
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start hidden"
                    onClick={async () => {
                      try {
                        unwrapApiResponse(await apiClient.POST('/api/panel/rebuild'), 'Failed to rebuild panel');
                        toast({ title: "Success", description: "Panel rebuild initiated successfully" });
                      } catch {
                        toast({ variant: "destructive", title: "Error", description: "Failed to rebuild panel" });
                      }
                    }}
                  >
                    <Box className="w-4 h-4 mr-2" />
                    Rebuild Panel
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <BackupsDialog
        isOpen={isBackupsDialogOpen}
        onClose={() => setIsBackupsDialogOpen(false)}
      />

      <AlertDialog open={isRebootDialogOpen} onOpenChange={setIsRebootDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reboot Dashboard</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to reboot the dashboard? All active connections will be temporarily disconnected.
              {rebootStatus?.needsReboot && (
                <Alert className="mt-2">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Configuration changes have been detected that require a reboot to take effect.
                  </AlertDescription>
                </Alert>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsRebootDialogOpen(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleReboot} disabled={isRebooting}>
              {isRebooting ? 'Rebooting...' : 'Reboot Dashboard'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
