import React, { createContext, useContext, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';

const SettingsContext = createContext(null);

function readCachedSettings() {
  try {
    const cached = localStorage.getItem('site_settings');
    return cached ? JSON.parse(cached) : undefined;
  } catch {
    return undefined;
  }
}

export const SettingsProvider = ({ children }) => {
  const lastUsableRef = useRef(readCachedSettings());

  const { data, isLoading, isError } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const { data: fresh } = await axios.get('/api/v5/settings');
      lastUsableRef.current = fresh;
      try {
        localStorage.setItem('site_settings', JSON.stringify(fresh));
      } catch {
        // Ignore storage failures
      }
      return fresh;
    },
    // Cached copy renders instantly but is always revalidated, so operator
    // changes in config.toml (feature toggles) reach returning visitors.
    placeholderData: () => lastUsableRef.current,
    staleTime: 5 * 60 * 1000,
  });

  const settings = data ?? (isError ? lastUsableRef.current : undefined);

  return (
    <SettingsContext.Provider value={{ settings, isLoading }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
