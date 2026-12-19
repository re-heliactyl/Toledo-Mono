import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { SettingsProvider } from '@/hooks/useSettings';
import { AdsProvider } from '@/hooks/useAds';
import { PwaApp } from './PwaApp';
import { initializeSessionCache } from '@/lib/sessionCache';
import './pwa.css';

// Let the app draw behind the home indicator; safe-area insets are handled in CSS.
// index.html already does this before the first layout in standalone mode; `?app=1` previews rely on this line.
const viewport = document.querySelector('meta[name="viewport"]');
viewport?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');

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
initializeSessionCache(queryClient);

export function mountPwa(container: HTMLElement): void {
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <SettingsProvider>
            <AdsProvider>
              <PwaApp />
              <Toaster theme="dark" position="top-center" />
            </AdsProvider>
          </SettingsProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>
  );
}
