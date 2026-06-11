import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Settings as SettingsIcon, 
  Camera, 
  Mic, 
  Sun, 
  Moon, 
  Palette, 
  Check,
  Bell,
  ShieldCheck,
  Smartphone
} from 'lucide-react';
import { useTheme, ColorScheme } from '../context/ThemeContext';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const schemes: { id: ColorScheme; name: string; color: string }[] = [
  { id: 'slate', name: 'Стандарт', color: 'bg-slate-900' },
  { id: 'indigo', name: 'Синий', color: 'bg-indigo-600' },
  { id: 'emerald', name: 'Зеленый', color: 'bg-emerald-600' },
  { id: 'rose', name: 'Розовый', color: 'bg-rose-600' },
  { id: 'amber', name: 'Оранжевый', color: 'bg-amber-600' },
  { id: 'violet', name: 'Фиолетовый', color: 'bg-violet-600' },
];

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { isDark, toggleDark, colorScheme, setColorScheme } = useTheme();
  const [notificationsEnabled, setNotificationsEnabled] = React.useState(
    'Notification' in window && Notification.permission === 'granted'
  );

  const handleRequestPermissions = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      stream.getTracks().forEach(track => track.stop());
      toast.success('Разрешения получены!');
    } catch (err: any) {
      console.error(err);
      toast.error('Не удалось получить разрешения. Пожалуйста, проверьте настройки браузера.');
    }
  };

  const handleToggleNotifications = async () => {
    if (!('Notification' in window)) {
      toast.error('Уведомления не поддерживаются вашим браузером');
      return;
    }

    if (Notification.permission === 'granted') {
      setNotificationsEnabled(true);
      toast.success('Уведомления уже включены');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setNotificationsEnabled(true);
        toast.success('Уведомления успешно включены!');
        new Notification('Снаб-Эксперт', {
          body: 'Теперь вы будете получать уведомления о статусах ваших заявок',
          icon: '/favicon.ico'
        });
      } else {
        toast.error('Доступ к уведомлениям отклонен');
      }
    } catch (err) {
      console.error(err);
      toast.error('Ошибка при запросе разрешений. В AI Studio может потребоваться открыть приложение в новой вкладке.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 lg:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800"
          >
            <div className="p-8 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-primary-900 rounded-2xl flex items-center justify-center shadow-lg shadow-primary-900/20">
                  <SettingsIcon className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-widest">Настройки</h2>
                  <p className="text-xs text-slate-500 font-medium">Конфигурация системы Снаб-Эксперт</p>
                </div>
              </div>
              <button 
                onClick={onClose}
                className="p-3 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-2xl transition-colors text-slate-400"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-8 max-h-[70vh] overflow-y-auto custom-scrollbar space-y-10">
              {/* Theme Settings */}
              <section className="space-y-4">
                <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] px-2 flex items-center gap-2">
                  <Palette className="w-3 h-3" /> Внешний вид
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                    onClick={toggleDark}
                    className="flex items-center justify-between p-5 rounded-[1.5rem] bg-slate-50 dark:bg-slate-800/50 border border-transparent hover:border-primary-500 transition-all text-left group"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center shadow-sm text-slate-500">
                        {isDark ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">Темная тема</p>
                        <p className="text-[10px] text-slate-500 font-medium">{isDark ? 'Включена' : 'Выключена'}</p>
                      </div>
                    </div>
                    <div className={cn(
                      "w-12 h-6 rounded-full transition-all relative p-1 leading-none",
                      isDark ? "bg-primary-900" : "bg-slate-300"
                    )}>
                      <div className={cn(
                        "w-4 h-4 rounded-full bg-white transition-all shadow-sm",
                        isDark ? "translate-x-6" : "translate-x-0"
                      )} />
                    </div>
                  </button>

                  <div className="space-y-4 p-5 rounded-[1.5rem] bg-slate-50 dark:bg-slate-800/50 border border-transparent">
                     <p className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight mb-3 px-1">Цветовая схема</p>
                     <div className="grid grid-cols-3 gap-2">
                        {schemes.map((scheme) => (
                          <button
                            key={scheme.id}
                            onClick={() => setColorScheme(scheme.id)}
                            className={cn(
                              "w-full aspect-square rounded-xl border-2 transition-all flex items-center justify-center relative group overflow-hidden",
                              colorScheme === scheme.id 
                                ? "border-primary-500 scale-95 shadow-inner bg-white dark:bg-slate-800" 
                                : "border-transparent bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                            )}
                            title={scheme.name}
                          >
                            <div className={cn("w-6 h-6 rounded-lg shadow-sm transition-transform group-hover:scale-110", scheme.color)} />
                            {colorScheme === scheme.id && (
                              <div className="absolute top-1 right-1">
                                <Check className="w-3 h-3 text-primary-500" />
                              </div>
                            )}
                          </button>
                        ))}
                     </div>
                  </div>
                </div>
              </section>

              {/* Permissions Settings */}
              <section className="space-y-4">
                <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] px-2 flex items-center gap-2">
                  <ShieldCheck className="w-3 h-3" /> Доступы и оборудование
                </h3>
                
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-[1.5rem] p-6 space-y-6">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center shadow-sm text-slate-400">
                        <Camera className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">Мультимедиа</p>
                        <p className="text-xs text-slate-500 font-medium">Камера и микрофон для фотоотчетов и голосовых заметок</p>
                      </div>
                    </div>
                    <button 
                      onClick={handleRequestPermissions}
                      className="whitespace-nowrap px-6 py-3 bg-primary-900 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:opacity-90 transition-all shadow-lg shadow-primary-900/20 active:scale-95"
                    >
                      Проверить доступ
                    </button>
                  </div>
                  
                  <div className="pt-6 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex items-start gap-3 text-slate-500">
                      <Smartphone className="w-5 h-5 flex-shrink-0 mt-0.5" />
                      <p className="text-[11px] leading-relaxed">
                        Приложение Снаб-Эксперт использует камеру для мгновенной загрузки фотографий документов и доставок. 
                        Если у вас возникли проблемы, убедитесь, что в настройках браузера разрешен доступ к медиа-устройствам для этого ресурса.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Notifications Setting */}
              <section className="space-y-4">
                <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] px-2 flex items-center gap-2">
                  <Bell className="w-3 h-3" /> Уведомления
                </h3>
                <button 
                   onClick={handleToggleNotifications}
                   className="w-full bg-slate-50 dark:bg-slate-800/50 rounded-[1.5rem] p-6 flex items-center justify-between border border-transparent hover:border-primary-500 transition-all text-left"
                >
                   <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center shadow-sm text-slate-400">
                        <Bell className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">Push-уведомления</p>
                        <p className="text-xs text-slate-500 font-medium">О статусах ваших заявок</p>
                      </div>
                    </div>
                    <div className={cn(
                      "w-12 h-6 rounded-full transition-all relative p-1 leading-none",
                      notificationsEnabled ? "bg-primary-900" : "bg-slate-300"
                    )}>
                       <div className={cn(
                        "w-4 h-4 rounded-full bg-white transition-all shadow-sm",
                        notificationsEnabled ? "translate-x-6" : "translate-x-0"
                      )} />
                    </div>
                </button>
              </section>
            </div>

            <div className="p-8 bg-slate-50 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800">
               <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-widest text-center md:text-left">
                    Версия 1.4.2 • Снаб-Эксперт
                  </p>
                  <button 
                    onClick={onClose}
                    className="w-full md:w-auto px-10 py-3 bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:opacity-90 transition-all shadow-lg active:scale-95"
                  >
                    Закрыть
                  </button>
               </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
