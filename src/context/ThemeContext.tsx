import React, { createContext, useContext, useEffect, useState } from 'react';

export type ColorScheme = 'slate' | 'indigo' | 'emerald' | 'rose' | 'amber' | 'violet';

interface ThemeContextType {
  isDark: boolean;
  toggleDark: () => void;
  colorScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('dark-mode') === 'true' || 
             (!localStorage.getItem('dark-mode') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });

  const [colorScheme, setColorScheme] = useState<ColorScheme>(() => {
    return (localStorage.getItem('color-scheme') as ColorScheme) || 'slate';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    console.log('Switching dark mode:', isDark);
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('dark-mode', isDark.toString());
  }, [isDark]);

  useEffect(() => {
    const root = window.document.documentElement;
    console.log('Switching color scheme:', colorScheme);
    root.setAttribute('data-theme', colorScheme);
    localStorage.setItem('color-scheme', colorScheme);
  }, [colorScheme]);

  const toggleDark = () => setIsDark(!isDark);

  return (
    <ThemeContext.Provider value={{ isDark, toggleDark, colorScheme, setColorScheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
