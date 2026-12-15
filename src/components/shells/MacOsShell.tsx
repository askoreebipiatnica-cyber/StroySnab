import { useEffect, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  ChevronDown,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import ThemeBackdrop from './ThemeBackdrop';
import ThemeSwitcher from '../ThemeSwitcher';
import NotificationBell from '../NotificationBell';
import { useLanguage } from '../../context/LanguageContext';
import type { ShellProps } from './types';

const DOCK_ICON_COLORS: Record<string, string> = {
  '/': 'from-[#38bdf8] to-[#0284c7]',
  '/requests': 'from-[#3b82f6] to-[#1d4ed8]',
  '/analytics': 'from-[#a855f7] to-[#7c3aed]',
  '/projects': 'from-[#f59e0b] to-[#d97706]',
  '/suppliers': 'from-[#10b981] to-[#059669]',
  '/companies': 'from-[#6366f1] to-[#4338ca]',
  '/diagnostics': 'from-[#ec4899] to-[#be185d]',
  '/users': 'from-[#64748b] to-[#334155]',
};

function formatMacClock(date: Date, lang: 'en' | 'ru'): string {
  const days =
    lang === 'en'
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const day = days[date.getDay()];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${hh}:${mm}`;
}

export default function MacOsShell({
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
  const { language } = useLanguage();
  const [isFullscreenWindow, setIsFullscreenWindow] = useState(false);
  const [isCompactWindow, setIsCompactWindow] = useState(false);
  const [isMenuDropdownOpen, setIsMenuDropdownOpen] = useState(false);
  const [clockLabel, setClockLabel] = useState(() => formatMacClock(new Date(), language));

  useEffect(() => {
    setClockLabel(formatMacClock(new Date(), language));
    const timer = setInterval(() => setClockLabel(formatMacClock(new Date(), language)), 15000);
    return () => clearInterval(timer);
  }, [language]);

  const isActivePath = (href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(href));

  return (
    <div className="relative flex flex-col h-screen w-screen overflow-hidden theme-canvas select-none">
      <ThemeBackdrop uiTheme={uiTheme} isDark={isDark} />

      {/* Top macOS Menu Bar */}
      <header
        className={cn(
          'relative z-40 h-9 px-3 sm:px-4 flex items-center justify-between border-b shrink-0 backdrop-blur-2xl',
          isDark
            ? 'bg-[#1c1d22]/78 border-white/10 text-slate-100'
            : 'bg-white/74 border-black/10 text-slate-900'
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-1.5 font-bold text-xs tracking-tight whitespace-nowrap hover:opacity-80 transition-opacity"
          >
            <span className="w-5 h-5 rounded-md bg-gradient-to-br from-[#0a84ff] to-[#0055cc] flex items-center justify-center text-white shadow-xs">
              <Package className="w-3 h-3" />
            </span>
            <span>Снаб-Эксперт</span>
          </Link>

          {/* Interactive macOS "Разделы" menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMenuDropdownOpen((v) => !v)}
              className={cn(
                'flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                isMenuDropdownOpen
                  ? 'bg-primary-600 text-white'
                  : isDark
                    ? 'hover:bg-white/10 text-slate-200'
                    : 'hover:bg-black/6 text-slate-700'
              )}
            >
              <span>Разделы</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>

            {isMenuDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsMenuDropdownOpen(false)}
                />
                <div
                  className={cn(
                    'absolute left-0 top-full mt-1.5 w-56 rounded-xl border shadow-2xl p-1.5 z-50 backdrop-blur-2xl',
                    isDark
                      ? 'bg-[#24262d]/95 border-white/15 text-slate-100'
                      : 'bg-white/95 border-black/12 text-slate-900'
                  )}
                >
                  {navItems.map((item) => {
                    const active = isActivePath(item.href);
                    return (
                      <Link
                        key={item.href}
                        to={item.href}
                        onClick={() => setIsMenuDropdownOpen(false)}
                        className={cn(
                          'flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                          active
                            ? 'bg-primary-600 text-white'
                            : isDark
                              ? 'hover:bg-white/10 text-slate-200'
                              : 'hover:bg-black/6 text-slate-800'
                        )}
                      >
                        <item.icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.title}</span>
                      </Link>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreenWindow((v) => !v)}
            className={cn(
              'hidden md:inline-flex items-center px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-black/6 text-slate-600'
            )}
          >
            {isFullscreenWindow ? 'В окне' : 'На весь экран'}
          </button>

          {profile?.role === 'super_admin' && companies.length > 0 && (
            <div
              className={cn(
                'hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs',
                isDark
                  ? 'bg-white/6 border-white/12 text-slate-100'
                  : 'bg-black/4 border-black/10 text-slate-800'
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

        {/* Right Menu Bar Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isOnline ? (
            pendingCount > 0 ? (
              <button
                type="button"
                onClick={() => sync()}
                disabled={isSyncing}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                title="Синхронизировать офлайн-данные"
              >
                <RefreshCw className={cn('w-3 h-3', isSyncing && 'animate-spin')} />
                <span>{pendingCount}</span>
              </button>
            ) : (
              <span
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium opacity-75 whitespace-nowrap px-1"
                title="Подключено к сети"
              >
                <Wifi className="w-3.5 h-3.5 text-emerald-500" />
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-600 dark:text-rose-300 text-[11px] font-semibold whitespace-nowrap">
              <WifiOff className="w-3 h-3" />
              <span className="hidden sm:inline">Офлайн</span>
            </span>
          )}

          <ThemeSwitcher compact />
          <NotificationBell compact />

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 theme-control-btn border text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            title="Системные настройки"
            aria-label="Настройки"
          >
            <Settings className="w-4 h-4" />
          </button>

          <span className="hidden sm:inline text-xs font-semibold tabular-nums whitespace-nowrap pl-1">
            {clockLabel}
          </span>
        </div>
      </header>

      {/* Main macOS Desktop Area + Floating Glass Window */}
      <div
        className={cn(
          'relative z-10 flex-1 min-h-0 flex flex-col transition-all duration-200',
          isFullscreenWindow ? 'p-0' : 'px-2.5 sm:px-5 pt-2.5 pb-1.5'
        )}
      >
        <div
          className={cn(
            'flex-1 min-h-0 flex flex-col overflow-hidden border transition-all duration-200 backdrop-blur-2xl select-text',
            isFullscreenWindow
              ? 'rounded-none border-x-0 border-t-0'
              : 'rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.28)]',
            isDark
              ? 'bg-[#1c1d22]/86 border-white/14'
              : 'bg-[#f8fafd]/84 border-white/70 ring-1 ring-black/8'
          )}
        >
          {/* macOS Window Title Bar */}
          <div
            className={cn(
              'h-11 px-4 flex items-center justify-between border-b shrink-0 select-none',
              isDark
                ? 'bg-[#25262e]/88 border-white/10'
                : 'bg-white/75 border-black/8'
            )}
          >
            {/* Traffic Lights */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/')}
                title="На главный экран"
                aria-label="На главный экран"
                className="w-3 h-3 rounded-full bg-[#ff5f57] border border-black/15 hover:brightness-95 transition-all cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setIsCompactWindow((v) => !v)}
                title={isCompactWindow ? 'Обычные отступы' : 'Компактный вид'}
                aria-label="Компактный вид окна"
                className="w-3 h-3 rounded-full bg-[#febc2e] border border-black/15 hover:brightness-95 transition-all cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setIsFullscreenWindow((v) => !v)}
                title={isFullscreenWindow ? 'Свернуть в окно' : 'Развернуть окно'}
                aria-label="Переключить полноэкранный режим окна"
                className="w-3 h-3 rounded-full bg-[#28c840] border border-black/15 hover:brightness-95 transition-all cursor-pointer"
              />
            </div>

            {/* Centered Window Document Title */}
            <div className="flex items-center gap-2 min-w-0 px-3">
              <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                {activeTitle}
              </span>
              <span className="hidden md:inline text-xs text-slate-400 dark:text-slate-500">
                — Снаб-Эксперт
              </span>
            </div>

            {/* Right User Badge + Logout */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex flex-col items-end leading-tight">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 max-w-[140px] truncate">
                  {profile?.fullName}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {roleLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Выйти из системы"
                aria-label="Выйти из системы"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable App Workspace */}
          <section
            className={cn(
              'flex-1 overflow-y-auto scrollbar-hide theme-workspace',
              isCompactWindow ? 'p-4 lg:p-5' : 'p-5 lg:p-8'
            )}
          >
            <Outlet />
          </section>
        </div>
      </div>

      {/* Bottom Floating macOS Dock */}
      <nav
        aria-label="Панель Dock"
        className="relative z-20 flex justify-center px-3 pb-2.5 pt-1 shrink-0"
      >
        <div
          className={cn(
            'flex items-end gap-1.5 sm:gap-2 px-3 py-2 rounded-2xl border backdrop-blur-2xl shadow-[0_14px_38px_rgba(0,0,0,0.28)] max-w-full overflow-x-auto scrollbar-hide',
            isDark
              ? 'bg-[#202229]/78 border-white/16'
              : 'bg-white/62 border-white/75 ring-1 ring-black/8'
          )}
        >
          {navItems.map((item) => {
            const active = isActivePath(item.href);
            const gradient = DOCK_ICON_COLORS[item.href] || 'from-[#64748b] to-[#334155]';
            return (
              <Link
                key={item.href}
                to={item.href}
                title={item.title}
                className="group relative flex flex-col items-center gap-1 px-0.5 shrink-0"
              >
                <span
                  className={cn(
                    'w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] bg-gradient-to-br text-white flex items-center justify-center shadow-md border border-white/30 transition-all duration-150 group-hover:-translate-y-1.5 group-hover:scale-105',
                    gradient,
                    active && 'ring-2 ring-white/80 dark:ring-white/60 shadow-lg'
                  )}
                >
                  <item.icon className="w-5 h-5 drop-shadow-xs" />
                </span>
                <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap max-w-[68px] truncate leading-none">
                  {item.shortTitle}
                </span>
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full transition-opacity',
                    active
                      ? 'bg-slate-900 dark:bg-white opacity-100'
                      : 'opacity-0'
                  )}
                />
              </Link>
            );
          })}

          {/* Dock Divider */}
          <div
            className={cn(
              'w-px h-10 mx-1 self-center shrink-0',
              isDark ? 'bg-white/16' : 'bg-black/15'
            )}
          />

          {/* Settings Dock App */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Настройки"
            className="group flex flex-col items-center gap-1 px-0.5 shrink-0 cursor-pointer"
          >
            <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] bg-gradient-to-br from-[#94a3b8] to-[#475569] text-white flex items-center justify-center shadow-md border border-white/30 transition-all duration-150 group-hover:-translate-y-1.5 group-hover:scale-105">
              <Settings className="w-5 h-5" />
            </span>
            <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap leading-none">
              Настройки
            </span>
            <span className="w-1.5 h-1.5 rounded-full opacity-0" />
          </button>
        </div>
      </nav>
    </div>
  );
}
