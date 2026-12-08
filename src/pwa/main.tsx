import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { SettingsProvider } from '@/hooks/useSettings';
import { PwaApp } from './PwaApp';
import { registerServiceWorker } from './push';
import './pwa.css';

// Let the app draw under the notch and home indicator; safe-area insets are handled in CSS.
// index.html already does this before the first layout in standalone mode; `?app=1` previews rely on this line.
const viewport = document.querySelector('meta[name="viewport"]');
viewport?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');

/**
 * iOS 26 home screen apps can report a layout viewport shorter than the screen
 * (missing the status bar height), which leaves an empty band under the tab bar.
 * On iPhone in portrait the app always owns the whole screen, so use its height.
 */
function syncAppHeight(): void {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const iphone = /iPhone|iPod/.test(navigator.userAgent);
  const portrait = window.innerHeight > window.innerWidth;
  const height = standalone && iphone && portrait ? Math.max(window.innerHeight, window.screen.height) : window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${height}px`);
}

syncAppHeight();
window.addEventListener('resize', syncAppHeight);
window.addEventListener('orientationchange', syncAppHeight);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Data refreshes on its own when the app comes back to the foreground.
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

export function mountPwa(container: HTMLElement): void {
  registerServiceWorker();
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <SettingsProvider>
            <PwaApp />
            <Toaster theme="dark" position="top-center" />
          </SettingsProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>
  );
}
