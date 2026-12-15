import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Settings as SettingsIcon,
  Camera,
  Sun,
  Moon,
  Palette,
  Check,
  Bell,
  ShieldCheck,
  Smartphone,
  HardHat,
  Monitor,
  Sliders,
  Languages,
} from 'lucide-react';
import { useTheme, COLOR_SCHEMES, UI_THEMES, UiThemeMeta } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';
import ThemePreviewMini from './ThemePreviewMini';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { isDark, toggleDark, colorScheme, setColorScheme, uiTheme, setUiTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const isEn = language === 'en';
  const [notificationsEnabled, setNotificationsEnabled] = React.useState(
    'Notification' in window && Notification.permission === 'granted'
  );

  const standardTheme = UI_THEMES.find((t) => t.id === 'standard')!;
  const constructionThemes = UI_THEMES.filter((t) => t.group === 'construction');
  const osThemes = UI_THEMES.filter((t) => t.group === 'os');
  const activeThemeMeta = UI_THEMES.find((t) => t.id === uiTheme) || standardTheme;

  const handleRequestPermissions = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      stream.getTracks().forEach((track) => track.stop());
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
          icon: '/favicon.ico',
        });
      } else {
        toast.error('Доступ к уведомлениям отклонен');
      }
    } catch (err) {
      console.error(err);
      toast.error('Ошибка при запросе разрешений. В AI Studio может потребоваться открыть приложение в новой вкладке.');
    }
  };

  const renderThemeCard = (theme: UiThemeMeta) => {
    const isSelected = uiTheme === theme.id;
    const previewDark =
      theme.id === 'macos-light'
        ? isSelected
          ? isDark
          : false
        : theme.id === 'macos-dark'
          ? isSelected
            ? isDark
            : true
          : isDark;

    return (
      <button
        key={theme.id}
        type="button"
        onClick={() => setUiTheme(theme.id)}
        aria-pressed={isSelected}
        className={cn(
          'group text-left p-3 rounded-xl border-2 transition-all flex flex-col gap-2.5 cursor-pointer',
          isSelected
            ? 'border-primary-600 dark:border-primary-400 bg-primary-50/40 dark:bg-primary-950/30 shadow-sm'
            : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-600'
        )}
      >
        <ThemePreviewMini
          themeId={theme.id}
          isDark={previewDark}
          colorScheme={colorScheme}
        />
        <div className="space-y-0.5 px-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {isEn ? theme.nameEn : theme.name}
            </span>
            {isSelected && (
              <span className="w-5 h-5 rounded-full bg-primary-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
            {isEn ? theme.descriptionEn : theme.description}
          </p>
        </div>
      </button>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 lg:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Настройки системы"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            className="relative w-full max-w-3xl theme-card border shadow-2xl overflow-hidden"
          >
            <div className="theme-site-accent-bar" aria-hidden="true" />

            <div className="px-6 py-5 flex items-center justify-between border-b border-[var(--ui-card-border)] theme-surface-subtle">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 theme-btn-primary flex items-center justify-center shrink-0">
                  <SettingsIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Настройки</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Конфигурация и внешний вид Снаб-Эксперт
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть настройки"
                className="p-2 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[72vh] overflow-y-auto custom-scrollbar space-y-8">
              {/* Theme & Appearance Settings */}
              <section className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Palette className="w-4 h-4" /> {isEn ? 'Appearance & Language' : 'Внешний вид и язык'}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Language Switch (EN / RU) */}
                    <div
                      data-no-i18n="true"
                      className="inline-flex items-center p-0.5 rounded-xl border border-[var(--ui-card-border)] theme-surface-subtle"
                      role="group"
                      aria-label={isEn ? 'Interface Language' : 'Язык интерфейса'}
                    >
                      <span className="px-2 text-slate-400 flex items-center">
                        <Languages className="w-3.5 h-3.5" />
                      </span>
                      <button
                        type="button"
                        onClick={() => setLanguage('en')}
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          isEn
                            ? 'theme-btn-primary'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        )}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        onClick={() => setLanguage('ru')}
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                          !isEn
                            ? 'theme-btn-primary'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        )}
                      >
                        Русский
                      </button>
                    </div>

                    {/* Light / Dark Mode Switch (Applies to all 7 themes) */}
                    <button
                      type="button"
                      onClick={toggleDark}
                      className="flex items-center justify-between sm:justify-start gap-3 px-3.5 py-2 rounded-xl border border-[var(--ui-card-border)] theme-surface-subtle hover:border-primary-500 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                        {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                        <span>{isDark ? (isEn ? 'Dark Mode' : 'Темный режим') : (isEn ? 'Light Mode' : 'Светлый режим')}</span>
                        <span className="text-slate-400 dark:text-slate-500">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {isEn ? activeThemeMeta.shortNameEn : activeThemeMeta.shortName}
                        </span>
                      </div>
                      <div
                        className={cn(
                          'w-10 h-5 rounded-full transition-colors relative p-0.5 shrink-0',
                          isDark ? 'bg-primary-600' : 'bg-slate-300 dark:bg-slate-600'
                        )}
                      >
                        <div
                          className={cn(
                            'w-4 h-4 rounded-full bg-white transition-transform shadow-xs',
                            isDark ? 'translate-x-5' : 'translate-x-0'
                          )}
                        />
                      </div>
                    </button>
                  </div>
                </div>

                {/* Standard Theme + 6 Accent Colors */}
                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-slate-400" />
                    Стандартная тема и акцентный цвет
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                    <div className="md:col-span-5 flex flex-col">
                      {renderThemeCard(standardTheme)}
                    </div>
                    <div className="md:col-span-7 p-4 rounded-xl border border-[var(--ui-card-border)] theme-surface-subtle flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Цветовая палитра стандартной темы
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Выбор цвета автоматически активирует стандартную тему с нужным акцентом
                        </p>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {COLOR_SCHEMES.map((scheme) => {
                          const isSelected = uiTheme === 'standard' && colorScheme === scheme.id;
                          return (
                            <button
                              key={scheme.id}
                              type="button"
                              onClick={() => setColorScheme(scheme.id)}
                              aria-pressed={isSelected}
                              className={cn(
                                'flex flex-col items-center justify-center gap-1.5 py-2.5 px-1.5 rounded-lg border-2 transition-all cursor-pointer bg-white dark:bg-slate-900/80',
                                isSelected
                                  ? 'border-primary-600 dark:border-primary-400 shadow-xs'
                                  : 'border-transparent hover:border-slate-300 dark:hover:border-slate-700'
                              )}
                              title={scheme.name}
                            >
                              <span
                                className={cn(
                                  'w-6 h-6 rounded-full flex items-center justify-center shadow-xs',
                                  scheme.swatchClass
                                )}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                              </span>
                              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-full">
                                {isEn ? scheme.nameEn : scheme.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Construction Themes (3) */}
                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <HardHat className="w-3.5 h-3.5 text-slate-400" />
                    Строительство (3 темы)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {constructionThemes.map(renderThemeCard)}
                  </div>
                </div>

                {/* Desktop Themes (3) */}
                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-slate-400" />
                    Рабочие столы (3 темы)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {osThemes.map(renderThemeCard)}
                  </div>
                </div>
              </section>

              <div className="border-t border-[var(--ui-card-border)]" />

              {/* Permissions Settings */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> Доступы и оборудование
                </h3>

                <div className="theme-surface-subtle border rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 border border-[var(--ui-card-border)] flex items-center justify-center text-slate-500 shrink-0">
                        <Camera className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">Мультимедиа</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Камера и микрофон для фотоотчетов и голосовых заметок
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestPermissions}
                      className="whitespace-nowrap px-4 py-2 theme-btn-primary text-xs font-semibold cursor-pointer"
                    >
                      Проверить доступ
                    </button>
                  </div>

                  <div className="pt-4 border-t border-[var(--ui-card-border)]">
                    <div className="flex items-start gap-2.5 text-slate-500 dark:text-slate-400">
                      <Smartphone className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <p className="text-xs leading-relaxed">
                        Приложение Снаб-Эксперт использует камеру для мгновенной загрузки фотографий документов и доставок.
                        Если возникли проблемы, убедитесь, что в настройках браузера разрешен доступ к медиа-устройствам.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Notifications Setting */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Bell className="w-4 h-4" /> Уведомления
                </h3>
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  className="w-full theme-surface-subtle border rounded-xl p-4 flex items-center justify-between hover:border-primary-500 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 border border-[var(--ui-card-border)] flex items-center justify-center text-slate-500 shrink-0">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">Push-уведомления</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">О статусах ваших заявок</p>
                    </div>
                  </div>
                  <div
                    className={cn(
                      'w-10 h-5 rounded-full transition-colors relative p-0.5 shrink-0',
                      notificationsEnabled ? 'bg-primary-600' : 'bg-slate-300 dark:bg-slate-600'
                    )}
                  >
                    <div
                      className={cn(
                        'w-4 h-4 rounded-full bg-white transition-transform shadow-xs',
                        notificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </div>
                </button>
              </section>
            </div>

            <div className="px-6 py-4 theme-surface-subtle border-t border-[var(--ui-card-border)]">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? `Snab-Expert · Theme: ${activeThemeMeta.nameEn}`
                    : `Снаб-Эксперт · Тема: ${activeThemeMeta.name}`}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-2 theme-btn-primary text-xs font-semibold cursor-pointer"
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
