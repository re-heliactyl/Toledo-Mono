import { apiClient, unwrapApiResponse } from '@/lib/api/client';

/**
 * Web Push helper for the installable dashboard.
 * The service worker (public/sw.js) displays notifications; this module
 * registers it and keeps the device subscription synced with /api/v5/push.
 */

export interface PushPreferences {
  notifyInbox: boolean;
  notifyServers: boolean;
  notifyBroadcasts: boolean;
}

export type PushState =
  | { kind: 'unsupported'; needsInstall: boolean }
  | { kind: 'unavailable' }
  | { kind: 'blocked' }
  | { kind: 'off' }
  | { kind: 'on'; preferences: PushPreferences };

export const pushQueryKey = ['pwa', 'push'] as const;

const SW_URL = '/sw.js';

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function supportsPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function isAppleMobile(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches;
}

/** Registers the push-only service worker once the app opens. */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(SW_URL, { scope: '/' }).catch(() => undefined);
}

async function deviceSubscription(): Promise<PushSubscription | null> {
  if (!supportsPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration(SW_URL);
  return registration ? registration.pushManager.getSubscription() : null;
}

function subscriptionBody(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
    },
  };
}

function readPreferences(value: unknown): PushPreferences {
  const prefs = asRecord(value);
  return {
    notifyInbox: prefs.notifyInbox !== false,
    notifyServers: prefs.notifyServers !== false,
    notifyBroadcasts: prefs.notifyBroadcasts !== false,
  };
}

interface PushConfig {
  enabled: boolean;
  publicKey: string;
}

const CONFIG_TTL_MS = 5 * 60_000;
let cachedConfig: { value: PushConfig; expiresAt: number } | null = null;
let configInFlight: Promise<PushConfig> | null = null;

async function fetchConfig(): Promise<PushConfig> {
  if (cachedConfig && Date.now() < cachedConfig.expiresAt) {
    return cachedConfig.value;
  }
  if (!configInFlight) {
    configInFlight = (async () => {
      const data = unwrapApiResponse(await apiClient.GET('/api/v5/push/config'));
      const body = asRecord(data);
      const value: PushConfig = {
        enabled: body.enabled === true,
        publicKey: typeof body.publicKey === 'string' ? body.publicKey : '',
      };
      cachedConfig = { value, expiresAt: Date.now() + CONFIG_TTL_MS };
      return value;
    })().finally(() => {
      configInFlight = null;
    });
  }
  return configInFlight;
}

export async function fetchPushState(): Promise<PushState> {
  if (!supportsPush()) {
    return { kind: 'unsupported', needsInstall: isAppleMobile() && !isInstalled() };
  }

  if (Notification.permission === 'denied') return { kind: 'blocked' };

  if (Notification.permission !== 'granted') {
    const config = await fetchConfig();
    return config.enabled ? { kind: 'off' } : { kind: 'unavailable' };
  }

  const [config, subscription] = await Promise.all([fetchConfig(), deviceSubscription()]);
  if (!config.enabled) return { kind: 'unavailable' };
  if (!subscription) return { kind: 'off' };

  const data = unwrapApiResponse(
    await apiClient.GET('/api/v5/push/subscriptions/current', {
      params: { query: { endpoint: subscription.endpoint } },
    })
  );
  const body = asRecord(data);
  if (body.subscribed !== true) return { kind: 'off' };

  return { kind: 'on', preferences: readPreferences(body.preferences) };
}

/** Must run from a user gesture so iOS/browsers allow the permission prompt. */
export async function enablePush(): Promise<PushPreferences> {
  if (!supportsPush()) throw new Error("This device can't receive notifications");

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications were not allowed');

  const config = await fetchConfig();
  if (!config.enabled) throw new Error("Notifications aren't available yet");

  const registration = await navigator.serviceWorker.register(SW_URL, { scope: '/' });
  await navigator.serviceWorker.ready;

  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(config.publicKey),
    }));

  const data = unwrapApiResponse(
    await apiClient.POST('/api/v5/push/subscriptions', {
      body: subscriptionBody(subscription),
    })
  );
  return readPreferences(asRecord(data).preferences);
}

export async function disablePush(): Promise<void> {
  const subscription = await deviceSubscription();
  if (!subscription) return;
  await apiClient
    .DELETE('/api/v5/push/subscriptions', { body: { endpoint: subscription.endpoint } })
    .catch(() => undefined);
  await subscription.unsubscribe().catch(() => false);
}

export async function updatePushPreferences(change: Partial<PushPreferences>): Promise<PushPreferences> {
  const subscription = await deviceSubscription();
  if (!subscription) throw new Error('Notifications are off on this device');

  const data = unwrapApiResponse(
    await apiClient.PATCH('/api/v5/push/subscriptions', {
      body: { endpoint: subscription.endpoint, ...change },
    })
  );
  return readPreferences(asRecord(data).preferences);
}

export async function sendTestPush(): Promise<void> {
  const subscription = await deviceSubscription();
  if (!subscription) throw new Error('Notifications are off on this device');

  unwrapApiResponse(
    await apiClient.POST('/api/v5/push/test', {
      body: { endpoint: subscription.endpoint },
    })
  );
}

/** Re-sends this device subscription on open to track push key rotations and account switches. */
export async function resyncPush(): Promise<void> {
  if (!supportsPush() || Notification.permission !== 'granted') return;
  const subscription = await deviceSubscription();
  if (!subscription) return;

  await apiClient
    .POST('/api/v5/push/subscriptions', { body: subscriptionBody(subscription) })
    .catch(() => undefined);
}

/** Mirrors the unread count on the home screen icon, where supported. */
export function setAppBadge(count: number): void {
  if (typeof navigator === 'undefined' || !('setAppBadge' in navigator)) return;
  const update = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
  update.catch(() => undefined);
}
