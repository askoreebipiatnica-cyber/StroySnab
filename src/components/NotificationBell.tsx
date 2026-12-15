import { useState, useEffect, useRef } from 'react';
import { collection, query, where, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Bell, BellRing, X, ExternalLink, ShieldCheck, CheckCheck } from 'lucide-react';
import { AppNotification, markAsRead, markAllNotificationsAsRead, requestNotificationPermission, sendBrowserNotification } from '../lib/notifications';
import { cn, formatDate } from '../lib/utils';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

interface NotificationBellProps {
  popoverDirection?: 'down' | 'up';
  compact?: boolean;
  tone?: 'auto' | 'dark-surface';
}

export default function NotificationBell({
  popoverDirection = 'down',
  compact = false,
  tone = 'auto',
}: NotificationBellProps) {
  const { profile } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<NotificationPermission>('default');
  const navigate = useNavigate();

  const notificationsRef = useRef<AppNotification[]>([]);
  
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    if ('Notification' in window) {
      setPushStatus(Notification.permission);
    }
    
    if (!profile) return;

    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', profile.uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const newNotifs = snap.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as AppNotification))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 20);
      const oldNotifs = notificationsRef.current;
      
      // Browser notification logic
      if (oldNotifs.length > 0) {
        const fresh = newNotifs.find(n => !n.read && !oldNotifs.find(old => old.id === n.id));
        if (fresh) {
          sendBrowserNotification(fresh.title, { body: fresh.message });
        }
      }
      
      setNotifications(newNotifs);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'notifications');
    });

    return () => unsubscribe();
  }, [profile]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAllAsRead = async () => {
    if (profile) {
      await markAllNotificationsAsRead(profile.uid);
    }
  };

  const handleEnablePush = async () => {
    await requestNotificationPermission();
    if ('Notification' in window) setPushStatus(Notification.permission);
  };

  const handleNotifClick = async (n: AppNotification) => {
    if (n.id) await markAsRead(n.id);
    if (typeof n.link === 'string' && n.link.startsWith('/') && !n.link.startsWith('//')) {
      navigate(n.link);
      setIsOpen(false);
    }
  };

  const isUp = popoverDirection === 'up';
  const iconSize = compact ? 'w-4 h-4' : 'w-5 h-5';
  const buttonToneClass =
    tone === 'dark-surface'
      ? 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20 hover:text-white rounded-md'
      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 theme-control-btn';

  return (
    <div className="relative">
      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Уведомления"
        title="Уведомления"
        className={cn(
          compact ? 'p-1.5' : 'p-2',
          'transition-colors relative border cursor-pointer',
          buttonToneClass
        )}
      >
        {unreadCount > 0 ? (
          <>
            <BellRing className={cn(iconSize, 'text-amber-500')} />
            <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
              {unreadCount}
            </span>
          </>
        ) : (
          <Bell className={iconSize} />
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: isUp ? -10 : 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: isUp ? -10 : 10 }}
              className={cn(
                'absolute right-0 w-80 theme-popover z-50 overflow-hidden text-left',
                isUp ? 'bottom-full mb-2' : 'top-full mt-3'
              )}
            >
              <div className="p-4 border-b border-[var(--ui-card-border)] flex items-center justify-between theme-surface-subtle">
                <h3 className="font-bold text-slate-900 dark:text-white">Уведомления</h3>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      className="p-1 px-2 text-[10px] text-primary-600 dark:text-primary-400 hover:opacity-80 transition-colors bg-primary-50 dark:bg-primary-950/40 rounded-lg font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      title="Прочитать все"
                    >
                      <CheckCheck className="w-3 h-3" /> Прочитать все
                    </button>
                  )}
                  {pushStatus !== 'granted' && (
                    <button 
                      type="button"
                      onClick={handleEnablePush}
                      className="p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg transition-colors cursor-pointer"
                      title="Включить браузерные уведомления"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                  )}
                  <button type="button" onClick={() => setIsOpen(false)} className="cursor-pointer"><X className="w-4 h-4 text-slate-400" /></button>
                </div>
              </div>

              <div className="max-h-[400px] overflow-y-auto scrollbar-hide">
                {notifications.length === 0 ? (
                  <div className="p-10 text-center text-slate-400 dark:text-slate-500">
                    <Bell className="w-8 h-8 mx-auto mb-2 opacity-20" />
                    <p className="text-sm">Нет новых уведомлений</p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--ui-card-border)]">
                    {notifications.map((n) => (
                      <div 
                        key={n.id} 
                        onClick={() => handleNotifClick(n)}
                        className={cn(
                          "p-4 cursor-pointer transition-colors hover:bg-slate-100/60 dark:hover:bg-slate-800/60 relative",
                          !n.read && "bg-primary-50/40 dark:bg-primary-950/20"
                        )}
                      >
                        <div className="flex justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">{n.title}</p>
                          <span className="text-[10px] text-slate-400 whitespace-nowrap mt-0.5">{n.createdAt ? formatDate(n.createdAt) : ''}</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{n.message}</p>
                        {n.link && (
                          <div className="flex items-center gap-1 text-[10px] text-primary-600 dark:text-primary-400 mt-2 font-semibold">
                            Перейти <ExternalLink className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              {notifications.length > 0 && (
                <div className="p-3 theme-surface-subtle border-t border-[var(--ui-card-border)] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      navigate('/requests');
                      setIsOpen(false);
                    }}
                    className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider cursor-pointer"
                  >
                    Перейти к заявкам
                  </button>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
