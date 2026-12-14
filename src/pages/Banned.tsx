import { AlertTriangle, Home, LogOut, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState, type ButtonHTMLAttributes, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { useSettings } from '../hooks/useSettings';
import { clearPrivateSession } from '@/lib/sessionCache';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';

const ActionButton = Button as unknown as ComponentType<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
    size?: 'default' | 'sm' | 'lg' | 'icon';
  }
>;

interface BanState {
  reason?: string | null;
  bannedAt?: string | null;
  staff?: {
    username?: string | null;
  } | null;
}

interface BanMetadataItem {
  key: string;
  value: string;
}

interface ParsedBanReason {
  mainReason: string;
  metadata: BanMetadataItem[];
  supportSentence: string;
}

function formatBanDate(value: string | null | undefined): string {
  if (!value) {
    return 'Unknown date';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Unknown date';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function parseBanReason(reason: string | null | undefined): ParsedBanReason {
  if (!reason) {
    return { mainReason: 'No reason provided.', metadata: [], supportSentence: '' };
  }

  const metadata: BanMetadataItem[] = [];
  let workingReason = reason.trim();
  let supportSentence = '';

  const supportMatch = workingReason.match(/If you believe this is.*$/i);
  if (supportMatch) {
    supportSentence = supportMatch[0].trim();
    workingReason = workingReason.replace(supportMatch[0], '').trim();
  }

  const metadataStart = workingReason.search(/(Banned user ID:|Banned Discord ID:|Conflicting user ID:|Conflicting Discord ID:|IP:|Alt account:)/i);

  let mainReason = workingReason;
  if (metadataStart !== -1) {
    mainReason = workingReason.slice(0, metadataStart).trim().replace(/[|\s]+$/, '');
    const metadataSection = workingReason.slice(metadataStart).trim();

    for (const part of metadataSection.split(' | ')) {
      const trimmed = part.trim();
      const colonIndex = trimmed.indexOf(':');

      if (colonIndex !== -1) {
        metadata.push({
          key: trimmed.substring(0, colonIndex).trim(),
          value: trimmed.substring(colonIndex + 1).trim(),
        });
      } else if (trimmed) {
        metadata.push({ key: '', value: trimmed });
      }
    }
  }

  return { mainReason: mainReason || reason, metadata, supportSentence };
}

export default function BannedPage() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [banState, setBanState] = useState<BanState | null>(null);

  useEffect(() => {
    const loadState = async () => {
      try {
        const { data, response } = await apiClient.GET('/api/v5/state');

        if (response.status === 401) {
          navigate('/auth', { replace: true });
          return;
        }

        if (!response.ok || !data) {
          throw new Error('Failed to load ban state');
        }

        if (!data.banned) {
          navigate('/dashboard', { replace: true });
          return;
        }

        setBanState((data.ban as BanState | undefined) ?? null);
      } catch (error) {
        console.error('Failed to load banned state:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadState();
  }, [navigate]);

  const banDate = useMemo(() => formatBanDate(banState?.bannedAt), [banState?.bannedAt]);

  const parsedReason = useMemo(() => parseBanReason(banState?.reason), [banState?.reason]);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      clearPrivateSession();
      unwrapApiResponse(await apiClient.POST('/api/user/logout'));
    } catch (error) {
      console.error('Failed to logout from banned page:', error);
    } finally {
      window.location.href = '/auth';
    }
  };

  return (
    <div className="min-h-screen bg-th-deep text-white flex items-center justify-center p-4">
      <div className="w-full max-w-lg border border-th-line bg-[#171a21] rounded-lg overflow-hidden">
        {/* Header */}
        <div className="border-b border-th-line px-6 py-5">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm text-th-muted">{settings?.name || 'Heliactyl'}</span>
            <span className="text-xs text-th-muted px-2 py-1 bg-th-raised rounded border border-th-line">
              Account suspended
            </span>
          </div>

          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 mt-0.5">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-white">Account access restricted</h1>
              <p className="text-sm text-th-muted leading-relaxed">
                Your account has been suspended. You can still access authentication to log out, but the dashboard and protected services are unavailable.
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="px-6 py-5 space-y-5">
          {isLoading ? (
            <div className="flex items-center gap-3 text-th-muted py-4">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span className="text-sm">Loading suspension details...</span>
            </div>
          ) : (
            <>
              {/* Reason */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-th-muted uppercase tracking-wider">
                  Reason
                </span>
                <div className="border border-th-line/50 bg-th-deep-4 rounded-lg p-4 space-y-3">
                  {/* Main reason sentence */}
                  {parsedReason.mainReason && (
                    <p className="text-sm text-white leading-relaxed">
                      {parsedReason.mainReason}
                    </p>
                  )}

                  {/* Metadata as clean stacked list */}
                  {parsedReason.metadata.length > 0 && (
                    <div className="pt-2 border-t border-th-line/50 space-y-1.5">
                      {parsedReason.metadata.map((item, index) => (
                        <div key={`${item.key}-${index}`} className="flex flex-wrap gap-x-2 text-xs">
                          <span className="text-th-muted">{item.key}:</span>
                          <span className="text-white font-mono">{item.value}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Support ticket sentence */}
                  {parsedReason.supportSentence && (
                    <div className="pt-2 border-t border-th-line/50">
                      <p className="text-sm text-th-muted leading-relaxed">
                        {parsedReason.supportSentence}
                      </p>
                    </div>
                  )}

                  {/* Fallback for plain strings */}
                  {!parsedReason.mainReason && !parsedReason.metadata.length && (
                    <p className="text-sm text-white whitespace-pre-wrap leading-relaxed">
                      {banState?.reason || 'No reason provided.'}
                    </p>
                  )}
                </div>
              </div>

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="text-xs font-medium text-th-muted uppercase tracking-wider">
                    Staff member
                  </span>
                  <div className="border border-th-line/50 bg-th-deep-4 rounded-lg p-3">
                    <p className="text-sm text-white">
                      {banState?.staff?.username || 'Unknown staff member'}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <span className="text-xs font-medium text-th-muted uppercase tracking-wider">
                    Suspension date
                  </span>
                  <div className="border border-th-line/50 bg-th-deep-4 rounded-lg p-3">
                    <p className="text-sm text-white">{banDate}</p>
                  </div>
                </div>
              </div>

              {/* Help message */}
              <div className="border border-amber-500/20 bg-amber-500/5 rounded-lg p-4">
                <p className="text-sm text-th-muted">
                  If you believe this is an error, open a support ticket or create a Discord ticket for an unban review. Include your account username and explain why this suspension should be lifted.
                </p>
              </div>
            </>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <ActionButton
              variant="outline"
              className="flex-1 border-th-line hover:bg-th-raised hover:border-th-line text-white h-11"
              onClick={() => {
                window.location.href = '/website';
              }}
            >
              <Home className="mr-2 h-4 w-4" />
              Back to website
            </ActionButton>
            <ActionButton
              className="flex-1 bg-th-line-strong hover:bg-th-line-strong/80 text-white border border-white/5 h-11"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              <LogOut className="mr-2 h-4 w-4" />
              {isLoggingOut ? 'Logging out...' : 'Logout'}
            </ActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}
