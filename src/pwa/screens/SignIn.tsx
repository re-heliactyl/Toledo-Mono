import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Fingerprint, LoaderCircle } from 'lucide-react';
import { useSettings } from '@/hooks/useSettings';
import { signOut } from '../data';
import { base64UrlToBytes } from '../encoding';
import { clearPrivateSession } from '@/lib/sessionCache';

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

/* ───────────── Passkey helpers ───────────── */

function bufferToBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

interface RawCredentialDescriptor {
  id: string;
  type: PublicKeyCredentialType;
  transports?: AuthenticatorTransport[];
}

interface RawRequestOptions extends Omit<PublicKeyCredentialRequestOptions, 'challenge' | 'allowCredentials'> {
  challenge: string;
  allowCredentials?: RawCredentialDescriptor[];
}

function errorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const error = (body as { error: unknown }).error;
    if (typeof error === 'string' && error) return error;
  }
  return fallback;
}

async function signInWithPasskey(): Promise<void> {
  const optionsResponse = await fetch('/auth/passkey/options', { credentials: 'include' });
  const raw: unknown = await optionsResponse.json().catch(() => null);
  if (!optionsResponse.ok) throw new Error(errorMessage(raw, 'Failed to start passkey sign in'));

  const options = raw as RawRequestOptions;
  const credential = (await navigator.credentials.get({
    publicKey: {
      ...options,
      challenge: base64UrlToBytes(options.challenge),
      allowCredentials: options.allowCredentials?.map((c) => ({ ...c, id: base64UrlToBytes(c.id) })),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('Sign in was cancelled');

  const assertion = credential.response as AuthenticatorAssertionResponse;
  const verify = await fetch('/auth/passkey/verify', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: credential.id,
      rawId: bufferToBase64url(credential.rawId),
      type: credential.type,
      response: {
        clientDataJSON: bufferToBase64url(assertion.clientDataJSON),
        authenticatorData: bufferToBase64url(assertion.authenticatorData),
        signature: bufferToBase64url(assertion.signature),
        userHandle: assertion.userHandle ? bufferToBase64url(assertion.userHandle) : null,
      },
    }),
  });
  const result: unknown = await verify.json().catch(() => null);
  if (!verify.ok) throw new Error(errorMessage(result, 'Failed to verify passkey'));
}

/* ───────────── Screens ───────────── */

function DiscordIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.25a18.27 18.27 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.74 19.74 0 0 0-4.88 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1-.01-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.07 0a.07.07 0 0 1 .08 0l.37.3a.08.08 0 0 1 0 .13c-.6.35-1.22.64-1.88.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.08-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

export function SignIn() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<'discord' | 'passkey' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passkeysSupported = typeof window !== 'undefined' && 'PublicKeyCredential' in window;

  const discord = () => {
    setPending('discord');
    clearPrivateSession();
    window.location.href = '/auth/discord/login';
  };

  const passkey = async () => {
    setPending('passkey');
    setError(null);
    clearPrivateSession();
    try {
      await signInWithPasskey();
      await queryClient.invalidateQueries({ queryKey: ['pwa', 'session'] });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      setError(name === 'NotAllowedError' ? 'Sign in was cancelled' : err instanceof Error ? err.message : 'Sign in failed');
      setPending(null);
    }
  };

  return (
    <div className="app-signin">
      <div className="app-appear">
        <Brand />
        <h1 className="app-title" style={{ marginTop: 28 }}>Sign in</h1>
        <p className="app-subtitle">Manage your servers from your phone.</p>
      </div>
      <div className="app-signin-actions app-appear app-appear--delayed">
        <button className="app-button app-button--primary app-button--block" onClick={discord} disabled={pending !== null}>
          {pending === 'discord' ? <LoaderCircle size={18} className="app-spin" /> : <DiscordIcon />}
          Continue with Discord
        </button>
        {passkeysSupported && (
          <button className="app-button app-button--outline app-button--block" onClick={passkey} disabled={pending !== null}>
            {pending === 'passkey' ? <LoaderCircle size={18} className="app-spin" /> : <Fingerprint size={18} />}
            Sign in with passkey
          </button>
        )}
        {error && <p className="app-error">{error}</p>}
      </div>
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
      const response = await fetch('/auth/2fa/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(body, 'Invalid verification code'));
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
        <button type="submit" className="app-button app-button--primary app-button--block" disabled={pending || !code.trim()}>
          {pending && <LoaderCircle size={18} className="app-spin" />}
          Verify
        </button>
        <button type="button" className="app-button app-button--outline app-button--block" onClick={cancel} disabled={pending}>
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
