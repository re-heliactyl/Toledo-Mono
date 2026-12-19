import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Fingerprint, LoaderCircle, RefreshCw } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { signOut } from '../data';
import { clearPrivateSession, sessionQueryKey } from '@/lib/sessionCache';
import { apiClient, assertApiOk } from '@/lib/api/client';
import { usePwaDiscordHandoff } from '../hooks/usePwaDiscordHandoff';
import { signInWithPasskey } from '../lib/passkeySignIn';
import {
  clearPendingPwaDiscordFlow,
  consumeInitialPwaAuthError,
  formatPairingCode,
  getHandoffSubtitle,
  isIosDevice,
} from '../lib/pwaDiscordFlow';

function Brand() {
  const { settings } = useSettings();
  const name = settings?.name || 'Heliactyl';
  return (
    <div className="app-brand">
      {settings?.logo && <img src={settings.logo} alt="" />}
      <span>{name}</span>
    </div>
  );
}

function DiscordIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.27 18.27 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.74 19.74 0 0 0-4.88 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.07 0a.07.07 0 0 1 .08 0l.37.3a.08.08 0 0 1 0 .13c-.6.35-1.22.64-1.88.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.08-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

export function SignIn() {
  const queryClient = useQueryClient();
  const { settings } = useSettings();
  const [pending, setPending] = useState<'discord' | 'passkey' | null>(null);
  const [initialError] = useState<string | null>(() =>
    consumeInitialPwaAuthError(settings?.features?.godPackVpnAccess),
  );
  const [error, setError] = useState<string | null>(initialError);
  const passkeysSupported = typeof window !== 'undefined' && 'PublicKeyCredential' in window;
  const ios = isIosDevice();

  const {
    flow,
    awaitingHandoff,
    setAwaitingHandoff,
    checkingHandoff,
    statusMessage,
    discordHref,
    checkHandoffStatus,
    handleDiscordClick,
    cancelHandoff,
  } = usePwaDiscordHandoff({
    ios,
    hasInitialError: Boolean(initialError),
    setPending,
    setError,
  });

  const passkey = async () => {
    setPending('passkey');
    setError(null);
    clearPendingPwaDiscordFlow();
    setAwaitingHandoff(false);
    clearPrivateSession();
    try {
      await signInWithPasskey();
      await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      setError(
        name === 'NotAllowedError'
          ? 'Sign in was cancelled'
          : err instanceof Error
            ? err.message
            : 'Sign in failed',
      );
      setPending(null);
    }
  };

  return (
    <div className="app-signin">
      <div className="app-appear">
        <Brand />
        <h1 className="app-title" style={{ marginTop: 28 }}>
          {awaitingHandoff ? 'Finish signing in' : 'Sign in'}
        </h1>
        <p className="app-subtitle">
          {awaitingHandoff
            ? getHandoffSubtitle(ios)
            : 'Manage your servers from your phone.'}
        </p>
      </div>

      {awaitingHandoff && flow ? (
        <div className="app-signin-actions app-appear app-appear--delayed">
          <div className="app-panel app-pairing">
            <div className="app-pairing-label">Verification code</div>
            <div className="app-pairing-code">{formatPairingCode(flow.pairingCode)}</div>
            <p className="app-pairing-hint">Confirm this code matches before approving in Discord.</p>
          </div>
          <button
            type="button"
            className="app-button app-button--primary app-button--block"
            disabled={checkingHandoff}
            onClick={() => void checkHandoffStatus(flow, { manual: true })}
          >
            <RefreshCw size={16} className={checkingHandoff ? 'app-spin' : undefined} />
            {checkingHandoff ? 'Checking…' : 'I finished signing in'}
          </button>
          <button
            type="button"
            className="app-button app-button--outline app-button--block"
            onClick={cancelHandoff}
          >
            Cancel
          </button>
          {statusMessage && <p className="app-note">{statusMessage}</p>}
          {error && <p className="app-error">{error}</p>}
        </div>
      ) : (
        <div className="app-signin-actions app-appear app-appear--delayed">
          <a
            href={discordHref}
            target={ios ? '_blank' : undefined}
            rel={ios ? 'noopener' : undefined}
            className="app-button app-button--primary app-button--block app-signin-link"
            aria-disabled={pending !== null}
            onClick={(event) => {
              if (pending !== null) {
                event.preventDefault();
                return;
              }
              handleDiscordClick();
            }}
          >
            {pending === 'discord' ? <LoaderCircle size={18} className="app-spin" /> : <DiscordIcon />}
            Continue with Discord
          </a>
          {passkeysSupported && (
            <button
              className="app-button app-button--outline app-button--block"
              onClick={passkey}
              disabled={pending !== null}
            >
              {pending === 'passkey' ? <LoaderCircle size={18} className="app-spin" /> : <Fingerprint size={18} />}
              Sign in with passkey
            </button>
          )}
          {error && <p className="app-error">{error}</p>}
        </div>
      )}
    </div>
  );
}

export function TwoFactor() {
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    setPending(true);
    setError(null);
    try {
      assertApiOk(
        await apiClient.POST('/auth/2fa/verify', {
          body: { code: trimmed },
        }),
        'Invalid verification code',
      );
      await queryClient.invalidateQueries({ queryKey: ['pwa', 'session'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
      setCode('');
      setPending(false);
    }
  };

  const cancel = async () => {
    await signOut();
  };

  return (
    <form className="app-signin" onSubmit={submit}>
      <div className="app-appear">
        <Brand />
        <h1 className="app-title" style={{ marginTop: 28 }}>Two-factor authentication</h1>
        <p className="app-subtitle">Enter the code from your authenticator app.</p>
      </div>
      <div className="app-signin-actions app-appear app-appear--delayed">
        <input
          className="app-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
        <button
          type="submit"
          className="app-button app-button--primary app-button--block"
          disabled={pending || !code.trim()}
        >
          {pending && <LoaderCircle size={18} className="app-spin" />}
          Verify
        </button>
        <button
          type="button"
          className="app-button app-button--outline app-button--block"
          onClick={cancel}
          disabled={pending}
        >
          Use another account
        </button>
        {error && <p className="app-error">{error}</p>}
      </div>
    </form>
  );
}

export function Banned() {
  return (
    <div className="app-signin">
      <div className="app-appear">
        <Brand />
        <h1 className="app-title" style={{ marginTop: 28 }}>Account suspended</h1>
        <p className="app-note">This account can no longer use the dashboard. Contact support if you think this is a mistake.</p>
      </div>
    </div>
  );
}
