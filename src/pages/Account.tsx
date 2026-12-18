import { AlertCircle, AlertTriangle, ArrowRight, Check, Coins, Copy, Gift, HelpCircle, Key, Loader2, Monitor, RefreshCw, Shield, ShieldCheck, Smartphone, Tag, Trash2, User, Users, Globe, MapPin, Clock, LogOut } from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AppearanceSettings } from '@/components/AppearanceSettings';
import TwoFactorAuth from './TwoFactorAuth';
import { useToast } from '@/hooks/use-toast';
import { formatRelativeDate } from '@/lib/format';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import { useAds } from '@/hooks/useAds';
import { AdFreeBadge } from '@/components/ads/AdBlockNotice';

type AccountTab = 'account' | 'security' | 'sessions' | 'referrals';

interface StatusMessage {
  type: 'error' | 'success';
  text: string;
}

interface UserData {
  id: string;
  username: string;
  email?: string | null;
  skyportEmail?: string | null;
  pterodactylEmail?: string | null;
}

interface SessionLocation {
  city?: string | null;
  region?: string | null;
  country?: string | null;
}

interface UserSession {
  id: string;
  isCurrent?: boolean;
  userAgent?: string | null;
  ip?: string | null;
  location?: SessionLocation | null;
  lastActivity?: string | null;
  createdAt?: string | null;
}

