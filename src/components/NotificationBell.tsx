import { useState, useEffect, useRef } from 'react';
import { collection, query, where, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Bell, BellRing, X, ExternalLink, ShieldCheck, CheckCheck } from 'lucide-react';
import { AppNotification, markAsRead, markAllNotificationsAsRead, requestNotificationPermission, sendBrowserNotification } from '../lib/notifications';
import { cn, formatDate } from '../lib/utils';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

export default function NotificationBell() {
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
      orderBy('createdAt', 'desc'),
      limit(20)
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const newNotifs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppNotification));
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
    if (n.link) {
      navigate(n.link);
      setIsOpen(false);
    }
  };

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 text-slate-400 hover:text-slate-900 transition-colors relative bg-white border border-slate-200 rounded-xl"
      >
        {unreadCount > 0 ? (
          <>
            <BellRing className="w-5 h-5 text-amber-500 animate-pulse" />
            <span className="absolute top-[-4px] right-[-4px] bg-red-600 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white">
              {unreadCount}
            </span>
          </>
        ) : (
          <Bell className="w-5 h-5" />
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="absolute right-0 mt-4 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden"
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="font-bold text-slate-900">Уведомления</h3>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllAsRead}
                      className="p-1 px-2 text-[10px] text-blue-600 hover:text-blue-800 transition-colors bg-blue-50 hover:bg-blue-100 rounded-lg font-bold flex items-center gap-1 shrink-0"
                      title="Прочитать все"
                    >
                      <CheckCheck className="w-3 h-3" /> Прочитать все
                    </button>
                  )}
                  {pushStatus !== 'granted' && (
                    <button 
                      onClick={handleEnablePush}
                      className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                      title="Включить браузерные уведомления"
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </button>
                  )}
                  <button onClick={() => setIsOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
                </div>
              </div>

              <div className="max-h-[400px] overflow-y-auto scrollbar-hide">
                {notifications.length === 0 ? (
                  <div className="p-10 text-center text-slate-400">
                    <Bell className="w-8 h-8 mx-auto mb-2 opacity-10" />
                    <p className="text-sm">Нет новых уведомлений</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-50">
                    {notifications.map((n) => (
                      <div 
                        key={n.id} 
                        onClick={() => handleNotifClick(n)}
                        className={cn(
                          "p-4 cursor-pointer transition-colors hover:bg-slate-50 relative",
                          !n.read && "bg-blue-50/30"
                        )}
                      >
                        {!n.read && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-3/4 bg-blue-500 rounded-full" />}
                        <div className="flex justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 leading-tight">{n.title}</p>
                          <span className="text-[10px] text-slate-400 whitespace-nowrap mt-0.5">{n.createdAt ? formatDate(n.createdAt) : ''}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{n.message}</p>
                        {n.link && (
                          <div className="flex items-center gap-1 text-[10px] text-blue-600 mt-2 font-semibold">
                            Перейти <ExternalLink className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              {notifications.length > 0 && (
                <div className="p-3 bg-slate-50 border-t border-slate-100 text-center">
                  <button className="text-[11px] font-bold text-slate-500 hover:text-slate-900 transition-colors uppercase tracking-wider">
                    Все уведомления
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
