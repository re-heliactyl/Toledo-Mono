/*
 * Service worker of the installable app. It only handles web push:
 * no fetch handler, so the dashboard is never served from a stale cache.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

function readPayload(event) {
  if (!event.data) return {};
  try {
    return event.data.json();
  } catch {
    return { body: event.data.text() };
  }
}

function updateBadge(count) {
  if (typeof count !== 'number' || !('setAppBadge' in self.navigator)) return Promise.resolve();
  const update = count > 0 ? self.navigator.setAppBadge(count) : self.navigator.clearAppBadge();
  return update.catch(() => undefined);
}

self.addEventListener('push', (event) => {
  const data = readPayload(event);
  const title = typeof data.title === 'string' && data.title ? data.title : 'Notification';
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: typeof data.body === 'string' ? data.body : '',
        tag: typeof data.tag === 'string' ? data.tag : undefined,
        icon: '/api/v5/pwa/icon',
        data: { url: typeof data.url === 'string' ? data.url : '/dashboard' },
      }),
      updateBadge(data.badge),
      // An open app refreshes its inbox right away.
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((list) => list.forEach((client) => client.postMessage({ type: 'push' }))),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/dashboard', self.location.origin);
  // Only ever open pages of this app.
  const path = target.origin === self.location.origin ? target.pathname + target.search : '/dashboard';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const client = list.find((item) => 'focus' in item);
      if (client) {
        client.postMessage({ type: 'navigate', path });
        return client.focus();
      }
      return self.clients.openWindow(path);
    })
  );
});