interface ReferralStatusData {
  enabled: boolean;
  code: string | null;
  createdAt: string | null;
  referralCount: number;
  hasClaimedCode: boolean;
  claimedCode: string | null;
  rewards: {
    referrerCoins: number;
    claimerCoins: number;
  };
  milestone: {
    enabled: boolean;
    requiredReferrals: number;
    trialDays: number;
    discountPercent: number;
    promoCodeValidDays: number;
    progress: number;
    unlocked: boolean;
    grant: {
      grantedAt: string;
      trialDays: number;
      trialExpiresAt: string;
      trialActive: boolean;
      promoCode: string | null;
      discountPercent: number;
      promoExpiresAt: string | null;
      promoUsed: boolean;
      promoActive: boolean;
    } | null;
  };
  recentReferrals: Array<{
    username: string;
    claimedAt: string;
  }>;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const AccountPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { adsConfig } = useAds();
  const [activeTab, setActiveTab] = useState<AccountTab>("account");
  const [claimCode, setClaimCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [message, setMessage] = useState<StatusMessage | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [coinsBalance, setCoinsBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [_sftpPassword, setSftpPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<StatusMessage | null>(null);

  // Account deletion state
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  // Referrals state
  const [referralStatus, setReferralStatus] = useState<ReferralStatusData | null>(null);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [copiedReferralCode, setCopiedReferralCode] = useState(false);
  const [copiedPromoCode, setCopiedPromoCode] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Use consolidated init endpoint for user + coins
        const initData = unwrapApiResponse(await apiClient.GET('/api/v5/init'), 'Failed to load account data');
        if (initData?.user) {
          setUserData(initData.user as UserData);
        }
        setCoinsBalance(typeof initData?.coins === 'number' ? initData.coins : 0);

        // Fetch SFTP password (not in init)
        const passwordData = unwrapApiResponse(await apiClient.GET('/api/password'), 'Failed to fetch SFTP password');
        setSftpPassword(typeof passwordData?.password === 'string' ? passwordData.password : '');
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();

    const coinsInterval = setInterval(async () => {
      try {
        const coinsData = unwrapApiResponse(await apiClient.GET('/api/coins'), 'Failed to fetch coins balance');
        setCoinsBalance(typeof coinsData?.coins === 'number' ? coinsData.coins : 0);
      } catch (error) {
        console.error('Failed to fetch coins balance:', error);
      }
    }, 30000);

    return () => clearInterval(coinsInterval);
  }, []);

  const fetchSessions = useCallback(async () => {
    try {
      setSessionsLoading(true);
      setSessionsError(null);
      const data = unwrapApiResponse(
        await apiClient.GET('/api/user/sessions'),
        'Failed to load active sessions'
      );
      setSessions((data?.sessions as UserSession[] | undefined) || []);
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
      setSessionsError(getErrorMessage(err, 'Failed to load active sessions'));
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const fetchReferralStatus = useCallback(async () => {
    try {
      setReferralsLoading(true);
      const data = unwrapApiResponse(
        await apiClient.GET('/api/referrals/status'),
        'Failed to load referral status',
      ) as ReferralStatusData;
      setReferralStatus(data);
    } catch (err) {
      console.error('Failed to fetch referral status:', err);
    } finally {
      setReferralsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'sessions') {
      fetchSessions();
    } else if (activeTab === 'referrals') {
      fetchReferralStatus();
    }
  }, [activeTab, fetchSessions, fetchReferralStatus]);

  const revokeOtherSessions = async () => {
    try {
      setRevokingOthers(true);
      const { error, response } = await apiClient.POST('/api/user/sessions/revoke-others');
      const errObj: unknown = error;
      if (response.ok) {
        setSessions((prev) => prev.filter((s) => s.isCurrent));
        toast({
          title: 'Sessions Revoked',
          description: 'All other active sessions have been disconnected.'
        });
      } else {
        const errorMsg = (typeof errObj === 'object' && errObj !== null && 'error' in errObj && typeof errObj.error === 'string' && errObj.error)
          || 'Failed to revoke other sessions';
        toast({
          title: 'Revocation Failed',
          description: errorMsg,
          variant: 'destructive'
        });
      }
    } catch (err) {
      console.error('Error revoking other sessions:', err);
      toast({
        title: 'Network Error',
        description: 'Failed to revoke other sessions. Please try again.',
        variant: 'destructive'
      });
    } finally {
      setRevokingOthers(false);
    }
  };

  const disconnectSession = async (sessionId: string) => {
    try {
      setDisconnecting(sessionId);
      const { error, response } = await apiClient.DELETE('/api/user/sessions/{sid}', {
        params: { path: { sid: sessionId } }
      });
      const errObj: unknown = error;
      if (response.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        toast({
          title: 'Session Disconnected',
          description: 'The session has been disconnected.'
        });
      } else {
        const errorMsg = (typeof errObj === 'object' && errObj !== null && 'error' in errObj && typeof errObj.error === 'string' && errObj.error)
          || 'Failed to disconnect session';
        toast({
          title: 'Disconnect Failed',
          description: errorMsg,
          variant: 'destructive'
        });
      }
    } catch (err) {
      console.error('Error disconnecting session:', err);
      toast({
        title: 'Network Error',
        description: 'Failed to disconnect session. Please try again.',
        variant: 'destructive'
      });
    } finally {
      setDisconnecting(null);
    }
  };

  const truncateUA = (ua: string | null | undefined): string => {
    if (!ua) return 'Web Browser';
    const lower = ua.toLowerCase();
    let browser = 'Browser';
    if (lower.includes('crios/')) browser = 'Chrome';
    else if (lower.includes('fxios/')) browser = 'Firefox';
    else if (lower.includes('firefox/')) browser = 'Firefox';
    else if (lower.includes('edg/')) browser = 'Edge';
    else if (lower.includes('opr/') || lower.includes('opera/')) browser = 'Opera';
    else if (lower.includes('chrome/')) browser = 'Chrome';
    else if (lower.includes('safari/')) browser = 'Safari';

    let os = '';
    if (lower.includes('iphone') || lower.includes('ipad') || lower.includes('ios')) os = 'iOS';
    else if (lower.includes('android')) os = 'Android';
    else if (lower.includes('windows nt 10.0')) os = 'Windows 10/11';
    else if (lower.includes('windows')) os = 'Windows';
    else if (lower.includes('mac os x') || lower.includes('macos')) os = 'macOS';
    else if (lower.includes('linux')) os = 'Linux';

    if (os) return browser + ' on ' + os;
    if (lower.includes('mobile') || lower.includes('android') || lower.includes('iphone')) {
      return browser + ' Mobile';
    }
    return browser;
  };

  const formatLocation = (loc: SessionLocation | null | undefined): string | null => {
    if (!loc) return null;
    const parts: string[] = [];
    if (loc.city) parts.push(loc.city);
    if (loc.region) parts.push(loc.region);
    if (loc.country) parts.push(loc.country);
    return parts.join(', ') || null;
  };

  const handleClaimCode = async () => {
    if (!claimCode) {
      setMessage({ type: 'error', text: 'Please enter a referral code' });
      return;
    }

    setIsSubmitting(true);
    try {
      const data = unwrapApiResponse(
        await apiClient.POST('/claim', { body: { code: claimCode } }),
        'Failed to claim code. Please try again.'
      );

      if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' && data.error) {
        setMessage({ type: 'error', text: data.error });
      } else {
        const awarded =
          data && typeof data === 'object' && 'coinsAwarded' in data && typeof data.coinsAwarded === 'number'
            ? data.coinsAwarded
            : (referralStatus?.rewards.claimerCoins ?? 250);
        setMessage({ type: 'success', text: `Successfully claimed referral code! You received ${awarded} coins.` });
        setClaimCode('');
        void fetchReferralStatus();
      }
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Failed to claim code. Please try again.') });
    }
    setIsSubmitting(false);
  };

  const handleGenerateCode = async () => {
    if (!newCode) {
      setMessage({ type: 'error', text: 'Please enter a code' });
      return;
    }

    setIsSubmitting(true);
    try {
      const data = unwrapApiResponse(
        await apiClient.POST('/generate', { body: { code: newCode } }),
        'Failed to generate code. Please try again.'
      );

      if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' && data.error) {
        setMessage({ type: 'error', text: data.error });
      } else {
        setMessage({ type: 'success', text: 'Successfully created referral code!' });
        setNewCode('');
        void fetchReferralStatus();
      }
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error, 'Failed to generate code. Please try again.') });
    }
    setIsSubmitting(false);
  };

  const handlePasswordChange = async () => {
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Passwords do not match' });
      return;
    }

    try {
      const data = unwrapApiResponse(
        await apiClient.POST('/api/password/change', {
          body: {
            password: newPassword,
            confirmPassword: confirmPassword
          }
        }),
        'Failed to update password'
      );

      if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' && data.error) {
        setPasswordMessage({ type: 'error', text: data.error });
      } else {
        setPasswordMessage({ type: 'success', text: 'Password updated successfully' });
        setNewPassword('');
        setConfirmPassword('');
        const passwordData = unwrapApiResponse(await apiClient.GET('/api/password'), 'Failed to fetch SFTP password');
        setSftpPassword(typeof passwordData?.password === 'string' ? passwordData.password : '');
      }
    } catch (error) {
      setPasswordMessage({ type: 'error', text: getErrorMessage(error, 'Failed to update password') });
    }
  };

  const handleDeleteAccount = async () => {
    if (!userData || deleteConfirmation !== userData.username) {
      setDeleteError('Username does not match');
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const { data, error, response } = await apiClient.DELETE('/api/user/account');
      const errObj: unknown = error;
      const dataError = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : null;

      if (!response.ok || errObj || dataError) {
        const errMsg = (typeof errObj === 'object' && errObj !== null && 'error' in errObj && typeof errObj.error === 'string' && errObj.error)
          || dataError
          || 'Failed to delete account. Please try again.';
        setDeleteError(errMsg);
      } else {
        handleDeleteDialogClose(false);
        navigate('/auth');
      }
    } catch {
      setDeleteError('Failed to delete account. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteDialogClose = (open: boolean) => {
    if (!open && isDeleting) {
      return;
    }

    setShowDeleteDialog(open);
    if (!open) {
      setDeleteConfirmation('');
      setDeleteError(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setMessage({ type: 'success', text: 'Copied to clipboard!' });
  };

  if (isLoading || !userData) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <RefreshCw className="w-8 h-8 animate-spin text-th-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      {/* User Profile Card - Always visible */}
      <div className="border border-th-line rounded-lg bg-transparent">
        <div className="p-4">
          <div className="flex flex-col md:flex-row items-center gap-4">
            <div className="flex-shrink-0 h-20 w-20 rounded-full bg-th-raised border border-white/5 flex items-center justify-center overflow-hidden">
              <img
                src="https://i.imgur.com/YuP6YrU.png"
                alt={userData.username}
                className="h-full w-full object-cover flex-shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  const fallback = e.currentTarget.nextElementSibling;
                  if (fallback instanceof HTMLElement) {
                    fallback.style.display = 'flex';
                  }
                }}
              />
              <div className="h-full w-full items-center justify-center hidden">
                <User className="h-10 w-10 text-th-muted" />
              </div>
            </div>
            <div className="flex-1">
              <div className="flex items-center md:flex-row flex-col gap-3">
                <h3 className="text-2xl truncate font-semibold">{userData.username}</h3>
                <div className="py-1 px-2 rounded text-xs bg-th-raised border border-th-line font-mono truncate">
                  {userData.id}
                </div>
                {adsConfig?.enabled && adsConfig.adFree && (
                  <AdFreeBadge reason={adsConfig.adFreeReason} />
                )}
              </div>
              <p className="mt-1 text-th-muted truncate">
                {userData.email}
              </p>
            </div>
            <div className="flex items-center hidden gap-2 bg-th-raised border border-th-line rounded-lg p-3">
              <Coins className="h-5 w-5 text-yellow-500" />
              <div>
                <p className="text-sm text-th-muted">Balance</p>
                <p className="text-lg font-medium">{coinsBalance.toFixed(2)} coins</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Container */}
      <div className="space-y-6">
        <div className="border-b border-th-line overflow-x-auto">
          <div className="flex space-x-2 w-max pb-px">
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'account'
                  ? 'border-white text-white'
                  : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                }`}
            >
              Account Settings
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'security'
                  ? 'border-white text-white'
                  : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Security
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sessions')}
              className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'sessions'
                  ? 'border-white text-white'
                  : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                }`}
            >
              <Globe className="w-4 h-4" />
              Sessions
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('referrals')}
              className={`flex items-center gap-2 px-4 py-2 border-b-2 font-medium transition whitespace-nowrap ${activeTab === 'referrals'
                  ? 'border-white text-white'
                  : 'border-transparent text-th-muted hover:text-white hover:border-white/20'
                }`}
            >
              Referrals
            </button>
          </div>
        </div>

        {/* Account Settings Content */}
        {activeTab === 'account' && (
          <div className="space-y-6">
            <AppearanceSettings />

            {/* SFTP Credentials */}
            <div className="border border-th-line rounded-lg bg-transparent">
              <div className="p-4 pb-3 border-b border-th-line">
                <div className="flex items-center gap-2">
                  <Key className="w-5 h-5" />
                  <h3 className="font-normal text-lg">SFTP Credentials</h3>
                </div>
                <p className="text-sm text-th-muted mt-1">
                  Your login details for SFTP access
                </p>
              </div>
              <div className="p-4 space-y-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-sm text-th-muted mb-1">Skyport Account Email</p>
                    <div className="flex items-center gap-2">
                      <input
                        value={userData.skyportEmail || userData.pterodactylEmail || 'Unavailable until panel sync completes.'}
                        readOnly
                        className="flex-1 px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none"
                      />
                       <button
                         type="button"
                          onClick={() => {
                            const panelEmail = userData.skyportEmail || userData.pterodactylEmail;
                            if (panelEmail) copyToClipboard(panelEmail);
                          }}
                        disabled={!(userData.skyportEmail || userData.pterodactylEmail)}
                        className={`p-2 rounded-md border border-white/5 transition active:scale-95 ${(userData.skyportEmail || userData.pterodactylEmail) ? 'text-th-muted hover:text-white hover:bg-white/5' : 'text-white/20 cursor-not-allowed'}`}
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-th-muted mb-1">SFTP Username Format</p>
                    <div className="flex items-center gap-2">
                      <input
                        value="<your_email>.<server_id> (shown on each server's Overview page)"
                        readOnly
                        className="flex-1 px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-th-muted mb-1">SFTP Password</p>
                    <div className="flex items-center gap-2">
                      <input
                        type={"text"}
                        value={"Set a custom password from the Security tab!"}
                        readOnly
                        className="flex-1 px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Security Tab Content */}
        {activeTab === 'security' && (
          <div className="space-y-6">
            {/* Password Change */}
            <div className="border border-th-line rounded-lg bg-transparent">
              <div className="p-4 pb-3 border-b border-th-line">
                <h3 className="font-normal text-lg">Change Password</h3>
                <p className="text-sm text-th-muted mt-1">
                  Set a custom Skyport &amp; SFTP password (minimum 12 characters with uppercase, lowercase, number, and symbol)
                </p>
              </div>
              <div className="p-4 space-y-4">
                <input
                  type="password"
                  placeholder="New password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none focus:border-white/5 focus:ring-1 focus:ring-white/20 transition-colors"
                />
                <input
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none focus:border-white/5 focus:ring-1 focus:ring-white/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={handlePasswordChange}
                  className="px-4 py-2 bg-white text-black hover:bg-white/90 rounded-md font-medium text-sm transition active:scale-95"
                >
                  Update Password
                </button>
                {passwordMessage && (
                  <div className={`rounded-md p-3 flex items-start ${passwordMessage.type === 'error' ? 'border border-red-500/20 bg-red-500/10 text-red-500' : 'border border-green-500/20 bg-green-500/10 text-green-500'}`}>
                    <AlertCircle className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" />
                    <span className="text-sm">{passwordMessage.text}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Two-Factor Authentication */}
            <TwoFactorAuth />

            {/* Danger Zone - Account Deletion */}
            <div className="border border-red-500/20 rounded-lg bg-transparent">
              <div className="p-4 pb-3 border-b border-red-500/20">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                  <h3 className="font-normal text-lg text-red-400">Danger Zone</h3>
                </div>
                <p className="text-sm text-th-muted mt-1">
                  Permanently delete your account and all associated data
                </p>
              </div>
              <div className="p-4">
                <p className="text-sm text-th-muted mb-4">
                  Once you delete your account, there is no going back. All your servers, data, and coins will be permanently deleted.
                </p>
                <button
                  type="button"
                  onClick={() => setShowDeleteDialog(true)}
                  className="px-4 py-2 bg-red-600 text-white hover:bg-red-700 rounded-md font-medium text-sm transition active:scale-95 flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sessions Content */}
        {activeTab === 'sessions' && (
          <div className="space-y-6">
            <div className="border border-th-line rounded-lg bg-transparent">
              <div className="p-4 pb-3 border-b border-th-line flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    <h3 className="font-normal text-lg">
                      {sessionsLoading || sessionsError ? 'Active Sessions' : `${sessions.length} active session${sessions.length !== 1 ? 's' : ''}`}
                    </h3>
                  </div>
                  <p className="text-sm text-th-muted mt-1">
                    Manage your active login sessions across devices
                  </p>
                </div>
                {sessions.some((s) => !s.isCurrent) && (
                  <ConfirmDialog
                    title="Revoke All Other Sessions"
                    description="This will sign out all active sessions on other devices. You will stay signed in on this device."
                    confirmText="Revoke Other Sessions"
                    variant="destructive"
                    onConfirm={revokeOtherSessions}
                    trigger={
                      <button
                        disabled={revokingOthers}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-md transition active:scale-95 disabled:opacity-50"
                      >
                        {revokingOthers ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <LogOut className="w-3.5 h-3.5" />
                        )}
                        Revoke other sessions
                      </button>
                    }
                  />
                )}
              </div>
              <div className="p-4">
                {sessionsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="w-6 h-6 animate-spin text-th-muted" />
                  </div>
                ) : sessionsError ? (
                  <div className="py-6 flex flex-col items-center justify-center text-center gap-3">
                    <AlertCircle className="w-8 h-8 text-red-400" />
                    <p className="text-red-400 text-sm">{sessionsError}</p>
                    <button
                      onClick={fetchSessions}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-th-line hover:bg-th-raised transition"
                    >
                      Retry
                    </button>
                  </div>
                ) : sessions.length > 0 ? (
                  <div className="space-y-3">
                    {sessions.map((session) => (
                      <div
                        key={session.id}
                        className={`flex items-start justify-between p-3 rounded-md border ${
                          session.isCurrent
                            ? 'bg-[#1a2332] border-[#2a4a6a]'
                            : 'bg-th-raised border-th-line'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="mt-0.5">
                            {session.userAgent && (
                              (session.userAgent.toLowerCase().includes('mobile') ||
                               session.userAgent.toLowerCase().includes('android') ||
                               session.userAgent.toLowerCase().includes('iphone'))
                            ) ? <Smartphone className="w-4 h-4 text-th-muted" /> : <Monitor className="w-4 h-4 text-th-muted" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium">{truncateUA(session.userAgent)}</p>
                              {session.isCurrent && (
                                <span className="text-[0.6rem] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-medium border border-blue-500/30">
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-th-muted">
                              {session.ip && (
                                <span className="flex items-center gap-1">
                                  <Globe className="w-3 h-3" />
                                  {session.ip}
                                </span>
                              )}
                              {formatLocation(session.location) && (
                                <span className="flex items-center gap-1" title="Location">
                                  <MapPin className="w-3 h-3" />
                                  {formatLocation(session.location)}
                                </span>
                              )}
                              <span className="flex items-center gap-1" title="Last Active">
                                <Clock className="w-3 h-3 text-th-muted" />
                                Last active: {formatRelativeDate(session.lastActivity || session.createdAt, { fallback: 'Unknown', locale: 'en-US', format: { month: 'short', day: 'numeric' } })}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          {!session.isCurrent && (
                            <ConfirmDialog
                              title="Disconnect Session"
                              description="This will sign out the user from this session. Are you sure?"
                              confirmText="Disconnect"
                              variant="destructive"
                              onConfirm={() => disconnectSession(session.id)}
                              trigger={
                                <button
                                  disabled={disconnecting === session.id}
                                  className="p-1.5 text-red-500 rounded-md hover:bg-red-500/10 transition active:scale-95 disabled:opacity-50 disabled:hover:bg-transparent disabled:active:scale-100"
                                  title="Disconnect session"
                                >
                                  {disconnecting === session.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-4 h-4" />
                                  )}
                                </button>
                              }
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-6 flex flex-col items-center justify-center text-center">
                    <ShieldCheck className="w-8 h-8 text-th-muted mb-2" />
                    <p className="text-th-muted">No active sessions found</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Referrals Content */}
        {activeTab === 'referrals' && (
          <div className="space-y-6">
            {referralsLoading && !referralStatus ? (
              <div className="border border-th-line rounded-lg p-8 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 animate-spin text-th-muted" />
              </div>
            ) : referralStatus && !referralStatus.enabled ? (
              <div className="border border-th-line rounded-lg p-6 text-center text-sm text-th-muted">
                The referral program is currently disabled.
              </div>
            ) : (
              <>
                {/* Referral Info */}
                <div className="border border-th-line rounded-lg bg-transparent">
                  <div className="p-4 pb-3 border-b border-th-line">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="h-5 w-5" />
                      <h3 className="font-normal text-lg">How Referrals Work</h3>
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="bg-th-raised border border-th-line rounded-lg p-4">
                      <h3 className="font-medium mb-3">Rewards</h3>
                      <ul className="space-y-2 text-sm text-th-muted">
                        <li className="flex items-center gap-2">
                          <Coins className="h-4 w-4 text-yellow-500 shrink-0" />
                          <p>
                            When someone uses your code, you get{' '}
                            <span className="text-yellow-500 font-medium">
                              {referralStatus?.rewards.referrerCoins ?? 80} coins
                            </span>
                          </p>
                        </li>
                        <li className="flex items-center gap-2">
                          <Gift className="h-4 w-4 text-yellow-500 shrink-0" />
                          <p>
                            They receive{' '}
                            <span className="text-yellow-500 font-medium">
                              {referralStatus?.rewards.claimerCoins ?? 250} coins
                            </span>{' '}
                            for using a referral code
                          </p>
                        </li>
                        <li className="flex items-center gap-2">
                          <User className="h-4 w-4 text-yellow-500 shrink-0" />
                          <p>Each user can claim one referral code, and you can share your code with multiple friends</p>
                        </li>
                        {referralStatus?.milestone.enabled && (
                          <li className="flex items-center gap-2">
                            <Shield className="h-4 w-4 text-amber-400 shrink-0" />
                            <p>
                              Refer{' '}
                              <span className="text-amber-400 font-medium">
                                {referralStatus.milestone.requiredReferrals} friends
                              </span>{' '}
                              to unlock a{' '}
                              <span className="text-amber-400 font-medium">
                                {referralStatus.milestone.trialDays}-day free God Pack trial
                              </span>{' '}
                              plus a{' '}
                              <span className="text-emerald-400 font-medium">
                                {referralStatus.milestone.discountPercent}% off
                              </span>{' '}
                              promo code for renewing your first month!
                            </p>
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* God Pack Referral Milestone */}
                {referralStatus?.milestone.enabled && (
                  <div className="border border-amber-500/30 bg-amber-500/5 rounded-lg">
                    <div className="p-4 pb-3 border-b border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Shield className="h-5 w-5 text-amber-400" />
                        <h3 className="font-normal text-lg">God Pack Referral Milestone</h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md border w-fit ${
                          referralStatus.milestone.unlocked
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-200 border-amber-500/30'
                        }`}
                      >
                        {referralStatus.milestone.unlocked
                          ? 'Unlocked'
                          : `${referralStatus.milestone.progress} / ${referralStatus.milestone.requiredReferrals} referrals`}
                      </span>
                    </div>
                    <div className="p-4 space-y-4">
                      <div>
                        <div className="flex justify-between text-xs text-th-muted mb-1.5">
                          <span>Progress toward free {referralStatus.milestone.trialDays}-day God Pack trial</span>
                          <span>
                            {referralStatus.milestone.progress} / {referralStatus.milestone.requiredReferrals}
                          </span>
                        </div>
                        <div className="h-2 bg-th-raised rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              referralStatus.milestone.unlocked ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (referralStatus.milestone.progress /
                                    Math.max(1, referralStatus.milestone.requiredReferrals)) *
                                    100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>

                      {referralStatus.milestone.grant ? (
                        <div className="rounded-lg border border-th-line bg-th-raised p-4 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-white">
                                {referralStatus.milestone.grant.trialDays}-day God Pack Free Trial
                              </p>
                              <p className="text-xs text-th-muted mt-0.5">
                                {referralStatus.milestone.grant.trialActive
                                  ? `Active until ${new Date(referralStatus.milestone.grant.trialExpiresAt).toLocaleString()}`
                                  : `Ended on ${new Date(referralStatus.milestone.grant.trialExpiresAt).toLocaleDateString()}`}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-medium px-2 py-0.5 rounded w-fit ${
                                referralStatus.milestone.grant.trialActive
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-white/10 text-th-muted'
                              }`}
                            >
                              {referralStatus.milestone.grant.trialActive ? 'Trial Active' : 'Trial Ended'}
                            </span>
                          </div>

                          {referralStatus.milestone.grant.promoCode && (
                            <div className="pt-3 border-t border-th-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <Tag className="w-4 h-4 text-emerald-400" />
                                  <span className="text-sm font-medium text-white">
                                    -{referralStatus.milestone.grant.discountPercent}% First-Month Renewal Promo Code
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const code = referralStatus.milestone.grant?.promoCode;
                                      if (!code) return;
                                      try {
                                        await navigator.clipboard.writeText(code);
                                        setCopiedPromoCode(true);
                                        setTimeout(() => setCopiedPromoCode(false), 1800);
                                      } catch {
                                        // Ignore clipboard failures
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 font-mono text-xs px-2.5 py-1 rounded border border-dashed border-white/30 hover:border-white/60 text-white transition"
                                  >
                                    {referralStatus.milestone.grant.promoCode}
                                    {copiedPromoCode ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5 text-th-muted" />
                                    )}
                                  </button>
                                  {referralStatus.milestone.grant.promoUsed ? (
                                    <span className="text-xs text-th-muted">Already redeemed</span>
                                  ) : referralStatus.milestone.grant.promoExpiresAt ? (
                                    <span className="text-xs text-th-muted">
                                      Valid until {new Date(referralStatus.milestone.grant.promoExpiresAt).toLocaleDateString()}
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              {referralStatus.milestone.grant.promoActive && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(
                                      `/coins/store?highlight=god_pack&promo=${encodeURIComponent(
                                        referralStatus.milestone.grant?.promoCode ?? '',
                                      )}`,
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white text-black hover:bg-white/90 text-xs font-medium transition active:scale-95 whitespace-nowrap"
                                >
                                  Renew God Pack (-{referralStatus.milestone.grant.discountPercent}%)
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-th-muted">
                          Invite{' '}
                          <strong className="text-white font-medium">
                            {Math.max(0, referralStatus.milestone.requiredReferrals - referralStatus.milestone.progress)}{' '}
                            more {referralStatus.milestone.requiredReferrals - referralStatus.milestone.progress === 1 ? 'person' : 'people'}
                          </strong>{' '}
                          with your referral code to automatically activate your {referralStatus.milestone.trialDays}-day God Pack trial and receive your personal -{referralStatus.milestone.discountPercent}% renewal code.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Your Referral Code / Generate Code */}
                <div className="border border-th-line rounded-lg bg-transparent">
                  <div className="p-4 pb-3 border-b border-th-line flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-normal text-lg">
                        {referralStatus?.code ? 'Your Referral Code' : 'Generate Referral Code'}
                      </h3>
                      <p className="text-sm text-th-muted mt-1">
                        {referralStatus?.code
                          ? 'Share this code with friends to earn coins and unlock rewards'
                          : 'Create a unique code for others to use'}
                      </p>
                    </div>
                    {referralStatus?.code && (
                      <div className="flex items-center gap-1.5 text-xs text-th-muted bg-th-raised border border-th-line px-2.5 py-1 rounded-md">
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {referralStatus.referralCount}{' '}
                          {referralStatus.referralCount === 1 ? 'referral' : 'referrals'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-4 space-y-4">
                    {referralStatus?.code ? (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-th-raised border border-th-line rounded-lg p-3">
                          <span className="font-mono text-base font-medium text-white tracking-wide">
                            {referralStatus.code}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!referralStatus.code) return;
                              try {
                                await navigator.clipboard.writeText(referralStatus.code);
                                setCopiedReferralCode(true);
                                setTimeout(() => setCopiedReferralCode(false), 1800);
                              } catch {
                                // Ignore clipboard failures
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-white text-black hover:bg-white/90 text-xs font-medium transition active:scale-95"
                          >
                            {copiedReferralCode ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy Code
                              </>
                            )}
                          </button>
                        </div>

                        {referralStatus.recentReferrals.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-th-muted uppercase tracking-wider">
                              Recent Referrals
                            </p>
                            <div className="divide-y divide-th-line border border-th-line rounded-md">
                              {referralStatus.recentReferrals.map((ref, idx) => (
                                <div
                                  key={`${ref.username}-${ref.claimedAt}-${idx}`}
                                  className="px-3 py-2 flex items-center justify-between text-xs"
                                >
                                  <span className="text-white font-medium">{ref.username}</span>
                                  <span className="text-th-muted">
                                    {formatRelativeDate(ref.claimedAt)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col md:flex-row gap-3">
                        <input
                          placeholder="Enter desired code (max 15 chars)"
                          value={newCode}
                          onChange={(e) => setNewCode(e.target.value)}
                          maxLength={15}
                          className="flex-1 px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none focus:border-white/5 focus:ring-1 focus:ring-white/20 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={handleGenerateCode}
                          disabled={isSubmitting}
                          className={`px-4 py-2 rounded-md font-medium text-sm transition active:scale-95 ${
                            isSubmitting
                              ? 'bg-white/20 text-white/60 cursor-not-allowed'
                              : 'bg-white text-black hover:bg-white/90'
                          }`}
                        >
                          {isSubmitting ? 'Creating...' : 'Generate'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Claim Code */}
                <div className="border border-th-line rounded-lg bg-transparent">
                  <div className="p-4 pb-3 border-b border-th-line">
                    <h3 className="font-normal text-lg">Claim Referral Code</h3>
                    <p className="text-sm text-th-muted mt-1">
                      Enter a referral code to claim {referralStatus?.rewards.claimerCoins ?? 250} coins. The code owner will receive {referralStatus?.rewards.referrerCoins ?? 80} coins.
                    </p>
                  </div>
                  <div className="p-4 space-y-4">
                    {referralStatus?.hasClaimedCode ? (
                      <div className="rounded-md p-3 border border-emerald-500/20 bg-emerald-500/10 text-emerald-300 text-sm flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>
                          You have already claimed a referral code
                          {referralStatus.claimedCode ? ` (${referralStatus.claimedCode})` : ''}.
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col md:flex-row gap-3">
                        <input
                          placeholder="Enter referral code"
                          value={claimCode}
                          onChange={(e) => setClaimCode(e.target.value)}
                          maxLength={15}
                          className="flex-1 px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none focus:border-white/5 focus:ring-1 focus:ring-white/20 transition-colors"
                        />
                        <button
                          type="button"
                          onClick={handleClaimCode}
                          disabled={isSubmitting}
                          className={`px-4 py-2 rounded-md font-medium text-sm transition active:scale-95 ${
                            isSubmitting
                              ? 'bg-white/20 text-white/60 cursor-not-allowed'
                              : 'bg-white text-black hover:bg-white/90'
                          }`}
                        >
                          {isSubmitting ? 'Claiming...' : 'Claim Code'}
                        </button>
                      </div>
                    )}

                    {message && (
                      <div className={`rounded-md p-3 flex items-start ${message.type === 'error' ? 'border border-red-500/20 bg-red-500/10 text-red-500' : 'border border-green-500/20 bg-green-500/10 text-green-500'}`}>
                        {message.type === 'error' ?
                          <AlertCircle className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" /> :
                          <HelpCircle className="w-4 h-4 mt-0.5 mr-2 flex-shrink-0" />
                        }
                        <span className="text-sm">{message.text}</span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Delete Account Confirmation Dialog */}
      <div className={`fixed inset-0 z-50 flex items-center justify-center ${showDeleteDialog ? 'block' : 'hidden'}`}>
        <button
          type="button"
          className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-default"
          onClick={() => handleDeleteDialogClose(false)}
          aria-label="Close dialog"
          disabled={isDeleting}
        />
        <div className="relative bg-th-panel-2 border border-th-line rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-red-500/10 rounded-full">
              <AlertTriangle className="w-5 h-5 text-red-500" />
            </div>
            <h3 className="text-lg font-semibold text-white">Delete Account Permanently</h3>
          </div>

          <div className="space-y-4">
            <p className="text-sm text-th-muted">
              This action <span className="font-bold text-white">cannot be undone</span>. This will permanently delete your account and all associated data.
            </p>

            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-md">
              <p className="text-sm text-red-400 font-medium">What happens when you delete your account:</p>
              <ul className="list-disc list-inside mt-2 space-y-1 text-sm text-th-muted">
                <li>All your servers will be permanently deleted</li>
                <li>All your coins and data will be lost</li>
                <li>You will be logged out immediately</li>
              </ul>
            </div>

            <div>
              <label htmlFor="delete-confirm" className="block text-sm text-th-muted mb-2">
                Type <span className="font-bold text-white">{userData?.username}</span> to confirm:
              </label>
              <input
                id="delete-confirm"
                type="text"
                value={deleteConfirmation}
                onChange={(e) => {
                  setDeleteConfirmation(e.target.value);
                  setDeleteError(null);
                }}
                placeholder={userData?.username}
                className="w-full px-3 py-2 bg-th-line-strong border border-white/5 rounded-md text-sm focus:outline-none focus:border-white/5 focus:ring-1 focus:ring-white/20 transition-colors text-white"
                disabled={isDeleting}
              />
            </div>

            {deleteError && (
              <div className="flex items-center gap-2 text-red-500 text-sm">
                <AlertCircle className="w-4 h-4" />
                {deleteError}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 mt-6">
            <button
              type="button"
              onClick={() => handleDeleteDialogClose(false)}
              disabled={isDeleting}
              className="px-4 py-2 border border-th-line text-white rounded-md font-medium text-sm hover:bg-white/5 transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={deleteConfirmation !== userData?.username || isDeleting}
              className="px-4 py-2 bg-red-600 text-white rounded-md font-medium text-sm hover:bg-red-700 transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  Delete Account
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountPage;
