import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { apiClient, unwrapApiResponse, type components } from '@/lib/api/client';
import { showApiErrorToast } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

type InspectAltConflictResponse = components['schemas']['adminAltConflictInspectResponse'];
type AltUserSummary = InspectAltConflictResponse['candidates'][number];

interface AltConflictDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialQuery?: string;
  onResolved: () => void;
}

function AccountCard({
  role,
  user,
}: {
  role: 'keep' | 'ban';
  user: AltUserSummary | null;
}) {
  const isKeep = role === 'keep';

  return (
    <div
      className={`rounded-lg border p-4 space-y-3 ${
        isKeep
          ? 'border-emerald-500/30 bg-emerald-500/5'
          : 'border-red-500/30 bg-red-500/5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isKeep ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <Ban className="h-4 w-4 text-red-400" />
          )}
          <span className="text-sm font-semibold">
            {isKeep ? 'Keep Unbanned (Main)' : 'Ban Account (Alt)'}
          </span>
        </div>
        {user && (
          <Badge variant={user.isBanned ? 'destructive' : 'outline'}>
            {user.isBanned ? 'Currently Banned' : 'Currently Active'}
          </Badge>
        )}
      </div>

      {!user ? (
        <p className="text-xs text-neutral-400">
          No account selected yet. Look up a user or enter the second account identifier above.
        </p>
      ) : (
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-neutral-400">Username</span>
            <span className="font-medium text-white">{user.username}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-neutral-400">Email</span>
            <span className="font-mono text-neutral-200 truncate max-w-[200px]">{user.email}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-neutral-400">Discord ID</span>
            <span className="font-mono text-neutral-200">{user.discordId || 'None'}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-neutral-400">Local ID</span>
            <span className="font-mono text-neutral-300">{user.id}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-neutral-400">Skyport ID</span>
            <span className="font-mono text-neutral-300">
              {user.skyportId !== null ? `#${user.skyportId}` : 'None (local only)'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-neutral-400">Recorded IPs</span>
            <span className="font-mono text-neutral-300">{user.ipHistory.length}</span>
          </div>
          {user.ipHistory.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1">
              {user.ipHistory.slice(0, 3).map((entry) => (
                <Badge
                  key={entry.id}
                  variant="secondary"
                  className="font-mono text-[10px] border border-neutral-700/80"
                >
                  {entry.ipAddress}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AltConflictDialog({
  open,
  onOpenChange,
  initialQuery,
  onResolved,
}: AltConflictDialogProps) {
  const { toast } = useToast();
  const [primaryQuery, setPrimaryQuery] = useState('');
  const [altQuery, setAltQuery] = useState('');
  const [isInspecting, setIsInspecting] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [inspectResult, setInspectResult] = useState<InspectAltConflictResponse | null>(null);
  const [keepUser, setKeepUser] = useState<AltUserSummary | null>(null);
  const [banUser, setBanUser] = useState<AltUserSummary | null>(null);
  const [clearIpHistory, setClearIpHistory] = useState(true);
  const [allowlistIp, setAllowlistIp] = useState(false);
  const [customBanReason, setCustomBanReason] = useState('');

  const runInspect = useCallback(
    async (queryValue: string, altValue?: string) => {
      const trimmed = queryValue.trim();
      if (!trimmed) return;

      try {
        setIsInspecting(true);
        const data = unwrapApiResponse(
          await apiClient.GET('/api/users/alt-conflict/inspect', {
            params: {
              query: {
                query: trimmed,
                ...(altValue?.trim() ? { altQuery: altValue.trim() } : {}),
              },
            },
          }),
          'Failed to inspect alt conflict',
        );
        if (!data) return;

        setInspectResult(data);

        const primary = data.primaryUser;
        const firstCandidate = data.candidates[0] ?? null;

        if (primary && firstCandidate) {
          // Default: keep the primary (looked-up) account unbanned and ban the conflicting alt.
          // Staff can flip Keep <-> Ban in one click.
          setKeepUser(primary);
          setBanUser(firstCandidate);
        } else if (!primary && data.candidates.length >= 2) {
          const bannedCandidate = data.candidates.find((c) => c.isBanned) ?? data.candidates[0];
          const otherCandidate = data.candidates.find((c) => c.id !== bannedCandidate.id) ?? null;
          setKeepUser(bannedCandidate);
          setBanUser(otherCandidate);
        } else {
          setKeepUser(primary ?? firstCandidate);
          setBanUser(primary ? firstCandidate : null);
        }
      } catch (err) {
        showApiErrorToast(toast, err, 'Failed to inspect alt conflict');
      } finally {
        setIsInspecting(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setCustomBanReason('');
    setClearIpHistory(true);
    setAllowlistIp(false);

    if (initialQuery && initialQuery.trim()) {
      setPrimaryQuery(initialQuery.trim());
      setAltQuery('');
      void runInspect(initialQuery.trim());
    } else {
      setPrimaryQuery('');
      setAltQuery('');
      setInspectResult(null);
      setKeepUser(null);
      setBanUser(null);
    }
  }, [open, initialQuery, runInspect]);

  const handleSwap = () => {
    const prevKeep = keepUser;
    setKeepUser(banUser);
    setBanUser(prevKeep);
  };

  const handleSelectCandidate = (candidate: AltUserSummary) => {
    if (keepUser && candidate.id === keepUser.id) {
      return;
    }
    setBanUser(candidate);
  };

  const handleResolve = async () => {
    if (!keepUser || !banUser) return;

    try {
      setIsResolving(true);
      const response = unwrapApiResponse(
        await apiClient.POST('/api/users/alt-conflict/resolve', {
          body: {
            keepIdentifier: keepUser.id,
            banIdentifier: banUser.id,
            clearIpHistory,
            allowlistIp,
            ...(customBanReason.trim().length >= 3
              ? { banReason: customBanReason.trim() }
              : {}),
            ...(inspectResult?.sharedIps?.[0]
              ? { ipAddress: inspectResult.sharedIps[0] }
              : {}),
          },
        }),
        'Failed to resolve alt conflict',
      );
      if (!response) return;

      toast({
        title: 'Alt conflict resolved',
        description: `Kept ${response.keptUser.username} active, banned ${response.bannedUser.username}, cleared ${response.clearedIpCount} IP row(s) and transferred ${response.transferredIps.length} IP(s).`,
      });
      onResolved();
      onOpenChange(false);
    } catch (err) {
      showApiErrorToast(toast, err, 'Failed to resolve alt conflict');
    } finally {
      setIsResolving(false);
    }
  };

  const allDiscoveredUsers: AltUserSummary[] = [
    ...(inspectResult?.primaryUser ? [inspectResult.primaryUser] : []),
    ...(inspectResult?.candidates ?? []),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            Resolve Alt / IP Mismatch Ban
          </DialogTitle>
          <DialogDescription>
            Keep one account unbanned, ban the alt account, and transfer or clear conflicting IP
            history so the kept account can log in without triggering another auto-ban.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <div className="space-y-1">
              <label htmlFor="alt-primary-query" className="text-xs font-medium text-neutral-300">
                Primary lookup (Discord ID, User ID, email, username, or IP)
              </label>
              <Input
                id="alt-primary-query"
                value={primaryQuery}
                onChange={(e) => setPrimaryQuery(e.target.value)}
                placeholder="1565845102159724665 or cmw9yy..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runInspect(primaryQuery, altQuery);
                  }
                }}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="alt-secondary-query" className="text-xs font-medium text-neutral-300">
                Second account override (optional)
              </label>
              <Input
                id="alt-secondary-query"
                value={altQuery}
                onChange={(e) => setAltQuery(e.target.value)}
                placeholder="Other Discord ID / User ID..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runInspect(primaryQuery, altQuery);
                  }
                }}
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                onClick={() => void runInspect(primaryQuery, altQuery)}
                disabled={isInspecting || primaryQuery.trim().length === 0}
              >
                {isInspecting ? (
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Search className="h-4 w-4 mr-2" />
                )}
                Inspect
              </Button>
            </div>
          </div>

          {inspectResult && allDiscoveredUsers.length === 0 && (
            <Alert>
              <AlertDescription>
                No matching user or IP history found for &quot;{primaryQuery}&quot;.
              </AlertDescription>
            </Alert>
          )}

          {inspectResult && inspectResult.sharedIps.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-neutral-800 bg-neutral-950/50 px-3 py-2 text-xs">
              <span className="text-neutral-400">Conflicting / shared IPs:</span>
              {inspectResult.sharedIps.map((ip) => (
                <Badge key={ip} variant="secondary" className="font-mono text-xs select-all">
                  {ip}
                </Badge>
              ))}
            </div>
          )}

          {inspectResult && inspectResult.candidates.length > 1 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-neutral-400">
                Detected candidate accounts ({inspectResult.candidates.length}) — click to assign as alt:
              </span>
              <div className="flex flex-wrap gap-2">
                {inspectResult.candidates.map((candidate) => (
                  <Button
                    key={candidate.id}
                    type="button"
                    size="sm"
                    variant={banUser?.id === candidate.id ? 'destructive' : 'outline'}
                    onClick={() => handleSelectCandidate(candidate)}
                  >
                    {candidate.username}
                    {candidate.discordId ? ` (${candidate.discordId})` : ''}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {inspectResult && (keepUser || banUser) && (
            <>
              <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] items-center">
                <AccountCard role="keep" user={keepUser} />
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSwap}
                    disabled={!keepUser || !banUser}
                    title="Swap which account is kept and which is banned"
                  >
                    <ArrowLeftRight className="h-4 w-4 md:mr-0 mr-2" />
                    <span className="md:hidden">Swap Keep / Ban</span>
                  </Button>
                </div>
                <AccountCard role="ban" user={banUser} />
              </div>

              <div className="space-y-3 rounded-lg border border-neutral-800 bg-neutral-950/40 p-4">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="alt-clear-ip"
                    checked={clearIpHistory}
                    onCheckedChange={(checked) => setClearIpHistory(checked === true)}
                  />
                  <label htmlFor="alt-clear-ip" className="text-xs text-neutral-300 leading-relaxed cursor-pointer">
                    Clear the banned alt&apos;s IP history and transfer conflicting IP ownership to the kept account
                    (recommended — prevents immediate re-ban on next login)
                  </label>
                </div>

                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="alt-allowlist-ip"
                    checked={allowlistIp}
                    onCheckedChange={(checked) => setAllowlistIp(checked === true)}
                  />
                  <label htmlFor="alt-allowlist-ip" className="text-xs text-neutral-300 leading-relaxed cursor-pointer">
                    Also add the conflicting IP to the kept account&apos;s Anti-VPN allowlist
                  </label>
                </div>

                <div className="space-y-1.5 pt-1">
                  <label htmlFor="alt-ban-reason" className="text-xs font-medium text-neutral-300">
                    Custom ban reason for alt (optional)
                  </label>
                  <Textarea
                    id="alt-ban-reason"
                    value={customBanReason}
                    onChange={(e) => setCustomBanReason(e.target.value)}
                    placeholder="Leave empty for automatic alt-account ban reason..."
                    rows={2}
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isResolving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleResolve()}
              disabled={isResolving || !keepUser || !banUser || keepUser.id === banUser.id}
            >
              {isResolving ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Applying...
                </>
              ) : (
                <>
                  <Shield className="h-4 w-4 mr-2" />
                  Unban Main &amp; Ban Alt
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
