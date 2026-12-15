import { useState, useEffect, useCallback } from 'react';
import { offlineStore, OfflineRequest } from '../lib/offlineStore';
import { db } from '../lib/localClient';
import { toast } from 'react-hot-toast';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Refresh count of items waiting in IndexedDB
  const refreshPendingCount = useCallback(async () => {
    try {
      const requests = await offlineStore.getRequests();
      setPendingCount(requests.length);
    } catch (e) {
      console.error('Failed to get offline requests count:', e);
    }
  }, []);

  const triggerSync = useCallback(async () => {
    if (!navigator.onLine || isSyncing) return;
    
    setIsSyncing(true);
    try {
      const count = await offlineStore.getRequests();
      if (count.length > 0) {
        toast('Обнаружен оффлайн-кэш. Запуск синхронизации...', { icon: '🔄' });
        await offlineStore.syncWithFirestore(db);
        await refreshPendingCount();
      }
    } catch (e) {
      console.error('Sync failed:', e);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, refreshPendingCount]);

  useEffect(() => {
    // Initial fetch
    refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      toast.success('Сеть восстановлена! Использование Local-first переходит в облачный режим.', { icon: '📶', duration: 4000 });
      // Launch auto-sync when back online!
      triggerSync();
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast('Режим оффлайн на стройке. Новые заявки будут надежно сохранены в IndexedDB.', { icon: '⚠️', duration: 5000 });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Set up a small interval to count pending files (e.g. if files are created inside components)
    const interval = setInterval(refreshPendingCount, 5000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [refreshPendingCount, triggerSync]);

  return {
    isOnline,
    pendingCount,
    isSyncing,
    refreshPendingCount,
    sync: triggerSync
  };
}
