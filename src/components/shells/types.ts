import type { LucideIcon } from 'lucide-react';
import type { UserProfile } from '../../hooks/useAuth';
import type { UiTheme } from '../../context/ThemeContext';

export interface ShellNavItem {
  title: string;
  shortTitle: string;
  code: string;
  icon: LucideIcon;
  href: string;
}

export interface ShellCompanyOption {
  id: string;
  name: string;
}

export interface ShellProps {
  uiTheme: UiTheme;
  isDark: boolean;
  navItems: ShellNavItem[];
  pathname: string;
  activeTitle: string;
  profile: UserProfile | null;
  roleLabel: string;
  companies: ShellCompanyOption[];
  selectedCompanyId: string;
  setSelectedCompanyId: (id: string) => void;
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  sync: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
}
