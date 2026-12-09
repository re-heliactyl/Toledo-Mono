{/**

Heliactyl Next - codename "Toledo"
© 2024-2026 Matt James and contributors

*/}

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import axios from 'axios'
import App from './App'
import { Toaster } from 'sonner'
import { SettingsProvider } from './hooks/useSettings'
import { ThemeProvider } from './hooks/useTheme'
import { SeasonalProvider } from './hooks/useSeasonal'
import { isUserBannedError, redirectToBannedPage } from './lib/api'
import { registerServiceWorker } from './lib/push'
import { isStandaloneApp } from './pwa/standalone'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (isUserBannedError(error)) {
      redirectToBannedPage()
    }

    return Promise.reject(error)
  }
)

registerServiceWorker()

if (isStandaloneApp()) {
  void import('./pwa/main').then(({ mountPwa }) => mountPwa(document.getElementById('heliactyl')))
} else {
  ReactDOM.createRoot(document.getElementById('heliactyl')).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter 
          basename="/"
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true
          }}
        >
          <SettingsProvider>
            <ThemeProvider>
              <SeasonalProvider>
                <App />
                <Toaster theme="dark" richColors position="bottom-right" />
              </SeasonalProvider>
            </ThemeProvider>
          </SettingsProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>
  )
}
