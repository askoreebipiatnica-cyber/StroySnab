import { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  Users,
  Truck,
  Building2,
  Activity,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { auth } from '../lib/localClient';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import NotificationBell from './NotificationBell';
import ThemeSwitcher from './ThemeSwitcher';
import SettingsModal from './SettingsModal';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import MacOsShell from './shells/MacOsShell';
import WindowsShell from './shells/WindowsShell';
import { BlueprintShell, ConcreteShell, SiteShell } from './shells/ConstructionShells';
import type { ShellNavItem, ShellProps } from './shells/types';

export default function Layout() {
  const { profile, selectedCompanyId, setSelectedCompanyId, companies } = useAuth();
  const { isOnline, pendingCount, isSyncing, sync } = useOnlineStatus();
  const { uiTheme, isDark } = useTheme();
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    // Clear all cached database objects from localStorage to prevent PII/sensitive data leaks
    Object.keys(localStorage).forEach((key) => {
      if (
        key.startsWith('projects_') ||
        key.startsWith('requests_') ||
        key.startsWith('users_') ||
        key.startsWith('stats_') ||
        key.startsWith('pending_') ||
        key === 'super_admin_selected_company'
      ) {
        localStorage.removeItem(key);
      }
    });
    auth.signOut().then(() => navigate('/login'));
  };

  const navItems: ShellNavItem[] = [
    {
      title: isEn ? 'Dashboard' : 'Дашборд',
      shortTitle: isEn ? 'Dashboard' : 'Дашборд',
      code: '01',
      icon: LayoutDashboard,
      href: '/',
    },
    {
      title: isEn ? 'Requests' : 'Заявки',
      shortTitle: isEn ? 'Requests' : 'Заявки',
      code: '02',
      icon: FileText,
      href: '/requests',
    },
    {
      title: isEn ? 'Analytics' : 'Аналитика',
      shortTitle: isEn ? 'Analytics' : 'Аналитика',
      code: '03',
      icon: BarChart3,
      href: '/analytics',
    },
    {
      title: isEn ? 'Projects' : 'Объекты',
      shortTitle: isEn ? 'Projects' : 'Объекты',
      code: '04',
      icon: Package,
      href: '/projects',
    },
    {
      title: isEn ? 'Suppliers' : 'Поставщики',
      shortTitle: isEn ? 'Suppliers' : 'Поставщики',
      code: '05',
      icon: Truck,
      href: '/suppliers',
    },
    {
      title: isEn ? 'Companies' : 'Компании',
      shortTitle: isEn ? 'Companies' : 'Компании',
      code: '06',
      icon: Building2,
      href: '/companies',
    },
    ...(profile?.role === 'super_admin'
      ? [
          {
            title: isEn ? 'Tests / Diagnostics' : 'Тесты / Диагностика',
            shortTitle: isEn ? 'Diagnostics' : 'Диагностика',
            code: '07',
            icon: Activity,
            href: '/diagnostics',
          },
        ]
      : []),
    ...(profile?.role === 'admin' || profile?.role === 'super_admin'
      ? [
          {
            title: isEn ? 'Employees' : 'Сотрудники',
            shortTitle: isEn ? 'Employees' : 'Сотрудники',
            code: profile?.role === 'super_admin' ? '08' : '07',
            icon: Users,
            href: '/users',
          },
        ]
      : []),
  ];

  const roleLabels: Record<string, string> = {
    super_admin: isEn ? 'Super Admin' : 'Супер Админ',
    admin: isEn ? 'Administrator' : 'Администратор',
    employee: isEn ? 'Employee' : 'Сотрудник',
  };

  const roleLabel = roleLabels[profile?.role || ''] || profile?.role || '';

  const activeNavItem =
    navItems.find(
      (item) =>
        location.pathname === item.href ||
        (item.href !== '/' && location.pathname.startsWith(item.href))
    ) || navItems[0];

  const shellProps: ShellProps = {
    uiTheme,
    isDark,
    navItems,
    pathname: location.pathname,
    activeTitle: activeNavItem?.title || (isEn ? 'Dashboard' : 'Дашборд'),
    profile,
    roleLabel,
    companies,
    selectedCompanyId,
    setSelectedCompanyId,
    isOnline,
    pendingCount,
    isSyncing,
    sync,
    onLogout: handleLogout,
    onOpenSettings: () => setSettingsOpen(true),
  };

  const renderShell = () => {
    if (uiTheme === 'macos-light' || uiTheme === 'macos-dark') {
      return <MacOsShell {...shellProps} />;
    }
    if (uiTheme === 'windows-fluent') {
      return <WindowsShell {...shellProps} />;
    }
    if (uiTheme === 'blueprint') {
      return <BlueprintShell {...shellProps} />;
    }
    if (uiTheme === 'concrete') {
      return <ConcreteShell {...shellProps} />;
    }
    if (uiTheme === 'site') {
      return <SiteShell {...shellProps} />;
    }

    // Preserved Standard Theme Shell with 6 Accent Colors
    return (
      <div className="flex h-screen theme-canvas overflow-hidden">
        {/* Mobile Sidebar Overlay */}
        <AnimatePresence>
          {isSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            />
          )}
        </AnimatePresence>

        {/* Standard Left Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 w-64 theme-sidebar border-r z-50 transform transition-transform lg:relative lg:translate-x-0',
            isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          )}
        >
          <div className="flex flex-col h-full">
            <div className="px-6 py-6 flex items-center gap-3">
              <div className="w-8 h-8 theme-btn-primary flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-white" />
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
                {isEn ? 'Snab-Expert' : 'Снаб-Эксперт'}
              </h1>
            </div>

            <nav className="flex-1 px-4 space-y-1 overflow-y-auto custom-scrollbar">
              {navItems.map((item) => {
                const isActive =
                  location.pathname === item.href ||
                  (item.href !== '/' && location.pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={cn(
                      'theme-nav-item flex items-center gap-3 px-3 py-2 transition-all group',
                      isActive
                        ? 'theme-nav-active font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    )}
                  >
                    <item.icon
                      className={cn(
                        'w-5 h-5 shrink-0',
                        isActive
                          ? 'text-current'
                          : 'text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
                      )}
                    />
                    <span className="font-medium truncate">{item.title}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[var(--ui-sidebar-border)]">
              <div className="flex items-center gap-3 px-3 py-2">
                <div className="w-10 h-10 rounded-full theme-surface-subtle border flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5 text-slate-500 dark:text-slate-400" />
                </div>
                <div className="flex-1 overflow-hidden">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {profile?.fullName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {roleLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-4 w-full flex items-center gap-3 px-3 py-2 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 theme-nav-item transition-colors cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
                <span className="font-medium">{isEn ? 'Sign Out' : 'Выход'}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <header className="relative z-40 h-16 theme-header border-b flex items-center justify-between px-6 lg:px-10 flex-shrink-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-2 -ml-2 text-slate-600 dark:text-slate-400 lg:hidden cursor-pointer"
              aria-label={isEn ? 'Open menu' : 'Открыть меню'}
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="flex-1 flex items-center pl-4 lg:pl-6">
              {profile?.role === 'super_admin' && companies.length > 0 && (
                <div className="flex items-center gap-2 max-w-xs md:max-w-md theme-surface-subtle border rounded-xl px-2.5 py-1">
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest hidden md:inline shrink-0">
                    {isEn ? 'Company:' : 'Компания:'}
                  </span>
                  <select
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(e.target.value)}
                    className="bg-transparent text-slate-900 dark:text-white text-xs font-bold leading-none focus:outline-none focus:ring-0 cursor-pointer border-0 p-0 pr-6"
                  >
                    <option value="" className="bg-white dark:bg-slate-900 font-bold">
                      {isEn ? 'All Companies' : 'Все компании'}
                    </option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id} className="bg-white dark:bg-slate-900">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2">
                {isOnline ? (
                  pendingCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => sync()}
                      disabled={isSyncing}
                      className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs font-bold hover:shadow-xs transition-all cursor-pointer"
                      title={
                        isEn
                          ? 'Offline drafts waiting. Click to sync with database.'
                          : 'Есть офлайн-данные. Нажмите для синхронизации с базой.'
                      }
                    >
                      <RefreshCw className={cn('w-3.5 h-3.5', isSyncing && 'animate-spin')} />
                      <span>
                        {isEn ? `Offline drafts: ${pendingCount}` : `Офлайн-черновики: ${pendingCount}`}
                      </span>
                    </button>
                  ) : (
                    <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/15 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/20 rounded-xl text-xs font-semibold whitespace-nowrap">
                      <Wifi className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Online' : 'В сети'}</span>
                    </div>
                  )
                ) : (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-250 dark:border-rose-900/30 rounded-xl text-xs font-bold whitespace-nowrap">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Offline Mode' : 'Офлайн-режим'}</span>
                    {pendingCount > 0 && (
                      <span className="bg-rose-600 text-white rounded-full px-1.5 py-0.5 text-[9px] font-black leading-none ml-0.5">
                        {pendingCount}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <ThemeSwitcher />
              <NotificationBell />
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors theme-control-btn border hover:shadow-sm cursor-pointer"
                title={isEn ? 'Settings' : 'Настройки'}
                aria-label={isEn ? 'Settings' : 'Настройки'}
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </header>

          <section className="relative z-10 flex-1 overflow-y-auto p-6 lg:p-10 scrollbar-hide theme-workspace">
            <Outlet />
          </section>
        </main>
      </div>
    );
  };

  return (
    <>
      {renderShell()}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
