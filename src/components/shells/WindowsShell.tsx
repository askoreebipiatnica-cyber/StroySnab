import { useEffect, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  LogOut,
  Minus,
  Package,
  RefreshCw,
  Settings,
  Square,
  Copy,
  Wifi,
  WifiOff,
  X,
  User,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import ThemeBackdrop from './ThemeBackdrop';
import ThemeSwitcher from '../ThemeSwitcher';
import NotificationBell from '../NotificationBell';
import type { ShellProps } from './types';

function formatWinTime(date: Date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return { time: `${hh}:${mm}`, date: `${dd}.${mo}.${yyyy}` };
}

export default function WindowsShell({
  uiTheme,
  isDark,
  navItems,
  pathname,
  activeTitle,
  profile,
  roleLabel,
  companies,
  selectedCompanyId,
  setSelectedCompanyId,
  isOnline,
  pendingCount,
  isSyncing,
  sync,
  onLogout,
  onOpenSettings,
}: ShellProps) {
  const navigate = useNavigate();
  const [isMaximized, setIsMaximized] = useState(false);
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [clock, setClock] = useState(() => formatWinTime(new Date()));

  useEffect(() => {
    const timer = setInterval(() => setClock(formatWinTime(new Date())), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isStartOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsStartOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isStartOpen]);

  const isActivePath = (href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(href));

  return (
    <div className="relative flex flex-col h-screen w-screen overflow-hidden theme-canvas">
      <ThemeBackdrop uiTheme={uiTheme} isDark={isDark} />

      {/* Desktop + Translucent Acrylic Application Window */}
      <div
        className={cn(
          'relative z-10 flex-1 min-h-0 flex flex-col transition-all duration-200',
          isMaximized ? 'p-0' : 'px-3 sm:px-7 pt-3.5 pb-2.5'
        )}
      >
        <div
          className={cn(
            'flex-1 min-h-0 flex flex-col overflow-hidden border backdrop-blur-2xl transition-all duration-200',
            isMaximized
              ? 'rounded-none border-x-0 border-t-0'
              : 'rounded-[12px] shadow-[0_24px_64px_rgba(0,38,84,0.28)]',
            isDark
              ? 'bg-[#121a28]/74 border-white/15'
              : 'bg-white/74 border-white/75 ring-1 ring-sky-950/10'
          )}
        >
          {/* Window Title Bar */}
          <header
            className={cn(
              'h-10 pl-3 flex items-center justify-between border-b shrink-0 select-none backdrop-blur-xl',
              isDark
                ? 'bg-[#0f1724]/78 border-white/10 text-slate-100'
                : 'bg-white/72 border-black/8 text-slate-900'
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-5 h-5 rounded-[4px] bg-[#0067c0] text-white flex items-center justify-center shrink-0">
                <Package className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-semibold truncate">
                Снаб-Эксперт — {activeTitle}
              </span>

              {profile?.role === 'super_admin' && companies.length > 0 && (
                <div
                  className={cn(
                    'hidden md:flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-[5px] border text-xs',
                    isDark
                      ? 'bg-white/6 border-white/12 text-slate-100'
                      : 'bg-white/85 border-black/10 text-slate-800'
                  )}
                >
                  <Building2 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  <select
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(e.target.value)}
                    aria-label="Выбор компании"
                    className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer pr-4"
                  >
                    <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                      Все компании
                    </option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Authentic Win11 Minimize / Maximize / Close Window Controls */}
            <div className="flex items-stretch h-full shrink-0">
              <button
                type="button"
                onClick={() => navigate('/')}
                title="Перейти на главный экран"
                aria-label="Свернуть к дашборду"
                className={cn(
                  'w-11 flex items-center justify-center transition-colors cursor-pointer',
                  isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-black/6 text-slate-700'
                )}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsMaximized((v) => !v)}
                title={isMaximized ? 'Восстановить окно' : 'Развернуть окно'}
                aria-label={isMaximized ? 'Восстановить окно' : 'Развернуть окно'}
                className={cn(
                  'w-11 flex items-center justify-center transition-colors cursor-pointer',
                  isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-black/6 text-slate-700'
                )}
              >
                {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                title="Закрыть текущий раздел"
                aria-label="Вернуться на главную"
                className="w-11 flex items-center justify-center transition-colors hover:bg-[#c42b1c] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Scrollable Workspace */}
          <section className="flex-1 overflow-y-auto p-5 lg:p-8 scrollbar-hide theme-workspace">
            <Outlet />
          </section>
        </div>
      </div>

      {/* Windows 11 Start Menu Flyout */}
      {isStartOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setIsStartOpen(false)} />
          <div
            className={cn(
              'fixed bottom-14 left-1/2 -translate-x-1/2 w-[92vw] max-w-[440px] rounded-xl border shadow-2xl backdrop-blur-3xl z-40 overflow-hidden',
              isDark
                ? 'bg-[#202024]/95 border-white/14 text-slate-100'
                : 'bg-[#f4f7fc]/96 border-black/12 text-slate-900'
            )}
          >
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-tight">Закреплённые разделы</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Снаб-Эксперт
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {navItems.map((item) => {
                  const active = isActivePath(item.href);
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      onClick={() => setIsStartOpen(false)}
                      className={cn(
                        'flex flex-col items-center gap-1.5 p-2.5 rounded-lg border transition-colors text-center',
                        active
                          ? 'bg-[#0067c0]/15 border-[#0067c0]/40 text-[#005a9e] dark:text-[#60cdff]'
                          : isDark
                            ? 'border-transparent hover:bg-white/8 text-slate-200'
                            : 'border-transparent hover:bg-black/5 text-slate-800'
                      )}
                    >
                      <span className="w-8 h-8 rounded-lg bg-[#0067c0]/12 dark:bg-[#4cc2ff]/15 text-[#0067c0] dark:text-[#60cdff] flex items-center justify-center">
                        <item.icon className="w-4 h-4" />
                      </span>
                      <span className="text-[11px] font-medium leading-tight line-clamp-1">
                        {item.shortTitle}
                      </span>
                    </Link>
                  );
                })}
              </div>

              {profile?.role === 'super_admin' && companies.length > 0 && (
                <div className="pt-2 border-t border-black/8 dark:border-white/10">
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Активная компания
                  </label>
                  <select
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(e.target.value)}
                    className={cn(
                      'w-full px-2.5 py-1.5 rounded-md border text-xs font-semibold focus:outline-none cursor-pointer',
                      isDark
                        ? 'bg-[#2a2a2e] border-white/12 text-white'
                        : 'bg-white border-black/15 text-slate-900'
                    )}
                  >
                    <option value="">Все компании</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Start Menu Footer */}
            <div
              className={cn(
                'px-5 py-3 border-t flex items-center justify-between',
                isDark
                  ? 'bg-black/25 border-white/10'
                  : 'bg-black/[0.03] border-black/8'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#0067c0] text-white flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{profile?.fullName}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {roleLabel}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsStartOpen(false);
                    onOpenSettings();
                  }}
                  title="Параметры"
                  className={cn(
                    'p-2 rounded-md transition-colors cursor-pointer',
                    isDark ? 'hover:bg-white/10' : 'hover:bg-black/6'
                  )}
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsStartOpen(false);
                    onLogout();
                  }}
                  title="Выход"
                  className="p-2 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Bottom Centered Acrylic Taskbar */}
      <footer
        className={cn(
          'relative z-40 h-12 px-2.5 sm:px-4 border-t backdrop-blur-3xl flex items-center justify-between gap-2 shrink-0 select-none',
          isDark
            ? 'bg-[#101826]/80 border-white/12 text-slate-100'
            : 'bg-white/76 border-white/70 text-slate-900'
        )}
      >
        {/* Left Taskbar Status & User */}
        <div className="hidden lg:flex items-center gap-2 min-w-[160px]">
          {isOnline ? (
            pendingCount > 0 ? (
              <button
                type="button"
                onClick={() => sync()}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', isSyncing && 'animate-spin')} />
                <span>Черновики: {pendingCount}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                <span className="truncate max-w-[130px] font-medium">{profile?.fullName}</span>
              </div>
            )
          ) : (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-semibold whitespace-nowrap">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Офлайн</span>
            </div>
          )}
        </div>

        {/* Centered Start Button + Pinned App Icons */}
        <nav
          aria-label="Панель задач"
          className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-1"
        >
          {/* Start Button */}
          <button
            type="button"
            onClick={() => setIsStartOpen((v) => !v)}
            title="Пуск"
            aria-label="Меню Пуск"
            aria-expanded={isStartOpen}
            className={cn(
              'w-10 h-9 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0',
              isStartOpen
                ? 'bg-[#0067c0]/18 ring-1 ring-[#0067c0]/40'
                : isDark
                  ? 'hover:bg-white/10'
                  : 'hover:bg-black/6'
            )}
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4" aria-hidden="true">
              <rect x="1" y="1" width="6.2" height="6.2" rx="1" fill="#0078d4" />
              <rect x="8.8" y="1" width="6.2" height="6.2" rx="1" fill="#2b88d8" />
              <rect x="1" y="8.8" width="6.2" height="6.2" rx="1" fill="#2b88d8" />
              <rect x="8.8" y="8.8" width="6.2" height="6.2" rx="1" fill="#4cc2ff" />
            </svg>
          </button>

          {navItems.map((item) => {
            const active = isActivePath(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                title={item.title}
                className={cn(
                  'relative h-9 px-2.5 rounded-md flex items-center gap-1.5 transition-colors shrink-0',
                  active
                    ? isDark
                      ? 'bg-white/12 text-white'
                      : 'bg-white/85 text-[#005a9e] shadow-xs'
                    : isDark
                      ? 'text-slate-300 hover:bg-white/8 hover:text-white'
                      : 'text-slate-700 hover:bg-black/6 hover:text-slate-900'
                )}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline text-xs font-medium whitespace-nowrap">
                  {item.shortTitle}
                </span>
                {/* Windows 11 active bottom indicator pill */}
                <span
                  className={cn(
                    'absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[3px] rounded-full transition-all',
                    active
                      ? 'w-5 bg-[#0067c0] dark:bg-[#4cc2ff]'
                      : 'w-0 bg-transparent'
                  )}
                />
              </Link>
            );
          })}
        </nav>

        {/* Right Windows System Tray */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeSwitcher popoverDirection="up" compact />
          <NotificationBell popoverDirection="up" compact />
          <button
            type="button"
            onClick={onOpenSettings}
            title="Параметры"
            aria-label="Параметры"
            className="p-1.5 theme-control-btn border text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Authentic 2-line Windows Clock & Date */}
          <div className="hidden sm:flex flex-col items-end leading-tight pl-1.5 text-[11px] font-medium tabular-nums">
            <span>{clock.time}</span>
            <span className="text-[10px] opacity-75">{clock.date}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
