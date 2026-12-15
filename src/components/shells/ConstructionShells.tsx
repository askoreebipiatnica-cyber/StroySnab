import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  Building2,
  Compass,
  HardHat,
  Layers,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import ThemeBackdrop from './ThemeBackdrop';
import ThemeSwitcher from '../ThemeSwitcher';
import NotificationBell from '../NotificationBell';
import type { ShellProps } from './types';

function isRouteActive(pathname: string, href: string) {
  return pathname === href || (href !== '/' && pathname.startsWith(href));
}

function OnlineBadge({
  isOnline,
  pendingCount,
  isSyncing,
  sync,
  darkSurface = false,
}: Pick<ShellProps, 'isOnline' | 'pendingCount' | 'isSyncing' | 'sync'> & {
  darkSurface?: boolean;
}) {
  if (isOnline) {
    if (pendingCount > 0) {
      return (
        <button
          type="button"
          onClick={() => sync()}
          disabled={isSyncing}
          className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/40 rounded text-xs font-bold cursor-pointer whitespace-nowrap"
          title="Есть офлайн-данные. Нажмите для синхронизации."
        >
          <RefreshCw className={cn('w-3.5 h-3.5', isSyncing && 'animate-spin')} />
          <span>Черновики: {pendingCount}</span>
        </button>
      );
    }

    return (
      <div
        className={cn(
          'hidden sm:flex items-center gap-1.5 px-2.5 py-1 border rounded text-xs font-semibold whitespace-nowrap',
          darkSurface
            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
            : 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400'
        )}
      >
        <Wifi className="w-3.5 h-3.5" />
        <span>В сети</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/40 rounded text-xs font-bold whitespace-nowrap">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Офлайн</span>
      {pendingCount > 0 && (
        <span className="bg-rose-600 text-white rounded-full px-1.5 py-0.5 text-[10px] leading-none">
          {pendingCount}
        </span>
      )}
    </div>
  );
}

/* ============================================================================
   1. CAD SHELL («CAD» — AutoCAD & Revit Precision Engineering Studio)
   ============================================================================ */
export function BlueprintShell({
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
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const activeNav = navItems.find((item) => isRouteActive(pathname, item.href)) || navItems[0];

  return (
    <div className="relative flex flex-col h-screen w-screen overflow-hidden theme-canvas">
      <ThemeBackdrop uiTheme={uiTheme} isDark={isDark} />

      {/* Top Dark-Graphite CAD Application Bar (AutoCAD / Revit Title Ribbon) */}
      <header className="relative z-40 h-12 px-3 lg:px-4 bg-[#171c23] text-slate-100 border-b border-[#2b3444] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileRailOpen((v) => !v)}
            className="p-1.5 rounded-[3px] bg-white/8 border border-white/12 text-sky-400 md:hidden cursor-pointer"
            aria-label="Открыть панель инструментов"
          >
            {mobileRailOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <Link to="/" className="flex items-center gap-2 shrink-0 group">
            <span className="w-7 h-7 rounded-[3px] bg-gradient-to-br from-[#0ea5e9] to-[#0369a1] text-white flex items-center justify-center border border-sky-300/30 shadow-xs">
              <Compass className="w-4 h-4" />
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs sm:text-sm font-bold tracking-wide text-white whitespace-nowrap">
                СНАБ-ЭКСПЕРТ
              </span>
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-[2px] bg-sky-500/15 border border-sky-400/30 font-mono text-[10px] font-bold text-sky-300 tracking-wider">
                CAD
              </span>
            </div>
          </Link>

          <div className="hidden lg:flex items-center gap-2 pl-2 ml-1 border-l border-[#2c3647] font-mono text-[11px] text-slate-400 min-w-0">
            <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate text-slate-200">{activeNav?.code || '01'}_{activeTitle}</span>
          </div>

          {profile?.role === 'super_admin' && companies.length > 0 && (
            <div className="hidden md:flex items-center gap-1.5 ml-1 px-2 py-1 rounded-[3px] bg-[#212833] border border-[#323e51]">
              <Building2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                aria-label="Выбор компании"
                className="bg-transparent font-mono text-xs font-semibold text-slate-100 focus:outline-none cursor-pointer pr-4"
              >
                <option value="" className="bg-[#1b212a] text-white">
                  Все компании
                </option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#1b212a] text-white">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <OnlineBadge
            isOnline={isOnline}
            pendingCount={pendingCount}
            isSyncing={isSyncing}
            sync={sync}
            darkSurface
          />
          <ThemeSwitcher compact tone="dark-surface" />
          <NotificationBell compact tone="dark-surface" />
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-[3px] bg-white/8 border border-white/12 text-slate-200 hover:bg-sky-500/20 hover:border-sky-400/40 hover:text-white transition-colors cursor-pointer"
            title="Параметры"
            aria-label="Настройки"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-[3px] bg-white/8 border border-white/12 text-slate-300 hover:bg-rose-600/80 hover:border-rose-500 hover:text-white transition-colors cursor-pointer"
            title="Выход"
            aria-label="Выход"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main CAD Frame: Left Tool Rail + Right View Tabs & Modelspace */}
      <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
        {/* Mobile Tool Rail Overlay */}
        {mobileRailOpen && (
          <div
            className="fixed inset-0 bg-black/55 z-40 md:hidden"
            onClick={() => setMobileRailOpen(false)}
          />
        )}

        {/* Left Graphite CAD Tool Rail */}
        <aside
          aria-label="Панель инструментов CAD"
          className={cn(
            'fixed inset-y-0 left-0 z-50 w-56 md:w-[56px] md:relative md:translate-x-0 transform transition-transform duration-200 bg-[#1b212a] border-r border-[#2c3647] text-slate-300 flex flex-col justify-between shrink-0',
            mobileRailOpen ? 'translate-x-0' : '-translate-x-full'
          )}
        >
          <div className="py-2 flex flex-col gap-1 px-2 md:px-1.5 overflow-y-auto custom-scrollbar">
            <div className="px-2 py-1.5 text-[10px] font-mono uppercase tracking-widest text-slate-500 md:hidden">
              Инструменты
            </div>
            {navItems.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileRailOpen(false)}
                  title={`${item.code} · ${item.title}`}
                  className={cn(
                    'relative flex items-center md:justify-center gap-2.5 px-2.5 md:px-0 py-2.5 rounded-[3px] border transition-colors',
                    active
                      ? 'bg-[#0284c7]/22 border-sky-400/50 text-sky-300'
                      : 'border-transparent text-slate-400 hover:bg-white/6 hover:text-slate-100'
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1 bottom-1 w-[2px] bg-[#38bdf8]" aria-hidden="true" />
                  )}
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-medium truncate md:hidden">{item.title}</span>
                </Link>
              );
            })}
          </div>

          <div className="p-2 md:p-1.5 border-t border-[#2c3647] flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                setMobileRailOpen(false);
                onOpenSettings();
              }}
              title="Настройки"
              className="flex items-center md:justify-center gap-2.5 px-2.5 md:px-0 py-2 rounded-[3px] text-slate-400 hover:bg-white/6 hover:text-white transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span className="text-xs font-medium md:hidden">Настройки</span>
            </button>
          </div>
        </aside>

        {/* Right CAD Workspace Area */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Drawing File / View Tabs Strip */}
          <nav
            aria-label="Вкладки видов CAD"
            className={cn(
              'h-9 px-2 lg:px-4 border-b flex items-end gap-1 overflow-x-auto scrollbar-hide shrink-0',
              isDark
                ? 'bg-[#191f28] border-[#2c3647]'
                : 'bg-[#dde4ee] border-[#bcc7d6]'
            )}
          >
            {navItems.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn(
                    'relative flex items-center gap-1.5 px-3 h-8 text-xs font-semibold border-x border-t rounded-t-[3px] -mb-px transition-colors whitespace-nowrap shrink-0',
                    active
                      ? isDark
                        ? 'bg-[#12161d] text-sky-300 border-[#2e3847] border-t-2 border-t-[#38bdf8]'
                        : 'bg-[#edf1f6] text-[#0369a1] border-[#bcc7d6] border-t-2 border-t-[#0284c7]'
                      : isDark
                        ? 'bg-[#1e2530]/60 text-slate-400 border-transparent hover:bg-[#232b38] hover:text-slate-200'
                        : 'bg-[#cfd8e5]/65 text-slate-600 border-transparent hover:bg-[#e4eaf2] hover:text-slate-900'
                  )}
                >
                  <span className="font-mono text-[10px] opacity-65">{item.code}</span>
                  <span>{item.shortTitle}</span>
                </Link>
              );
            })}
          </nav>

          {/* Main Coordinate Grid Canvas */}
          <section className="flex-1 overflow-y-auto p-5 lg:p-8 scrollbar-hide theme-workspace">
            <Outlet />
          </section>

          {/* Bottom Precision CAD Status Bar */}
          <footer
            className={cn(
              'h-7 px-3 lg:px-5 border-t flex items-center justify-between gap-3 font-mono text-[10px] shrink-0 select-none',
              isDark
                ? 'bg-[#161b22] border-[#2a3342] text-slate-400'
                : 'bg-[#dde4ee] border-[#bcc7d6] text-slate-600'
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-sky-600 dark:text-sky-400 font-bold whitespace-nowrap">
                ВИД: {activeTitle.toUpperCase()}
              </span>
              <span className="hidden sm:inline opacity-45">|</span>
              <span className="hidden sm:inline whitespace-nowrap">СЕТКА 24px</span>
              <span className="hidden md:inline opacity-45">|</span>
              <span className="hidden md:inline whitespace-nowrap">М 1:100</span>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate max-w-[160px] text-slate-700 dark:text-slate-300 font-semibold">
                {profile?.fullName}
              </span>
              <span className="opacity-45">|</span>
              <span className="whitespace-nowrap">{roleLabel}</span>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. CONCRETE SHELL («Монолит» — Cool Architectural Gray Concrete + Compact Steel Rail)
   ============================================================================ */
export function ConcreteShell({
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="relative flex h-screen w-screen overflow-hidden theme-canvas">
      <ThemeBackdrop uiTheme={uiTheme} isDark={isDark} />

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Compact Forged-Steel Left Navigation Rail (106px desktop, drawer on mobile) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 lg:w-[106px] lg:relative lg:translate-x-0 transform transition-transform duration-200 flex flex-col border-r-2 border-[#333f4c] bg-[#1e252d] text-slate-200 shrink-0',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Top Brand Monolith Tile */}
        <div className="h-16 border-b-2 border-[#313c48] flex items-center justify-between lg:justify-center px-4 lg:px-2 shrink-0">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center lg:flex-col gap-2.5 lg:gap-1 text-white"
            title="Снаб-Эксперт"
          >
            <span className="w-9 h-9 rounded-[4px] bg-[#3f5264] border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#0f1419] flex items-center justify-center">
              <Package className="w-5 h-5 text-white" />
            </span>
            <span className="theme-display-heading text-sm lg:text-[9px] font-bold tracking-widest uppercase text-slate-100">
              СНАБ
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white lg:hidden cursor-pointer"
            aria-label="Закрыть меню"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stacked Forged-Steel Nav Tiles */}
        <nav className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[#2a3440]">
          {navItems.map((item) => {
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => setMobileMenuOpen(false)}
                title={item.title}
                className={cn(
                  'relative flex lg:flex-col items-center lg:justify-center gap-3 lg:gap-1.5 px-4 lg:px-1.5 py-3.5 transition-colors',
                  active
                    ? 'bg-[#334454] text-white'
                    : 'text-slate-400 hover:bg-white/6 hover:text-slate-100'
                )}
              >
                {active && (
                  <span className="absolute left-0 inset-y-0 w-1 bg-[#8fb1cf]" aria-hidden="true" />
                )}
                <item.icon className="w-5 h-5 shrink-0" />
                <span className="text-xs lg:text-[9px] font-bold uppercase tracking-normal lg:w-full lg:text-center leading-tight truncate">
                  {item.shortTitle}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Steel Rail User & Logout */}
        <div className="border-t-2 border-[#313c48] p-3 lg:p-2 flex lg:flex-col items-center justify-between gap-2 shrink-0 bg-[#171d24]">
          <div className="flex items-center lg:flex-col gap-2 min-w-0">
            <span className="w-8 h-8 rounded-[4px] bg-[#29333e] border border-white/15 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-slate-300" />
            </span>
            <div className="lg:hidden min-w-0">
              <div className="text-xs font-bold text-white truncate">{profile?.fullName}</div>
              <div className="text-[10px] text-slate-400 truncate">{roleLabel}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Выход"
            aria-label="Выход"
            className="p-2 lg:w-full rounded-[4px] border border-white/12 bg-white/5 text-slate-300 hover:bg-rose-600/20 hover:text-rose-300 hover:border-rose-500/40 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-xs font-semibold lg:hidden">Выход</span>
          </button>
        </div>
      </aside>

      {/* Architectural Cool-Steel Beam Header + Concrete Workspace */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="relative z-40 h-16 px-4 lg:px-8 border-b-2 border-[#b5bfca] dark:border-[#333e4b] theme-header flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 border-2 border-[#9eabb9] dark:border-[#3f4b59] rounded-[4px] text-slate-700 dark:text-slate-200 lg:hidden cursor-pointer"
              aria-label="Открыть меню"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 min-w-0">
              <span className="hidden sm:block w-1.5 h-8 bg-[#324150] dark:bg-[#7693af]" aria-hidden="true" />
              <div className="min-w-0">
                <h1 className="theme-display-heading text-lg sm:text-xl font-bold tracking-wider text-slate-900 dark:text-white truncate">
                  {activeTitle}
                </h1>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                  {profile?.fullName} · {roleLabel}
                </p>
              </div>
            </div>

            {profile?.role === 'super_admin' && companies.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 ml-2 px-2.5 py-1 border-2 border-[#b4bfcb] dark:border-[#3c4856] bg-white/80 dark:bg-[#171d24] rounded-[4px]">
                <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  aria-label="Выбор компании"
                  className="bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none cursor-pointer pr-4"
                >
                  <option value="" className="bg-white dark:bg-[#1d242c]">
                    Все компании
                  </option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id} className="bg-white dark:bg-[#1d242c]">
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <OnlineBadge
              isOnline={isOnline}
              pendingCount={pendingCount}
              isSyncing={isSyncing}
              sync={sync}
            />
            <ThemeSwitcher />
            <NotificationBell />
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-2 theme-control-btn border-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              title="Настройки"
              aria-label="Настройки"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        <section className="relative z-10 flex-1 overflow-y-auto p-5 lg:p-8 scrollbar-hide theme-workspace">
          <Outlet />
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
   3. SITE SHELL («Объект» — Sleek Dark-Metal Industrial Command Console)
   ============================================================================ */
export function SiteShell({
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="relative flex flex-col h-screen w-screen overflow-hidden theme-canvas">
      <ThemeBackdrop uiTheme={uiTheme} isDark={isDark} />

      {/* Top Industrial Dark-Metal Command Deck */}
      <header className="relative z-40 bg-[#15181e] text-white border-b border-[#2c323e] shadow-xl shrink-0">
        {/* Crisp 3px Industrial Hazard Accent Line */}
        <div className="h-[3px] w-full preview-site-stripe" aria-hidden="true" />

        {/* Upper Command Row */}
        <div className="h-14 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="p-2 rounded-md bg-white/8 border border-white/14 text-amber-400 lg:hidden cursor-pointer"
              aria-label="Открыть разделы"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <span className="w-9 h-9 rounded-md bg-gradient-to-b from-[#fbbf24] to-[#d97706] text-[#141619] border border-amber-300/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_6px_rgba(245,158,11,0.35)] flex items-center justify-center">
                <HardHat className="w-5 h-5 stroke-[2.2]" />
              </span>
              <div className="leading-tight">
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap">
                    СНАБ-ЭКСПЕРТ
                  </span>
                  <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-[3px] bg-amber-500/15 border border-amber-400/35 text-[9px] font-extrabold uppercase tracking-widest text-amber-300">
                    ОБЪЕКТ
                  </span>
                </div>
                <div className="text-[11px] font-medium text-slate-400 hidden sm:block whitespace-nowrap">
                  {activeTitle}
                </div>
              </div>
            </Link>

            {profile?.role === 'super_admin' && companies.length > 0 && (
              <div className="hidden md:flex items-center gap-1.5 ml-1 px-2.5 py-1 rounded-md bg-[#1f242d] border border-white/12">
                <Building2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  aria-label="Выбор компании"
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer pr-4"
                >
                  <option value="" className="bg-[#1b1f27] text-white">
                    Все компании
                  </option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#1b1f27] text-white">
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Right Controls on Brushed-Metal Surface */}
          <div className="flex items-center gap-2 shrink-0">
            <OnlineBadge
              isOnline={isOnline}
              pendingCount={pendingCount}
              isSyncing={isSyncing}
              sync={sync}
              darkSurface
            />
            <ThemeSwitcher compact tone="dark-surface" />
            <NotificationBell compact tone="dark-surface" />
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-md bg-white/8 border border-white/12 text-slate-200 hover:bg-white/16 hover:text-white transition-colors cursor-pointer"
              title="Настройки"
              aria-label="Настройки"
            >
              <Settings className="w-4 h-4" />
            </button>

            <div className="hidden xl:flex items-center gap-2 pl-2.5 ml-1 border-l border-white/12">
              <div className="text-right leading-tight">
                <div className="text-xs font-bold text-white max-w-[130px] truncate">
                  {profile?.fullName}
                </div>
                <div className="text-[10px] text-amber-400/90 font-semibold">{roleLabel}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="p-1.5 rounded-md bg-white/8 border border-white/12 text-slate-200 hover:bg-rose-600 hover:border-rose-500 hover:text-white transition-colors cursor-pointer"
              title="Выход"
              aria-label="Выход"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Lower Recessed Industrial Control Track with Precision Tactile Switches */}
        <nav
          aria-label="Навигация пульта"
          className={cn(
            'border-t border-white/8 bg-[#101318] px-4 lg:px-6 py-2',
            mobileNavOpen ? 'block' : 'hidden lg:block'
          )}
        >
          <div className="inline-flex flex-wrap lg:flex-nowrap items-center gap-1.5 p-1 rounded-lg bg-[#191d25] border border-white/8 max-w-full overflow-x-auto scrollbar-hide">
            {navItems.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={cn(
                    'flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-bold tracking-wide border transition-all whitespace-nowrap shrink-0',
                    active
                      ? 'bg-gradient-to-b from-[#fbbf24] to-[#e07b0a] text-[#111317] border-amber-300/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_2px_8px_rgba(245,158,11,0.3)]'
                      : 'bg-[#222732] text-slate-300 border-white/8 hover:bg-[#2b313f] hover:text-white'
                  )}
                >
                  <item.icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.shortTitle}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main High-Craft Industrial Workspace */}
      <section className="relative z-10 flex-1 overflow-y-auto p-5 lg:p-8 scrollbar-hide theme-workspace">
        <Outlet />
      </section>
    </div>
  );
}
