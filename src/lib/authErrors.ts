export interface AuthErrorCopy {
  title: string;
  message: string;
  toastDescription: string;
  pwaMessage: string;
}

export interface ResolveAuthErrorOptions {
  godPackVpnAccess?: boolean;
}

/**
 * Resolves a URL `?error=...` auth redirect code into consistent user-facing copy
 * shared between the desktop sign-in page and the standalone PWA sign-in screen.
 */
export function resolveAuthError(
  errorCode: string | null | undefined,
  options: ResolveAuthErrorOptions = {},
): AuthErrorCopy | null {
  if (!errorCode) return null;

  switch (errorCode) {
    case 'vpn': {
      const packHint = options.godPackVpnAccess
        ? ' God Pack members can sign in through a VPN.'
        : '';
      return {
        title: 'VPN Detected',
        message: `VPN detected! Please disable your VPN or proxy to continue.${packHint}`,
        toastDescription: `Please disable your VPN or proxy to continue.${packHint}`,
        pwaMessage: `VPN detected. Please disable your VPN or proxy to continue.${packHint}`,
      };
    }
    case 'discord_session_expired':
      return {
        title: 'Session Expired',
        message: 'Discord login expired before it could finish. Please try again from a fresh login window.',
        toastDescription: 'Discord login expired before it could finish. Please try again.',
        pwaMessage: 'Discord login expired before it could finish. Please try again.',
      };
    case 'discord_email_in_use':
      return {
        title: 'Email Already In Use',
        message: 'This Discord email is already linked to another dashboard account. Contact support so the accounts can be merged or updated safely.',
        toastDescription: 'This Discord email is already linked to another account on this dashboard.',
        pwaMessage: 'This Discord email is already linked to another account. Contact support for help.',
      };
    case 'discord_email_unavailable':
      return {
        title: 'Discord Email Missing',
        message: 'Discord did not provide an email address for this account. Please verify the email on Discord and try again.',
        toastDescription: 'Discord did not provide an email address for this account.',
        pwaMessage: 'Discord did not provide a verified email address. Verify your email on Discord and try again.',
      };
    case 'discord_oauth_error':
      return {
        title: 'Discord Error',
        message: 'Discord rejected the authentication request. Please try again in a moment.',
        toastDescription: 'Discord rejected the authentication request. Please try again.',
        pwaMessage: 'Discord sign-in was cancelled or rejected. Please try again.',
      };
    case 'discord_missing_code':
      return {
        title: 'Discord Login Failed',
        message: 'Discord did not return a valid login code. Please start the login again.',
        toastDescription: 'Discord did not return a valid login code.',
        pwaMessage: 'Discord did not return a valid login code. Please try again.',
      };
    case 'session_expired':
    case 'ip_changed':
      return {
        title: 'Session Expired',
        message: 'Your session expired. Please sign in again.',
        toastDescription: 'Your session expired. Please sign in again.',
        pwaMessage: 'Your session expired. Please sign in again.',
      };
    case 'discord':
    case 'discord_auth_failed':
      return {
        title: 'Authentication Failed',
        message: 'Discord authentication failed. If email/password sign-in is unavailable on this instance, please contact support.',
        toastDescription: 'Discord authentication failed. Please try again or contact support.',
        pwaMessage: 'Discord authentication failed. Please try again or contact support.',
      };
    default:
      return null;
  }
}
