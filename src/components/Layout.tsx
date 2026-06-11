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
  X,
  Truck,
  Building2,
  Activity,
  Wifi,
  WifiOff,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { auth } from '../lib/firebase';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import NotificationBell from './NotificationBell';
import ThemeSwitcher from './ThemeSwitcher';
import SettingsModal from './SettingsModal';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export default function Layout() {
  const { profile, selectedCompanyId, setSelectedCompanyId, companies } = useAuth();
  const { isOnline, pendingCount, isSyncing, sync } = useOnlineStatus();
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    // Clear all cached database objects from localStorage to prevent PII/sensitive data leaks
    Object.keys(localStorage).forEach(key => {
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

  const navItems = [
    { title: 'Дашборд', icon: LayoutDashboard, href: '/' },
    { title: 'Заявки', icon: FileText, href: '/requests' },
    { title: 'Аналитика', icon: BarChart3, href: '/analytics' },
    { title: 'Объекты', icon: Package, href: '/projects' },
    { title: 'Поставщики', icon: Truck, href: '/suppliers' },
    { title: 'Компании', icon: Building2, href: '/companies' },
    ...(profile?.role === 'super_admin' ? [
      { title: 'Тесты / Диагностика', icon: Activity, href: '/diagnostics' }
    ] : []),
    ...((profile?.role === 'admin' || profile?.role === 'super_admin') ? [
      { title: 'Пользователи', icon: Users, href: '/users' }
    ] : []),
  ];

  const roleLabels: any = {
    super_admin: 'Супер Админ',
    admin: 'Администратор',
    employee: 'Сотрудник'
  };

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden transition-colors">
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

      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-50 transform transition-transform lg:relative lg:translate-x-0",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex flex-col h-full">
          <div className="p-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-primary-900 rounded-lg flex items-center justify-center">
              <Package className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Снаб-Эксперт</h1>
          </div>

          <nav className="flex-1 px-4 space-y-1">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href || (item.href !== '/' && location.pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-lg transition-all group",
                    isActive 
                      ? "bg-primary-900 text-white shadow-lg shadow-primary-900/20" 
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <item.icon className={cn("w-5 h-5", isActive ? "text-white" : "text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white")} />
                  <span className="font-medium">{item.title}</span>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 px-3 py-2">
              <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <Users className="w-5 h-5 text-slate-500 dark:text-slate-400" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{profile?.fullName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-500 truncate">{roleLabels[profile?.role || ''] || profile?.role}</p>
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="mt-4 w-full flex items-center gap-3 px-3 py-2 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
            >
              <LogOut className="w-5 h-5" />
              <span className="font-medium">Выход</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-6 lg:px-10 flex-shrink-0">
          <button 
            onClick={() => setSidebarOpen(true)}
            className="p-2 -ml-2 text-slate-600 dark:text-slate-400 lg:hidden"
          >
            <Menu className="w-6 h-6" />
          </button>
          
          <div className="flex-1 flex items-center pl-4 lg:pl-6">
            {profile?.role === 'super_admin' && companies.length > 0 && (
              <div className="flex items-center gap-2 max-w-xs md:max-w-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest hidden md:inline shrink-0">Компания:</span>
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-white text-xs font-bold leading-none focus:outline-none focus:ring-0 cursor-pointer border-0 p-0 pr-6"
                >
                  <option value="" className="bg-white dark:bg-slate-900 font-bold">
                    Все компании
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
          
          <div className="flex items-center gap-3">
            {/* Offline/Online Status Widget */}
            <div className="flex items-center gap-2">
              {isOnline ? (
                pendingCount > 0 ? (
                  <button
                    onClick={() => sync()}
                    disabled={isSyncing}
                    className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs font-bold hover:shadow-xs transition-all animate-pulse cursor-pointer"
                    title="Есть офлайн-данные. Нажмите для синхронизации с базой."
                  >
                    <RefreshCw className={cn("w-3.5 h-3.5", isSyncing && "animate-spin")} />
                    <span>Офлайн-черновики: {pendingCount}</span>
                  </button>
                ) : (
                  <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/15 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/20 rounded-xl text-xs font-semibold">
                    <Wifi className="w-3.5 h-3.5" />
                    <span>В сети</span>
                  </div>
                )
              ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-250 dark:border-rose-900/30 rounded-xl text-xs font-bold">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Офлайн-режим (Local-first)</span>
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
              onClick={() => setSettingsOpen(true)}
              className="p-2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:shadow-md"
              title="Настройки"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        <section className="flex-1 overflow-y-auto p-6 lg:p-10 scrollbar-hide dark:bg-slate-950">
          <Outlet />
        </section>
      </main>

      <SettingsModal isOpen={isSettingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
