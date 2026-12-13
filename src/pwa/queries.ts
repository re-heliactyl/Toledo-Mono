import { useQuery } from '@tanstack/react-query';
import { fetchDashboard, fetchNotifications, readCachedDashboard } from './data';
import { useSessionUserId } from '@/lib/sessionCache';

export const dashboardKey = ['pwa', 'dashboard'] as const;
export const notificationsKey = ['pwa', 'notifications'] as const;

/** Account, quotas and servers. Opens instantly from the device cache, then refreshes. */
export function useDashboard() {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: [...dashboardKey, userId],
    queryFn: fetchDashboard,
    enabled: userId !== null,
    initialData: () => readCachedDashboard(userId),
    initialDataUpdatedAt: 0,
  });
}

export function useNotifications() {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: [...notificationsKey, userId],
    queryFn: fetchNotifications,
    enabled: userId !== null,
    refetchInterval: 45_000,
  });
}
