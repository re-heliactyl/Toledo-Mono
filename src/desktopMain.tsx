{/**

Heliactyl Next - codename "Toledo"
© 2024-2026 Matt James and contributors

*/}

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';
import App from './App';
import { Toaster } from 'sonner';
import { SettingsProvider } from './hooks/useSettings';
import { ThemeProvider } from './hooks/useTheme';
import { SeasonalProvider } from './hooks/useSeasonal';
import { AdsProvider } from './hooks/useAds';
import { isUserBannedError, redirectToBannedPage } from './lib/api';
import { initializeSessionCache } from './lib/sessionCache';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});
initializeSessionCache(queryClient);

axios.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isUserBannedError(error)) {
      redirectToBannedPage();
    }

    return Promise.reject(error);
  }
);

export function mountDesktop(container: HTMLElement): void {
  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename="/">
          <SettingsProvider>
            <ThemeProvider>
              <SeasonalProvider>
                <AdsProvider>
                  <App />
                  <Toaster theme="dark" richColors position="bottom-right" />
                </AdsProvider>
              </SeasonalProvider>
            </ThemeProvider>
          </SettingsProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>
  );
}
