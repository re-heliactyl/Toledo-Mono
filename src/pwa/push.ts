import { api } from '@/lib/api';
import { asRecord } from './data';
import { base64UrlToBytes } from './encoding';

/*
 * Web push for the installable app. The service worker (public/sw.js) shows
 * the notifications; this file registers it and keeps the server's copy of
 * this device's subscription in sync.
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

export const pushKey = ['pwa', 'push'] as const;

const SW_URL = '/sw.js';

function supportsPush(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function isAppleMobile(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches;
}

/** Registers the service worker once the app is open; harmless when push is unsupported. */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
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
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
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

async function fetchConfig(): Promise<{ enabled: boolean; publicKey: string }> {
  const { data } = await api.get('/v5/push/config');
  const body = asRecord(data);
  return { enabled: body.enabled === true, publicKey: typeof body.publicKey === 'string' ? body.publicKey : '' };
}

export async function fetchPushState(): Promise<PushState> {
  if (!supportsPush()) return { kind: 'unsupported', needsInstall: isAppleMobile() && !isInstalled() };
  const config = await fetchConfig();
  if (!config.enabled) return { kind: 'unavailable' };
  if (Notification.permission === 'denied') return { kind: 'blocked' };

  const subscription = await deviceSubscription();
  if (!subscription || Notification.permission !== 'granted') return { kind: 'off' };
  const { data } = await api.get('/v5/push/subscriptions/current', { params: { endpoint: subscription.endpoint } });
  const body = asRecord(data);
  if (body.subscribed !== true) return { kind: 'off' };
  return { kind: 'on', preferences: readPreferences(body.preferences) };
}

/** Must run from a tap: iOS only shows the permission prompt for a user gesture. */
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
  const { data } = await api.post('/v5/push/subscriptions', subscriptionBody(subscription));
  return readPreferences(asRecord(data).preferences);
}

export async function disablePush(): Promise<void> {
  const subscription = await deviceSubscription();
  if (!subscription) return;
  await api.delete('/v5/push/subscriptions', { data: { endpoint: subscription.endpoint } }).catch(() => undefined);
  await subscription.unsubscribe().catch(() => false);
}

export async function updatePushPreferences(change: Partial<PushPreferences>): Promise<PushPreferences> {
  const subscription = await deviceSubscription();
  if (!subscription) throw new Error('Notifications are off on this device');
  const { data } = await api.patch('/v5/push/subscriptions', { endpoint: subscription.endpoint, ...change });
  return readPreferences(asRecord(data).preferences);
}

export async function sendTestPush(): Promise<void> {
  const subscription = await deviceSubscription();
  if (!subscription) throw new Error('Notifications are off on this device');
  await api.post('/v5/push/test', { endpoint: subscription.endpoint });
}

/**
 * Re-sends this device's subscription when the app opens, so the server
 * follows key rotations by the push service and account switches.
 */
export async function resyncPush(): Promise<void> {
  if (!supportsPush() || Notification.permission !== 'granted') return;
  const subscription = await deviceSubscription();
  if (!subscription) return;
  await api.post('/v5/push/subscriptions', subscriptionBody(subscription)).catch(() => undefined);
}

/** Mirrors the unread count on the home screen icon, where supported. */
export function setAppBadge(count: number): void {
  if (!('setAppBadge' in navigator)) return;
  const update = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge();
  update.catch(() => undefined);
}
