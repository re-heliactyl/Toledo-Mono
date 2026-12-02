import { AlertCircle, AlertTriangle, Coins, Copy, Gift, HelpCircle, Key, Loader2, Monitor, RefreshCw, ShieldCheck, Smartphone, Trash2, User, Globe, MapPin, Clock, LogOut } from 'lucide-react';
import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AppearanceSettings } from '@/components/AppearanceSettings';
import TwoFactorAuth from './TwoFactorAuth';
import { useToast } from '@/hooks/use-toast';

const AccountPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("account");
  const [claimCode, setClaimCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [message, setMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userData, setUserData] = useState(null);
  const [coinsBalance, setCoinsBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [sftpPassword, setSftpPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState(null);
  
  // Account deletion state
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState(null);
  const [disconnecting, setDisconnecting] = useState(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Use consolidated init endpoint for user + coins
        const initResponse = await fetch('/api/v5/init');
        const initData = await initResponse.json();
        if (initData.user) {
          setUserData(initData.user);
        }
        setCoinsBalance(initData.coins || 0);

        // Fetch SFTP password (not in init)
        const passwordResponse = await fetch('/api/password');
        const passwordData = await passwordResponse.json();
        setSftpPassword(passwordData.password);
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();

    const coinsInterval = setInterval(async () => {
      try {
        const coinsResponse = await fetch('/api/coins');
        const coinsData = await coinsResponse.json();
        setCoinsBalance(coinsData.coins);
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
      const response = await fetch('/api/user/sessions');
      if (!response.ok) {
        let message = `Failed to load active sessions (HTTP ${response.status})`;
        try {
          const errData = await response.json();
          if (errData?.error) message = errData.error;
        } catch {}
        throw new Error(message);
      }
      const data = await response.json();
      setSessions(data.sessions || []);
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
      setSessionsError(err?.message || 'Failed to load active sessions');
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'sessions') {
      fetchSessions();
    }
  }, [activeTab, fetchSessions]);

  const revokeOtherSessions = async () => {
    try {
      setRevokingOthers(true);
      const response = await fetch('/api/user/sessions/revoke-others', { method: 'POST' });
      if (response.ok) {
        setSessions((prev) => prev.filter((s) => s.isCurrent));
        toast({
          title: 'Sessions Revoked',
          description: 'All other active sessions have been disconnected.'
        });
      } else {
        let errorMsg = 'Failed to revoke other sessions';
        try {
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await response.json();
            errorMsg = data.error || errorMsg;
          } else {
            const text = await response.text();
            if (text && text.length < 200) errorMsg = text;
          }
        } catch {}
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

  const disconnectSession = async (sessionId) => {
    try {
      setDisconnecting(sessionId);
      const response = await fetch(`/api/user/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
      if (response.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        toast({
          title: 'Session Disconnected',
          description: 'The session has been disconnected.'
        });
      } else {
        let errorMsg = 'Failed to disconnect session';
        try {
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await response.json();
            errorMsg = data.error || errorMsg;
          } else {
            const text = await response.text();
            if (text && text.length < 200) errorMsg = text;
          }
        } catch {}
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

  const formatDate = (ts) => {
    if (!ts) return 'Unknown';
    const d = new Date(ts);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const truncateUA = (ua) => {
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

  const formatLocation = (loc) => {
    if (!loc) return null;
    const parts = [];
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
      const response = await fetch('/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: claimCode })
      });
      const data = await response.json();

      if (data.error) {
        setMessage({ type: 'error', text: data.error });
      } else {
        setMessage({ type: 'success', text: 'Successfully claimed referral code! You received 250 coins.' });
        setClaimCode('');
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to claim code. Please try again.' });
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
      const response = await fetch('/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: newCode })
      });
      const data = await response.json();

      if (data.error) {
        setMessage({ type: 'error', text: data.error });
      } else {
        setMessage({ type: 'success', text: 'Successfully created referral code!' });
        setNewCode('');
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to generate code. Please try again.' });
    }
    setIsSubmitting(false);
  };

  const handlePasswordChange = async () => {
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'Passwords do not match' });
      return;
    }

    try {
      const response = await fetch('/api/password/change', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          password: newPassword,
          confirmPassword: confirmPassword
        })
      });

      const data = await response.json();

      if (data.error) {
        setPasswordMessage({ type: 'error', text: data.error });
      } else {
        setPasswordMessage({ type: 'success', text: 'Password updated successfully' });
        setNewPassword('');
        setConfirmPassword('');
        const passwordResponse = await fetch('/api/password');
        const passwordData = await passwordResponse.json();
        setSftpPassword(passwordData.password);
      }
    } catch (error) {
      setPasswordMessage({ type: 'error', text: 'Failed to update password' });
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmation !== userData.username) {
      setDeleteError('Username does not match');
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch('/api/user/account', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        setDeleteError(data.error);
      } else {
        handleDeleteDialogClose(false);
        navigate('/auth');
      }
    } catch (error) {
      setDeleteError('Failed to delete account. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteDialogClose = (open) => {
    if (!open && isDeleting) {
      return;
    }

    setShowDeleteDialog(open);
    if (!open) {
      setDeleteConfirmation('');
      setDeleteError(null);
    }
  };

  const copyToClipboard = (text) => {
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
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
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
                                Last active: {formatDate(session.lastActivity || session.createdAt)}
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
                      <Coins className="h-4 w-4 text-yellow-500" />
                      <p>When someone uses your code, you get <span className="text-yellow-500 font-medium">80 coins</span></p>
                    </li>
                    <li className="flex items-center gap-2">
                      <Gift className="h-4 w-4 text-yellow-500" />
                      <p>They receive <span className="text-yellow-500 font-medium">250 coins</span> for using a referral code</p>
                    </li>
                    <li className="flex items-center gap-2">
                      <User className="h-4 w-4 text-yellow-500" />
                      <p>Each user can only claim one referral code</p>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Generate Code */}
            <div className="border border-th-line rounded-lg bg-transparent">
              <div className="p-4 pb-3 border-b border-th-line">
                <h3 className="font-normal text-lg">Generate Referral Code</h3>
                <p className="text-sm text-th-muted mt-1">
                  Create a unique code for others to use
                </p>
              </div>
              <div className="p-4 space-y-4">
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
                    className={`px-4 py-2 rounded-md font-medium text-sm transition active:scale-95 ${isSubmitting
                        ? 'bg-white/20 text-white/60 cursor-not-allowed'
                        : 'bg-white text-black hover:bg-white/90'
                      }`}
                  >
                    {isSubmitting ? 'Creating...' : 'Generate'}
                  </button>
                </div>
              </div>
            </div>

            {/* Claim Code */}
            <div className="border border-th-line rounded-lg bg-transparent">
              <div className="p-4 pb-3 border-b border-th-line">
                <h3 className="font-normal text-lg">Claim Referral Code</h3>
                <p className="text-sm text-th-muted mt-1">
                  Enter a referral code to claim 250 coins. The code owner will receive 80 coins.
                </p>
              </div>
              <div className="p-4 space-y-4">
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
                    className={`px-4 py-2 rounded-md font-medium text-sm transition active:scale-95 ${isSubmitting
                        ? 'bg-white/20 text-white/60 cursor-not-allowed'
                        : 'bg-white text-black hover:bg-white/90'
                      }`}
                  >
                    {isSubmitting ? 'Claiming...' : 'Claim Code'}
                  </button>
                </div>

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
