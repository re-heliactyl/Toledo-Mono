{/**

Heliactyl Next - codename "Toledo"
© 2024-2026 Matt James and contributors

*/}

import { registerServiceWorker } from './lib/push';
import { isStandaloneApp } from './pwa/standalone';

registerServiceWorker();

const container = document.getElementById('heliactyl');

if (container) {
  if (isStandaloneApp()) {
    void import('./pwa/main').then(({ mountPwa }) => mountPwa(container));
  } else {
    void import('./desktopMain').then(({ mountDesktop }) => mountDesktop(container));
  }
}
