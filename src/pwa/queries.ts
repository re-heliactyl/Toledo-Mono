import { useQuery } from '@tanstack/react-query';
import { fetchDashboard, fetchNotifications, readCachedDashboard } from './data';

export const dashboardKey = ['pwa', 'dashboard'] as const;
export const notificationsKey = ['pwa', 'notifications'] as const;

/** Account, quotas and servers. Opens instantly from the device cache, then refreshes. */
export function useDashboard() {
  return useQuery({
    queryKey: dashboardKey,
    queryFn: fetchDashboard,
    initialData: readCachedDashboard,
    initialDataUpdatedAt: 0,
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: notificationsKey,
    queryFn: fetchNotifications,
    refetchInterval: 45_000,
  });
}
