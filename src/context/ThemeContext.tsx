import React, { createContext, useContext, useEffect, useState } from 'react';

export type ColorScheme = 'slate' | 'indigo' | 'emerald' | 'rose' | 'amber' | 'violet';

export type UiTheme =
  | 'standard'
  | 'blueprint'
  | 'concrete'
  | 'site'
  | 'macos-light'
  | 'macos-dark'
  | 'windows-fluent';

export type ThemeGroup = 'standard' | 'construction' | 'os';

export interface ThemePreviewPalette {
  canvas: string;
  sidebar: string;
  card: string;
  border: string;
  button: string;
  buttonText: string;
  accent: string;
  text: string;
}

export interface UiThemeMeta {
  id: UiTheme;
  name: string;
  nameEn: string;
  shortName: string;
  shortNameEn: string;
  group: ThemeGroup;
  description: string;
  descriptionEn: string;
  preferredDark?: boolean;
  pattern: 'none' | 'blueprint' | 'concrete' | 'site' | 'macos' | 'windows';
  radiusClass: string;
  preview: {
    light: ThemePreviewPalette;
    dark: ThemePreviewPalette;
  };
}

export interface ColorSchemeMeta {
  id: ColorScheme;
  name: string;
  nameEn: string;
  swatchClass: string;
  hex: string;
}

export const COLOR_SCHEMES: ColorSchemeMeta[] = [
  { id: 'slate', name: 'Стандарт', nameEn: 'Slate', swatchClass: 'bg-slate-900', hex: '#0f172a' },
  { id: 'indigo', name: 'Синий', nameEn: 'Blue', swatchClass: 'bg-indigo-600', hex: '#4f46e5' },
  { id: 'emerald', name: 'Зеленый', nameEn: 'Green', swatchClass: 'bg-emerald-600', hex: '#059669' },
  { id: 'rose', name: 'Розовый', nameEn: 'Rose', swatchClass: 'bg-rose-600', hex: '#e11d48' },
  { id: 'amber', name: 'Оранжевый', nameEn: 'Amber', swatchClass: 'bg-amber-600', hex: '#d97706' },
  { id: 'violet', name: 'Фиолетовый', nameEn: 'Violet', swatchClass: 'bg-violet-600', hex: '#7c3aed' },
];

export const UI_THEMES: UiThemeMeta[] = [
  {
    id: 'standard',
    name: 'Стандартная',
    nameEn: 'Standard',
    shortName: 'Стандартная',
    shortNameEn: 'Standard',
    group: 'standard',
    description: 'Классическая тема системы с выбором 1 из 6 акцентных цветов',
    descriptionEn: 'Classic workspace layout with 6 selectable accent colors',
    pattern: 'none',
    radiusClass: 'rounded-lg',
    preview: {
      light: {
        canvas: '#f8fafc',
        sidebar: '#ffffff',
        card: '#ffffff',
        border: '#e2e8f0',
        button: '#0f172a',
        buttonText: '#ffffff',
        accent: '#334155',
        text: '#0f172a',
      },
      dark: {
        canvas: '#020617',
        sidebar: '#0f172a',
        card: '#0f172a',
        border: '#1e293b',
        button: '#334155',
        buttonText: '#ffffff',
        accent: '#64748b',
        text: '#f8fafc',
      },
    },
  },
  {
    id: 'blueprint',
    name: 'CAD',
    nameEn: 'CAD',
    shortName: 'CAD',
    shortNameEn: 'CAD',
    group: 'construction',
    description: 'Профессиональный интерфейс в духе AutoCAD и Revit: графитовая панель инструментов и координатная сетка',
    descriptionEn: 'AutoCAD & Revit inspired engineering studio with graphite tool rail and coordinate grid',
    pattern: 'blueprint',
    radiusClass: 'rounded',
    preview: {
      light: {
        canvas: '#eef2f6',
        sidebar: '#1b2028',
        card: '#ffffff',
        border: '#cbd5e1',
        button: '#0284c7',
        buttonText: '#ffffff',
        accent: '#0ea5e9',
        text: '#0f172a',
      },
      dark: {
        canvas: '#13171e',
        sidebar: '#191e26',
        card: '#1c222b',
        border: '#2c3543',
        button: '#0284c7',
        buttonText: '#ffffff',
        accent: '#38bdf8',
        text: '#e6edf7',
      },
    },
  },
  {
    id: 'concrete',
    name: 'Монолит',
    nameEn: 'Monolith',
    shortName: 'Монолит',
    shortNameEn: 'Monolith',
    group: 'construction',
    description: 'Холодный серый архитектурный бетон, компактная стальная колонка и рельефные кнопки',
    descriptionEn: 'Cool gray architectural concrete with compact forged-steel sidebar and tactile buttons',
    pattern: 'concrete',
    radiusClass: 'rounded-md',
    preview: {
      light: {
        canvas: '#d7dce2',
        sidebar: '#20262d',
        card: '#f5f7f9',
        border: '#bcc4ce',
        button: '#2c3844',
        buttonText: '#ffffff',
        accent: '#465869',
        text: '#1b2229',
      },
      dark: {
        canvas: '#13171c',
        sidebar: '#171c22',
        card: '#1d232b',
        border: '#343f4c',
        button: '#43586d',
        buttonText: '#ffffff',
        accent: '#7d98b3',
        text: '#eceff3',
      },
    },
  },
  {
    id: 'site',
    name: 'Объект',
    nameEn: 'Site',
    shortName: 'Объект',
    shortNameEn: 'Site',
    group: 'construction',
    description: 'Стильный индустриальный пульт из темного металла с сигнальной полосой и янтарными переключателями',
    descriptionEn: 'Dark-metal industrial command deck with hazard accent stripe and safety-amber switches',
    pattern: 'site',
    radiusClass: 'rounded-md',
    preview: {
      light: {
        canvas: '#e9ecf0',
        sidebar: '#16191f',
        card: '#ffffff',
        border: '#cfd5de',
        button: '#c2590a',
        buttonText: '#ffffff',
        accent: '#f59e0b',
        text: '#16191f',
      },
      dark: {
        canvas: '#111317',
        sidebar: '#16191f',
        card: '#1c2027',
        border: '#313744',
        button: '#d97706',
        buttonText: '#ffffff',
        accent: '#f59e0b',
        text: '#f5f5f4',
      },
    },
  },
  {
    id: 'macos-light',
    name: 'Эйр',
    nameEn: 'Air',
    shortName: 'Эйр',
    shortNameEn: 'Air',
    group: 'os',
    description: 'Светлый рабочий стол с верхним баром, плавающим стеклянным окном, обоями и нижним Dock',
    descriptionEn: 'Light glass desktop with top menu bar, floating window, wallpaper, and bottom Dock',
    preferredDark: false,
    pattern: 'macos',
    radiusClass: 'rounded-xl',
    preview: {
      light: {
        canvas: '#f4f5f7',
        sidebar: '#eceef2',
        card: '#ffffff',
        border: '#dcdfe6',
        button: '#007aff',
        buttonText: '#ffffff',
        accent: '#007aff',
        text: '#1d1d1f',
      },
      dark: {
        canvas: '#1d1d1f',
        sidebar: '#26262a',
        card: '#2c2c30',
        border: '#3d3d42',
        button: '#0a84ff',
        buttonText: '#ffffff',
        accent: '#0a84ff',
        text: '#f5f5f7',
      },
    },
  },
  {
    id: 'macos-dark',
    name: 'Про',
    nameEn: 'Pro',
    shortName: 'Про',
    shortNameEn: 'Pro',
    group: 'os',
    description: 'Темный студийный рабочий стол с верхним баром, дымчатым стеклом и нижним Dock',
    descriptionEn: 'Dark studio desktop with smoked glass floating window, top bar, and bottom Dock',
    preferredDark: true,
    pattern: 'macos',
    radiusClass: 'rounded-xl',
    preview: {
      light: {
        canvas: '#eceef2',
        sidebar: '#e4e7ee',
        card: '#fafbfd',
        border: '#d5dae3',
        button: '#4656e5',
        buttonText: '#ffffff',
        accent: '#4656e5',
        text: '#1c1c1e',
      },
      dark: {
        canvas: '#161618',
        sidebar: '#1c1c1f',
        card: '#242427',
        border: '#35353a',
        button: '#4b57e8',
        buttonText: '#ffffff',
        accent: '#707cf7',
        text: '#f2f2f7',
      },
    },
  },
  {
    id: 'windows-fluent',
    name: 'Флюент',
    nameEn: 'Fluent',
    shortName: 'Флюент',
    shortNameEn: 'Fluent',
    group: 'os',
    description: 'Полупрозрачное окно поверх абстрактных 3D-волн из синего и бирюзового стекла и нижняя панель задач',
    descriptionEn: 'Translucent acrylic window over 3D blue-turquoise glass waves with centered bottom taskbar',
    pattern: 'windows',
    radiusClass: 'rounded-md',
    preview: {
      light: {
        canvas: '#f3f3f3',
        sidebar: '#efefef',
        card: '#ffffff',
        border: '#e1e1e1',
        button: '#0067c0',
        buttonText: '#ffffff',
        accent: '#0067c0',
        text: '#1a1a1a',
      },
      dark: {
        canvas: '#202020',
        sidebar: '#1c1c1c',
        card: '#2b2b2b',
        border: '#3a3a3a',
        button: '#0078d4',
        buttonText: '#ffffff',
        accent: '#4cc2ff',
        text: '#f3f3f3',
      },
    },
  },
];

const VALID_COLOR_SCHEMES = new Set<ColorScheme>(COLOR_SCHEMES.map((s) => s.id));
const VALID_UI_THEMES = new Set<UiTheme>(UI_THEMES.map((t) => t.id));

function readInitialDark(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = localStorage.getItem('dark-mode');
  if (saved === 'true') return true;
  if (saved === 'false') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readInitialColorScheme(): ColorScheme {
  if (typeof window === 'undefined') return 'slate';
  const saved = localStorage.getItem('color-scheme') as ColorScheme | null;
  return saved && VALID_COLOR_SCHEMES.has(saved) ? saved : 'slate';
}

function readInitialUiTheme(): UiTheme {
  if (typeof window === 'undefined') return 'standard';
  const saved = localStorage.getItem('ui-theme') as UiTheme | null;
  return saved && VALID_UI_THEMES.has(saved) ? saved : 'standard';
}

// Synchronously apply persisted theme attributes before initial paint to prevent FOUC
if (typeof document !== 'undefined') {
  const root = document.documentElement;
  root.classList.toggle('dark', readInitialDark());
  root.setAttribute('data-theme', readInitialColorScheme());
  root.setAttribute('data-ui-theme', readInitialUiTheme());
}

interface ThemeContextType {
  isDark: boolean;
  setIsDark: (dark: boolean) => void;
  toggleDark: () => void;
  colorScheme: ColorScheme;
  setColorScheme: (scheme: ColorScheme) => void;
  uiTheme: UiTheme;
  setUiTheme: (theme: UiTheme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDarkState] = useState<boolean>(readInitialDark);
  const [colorScheme, setColorSchemeState] = useState<ColorScheme>(readInitialColorScheme);
  const [uiTheme, setUiThemeState] = useState<UiTheme>(readInitialUiTheme);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.toggle('dark', isDark);
    localStorage.setItem('dark-mode', isDark.toString());
  }, [isDark]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.setAttribute('data-theme', colorScheme);
    localStorage.setItem('color-scheme', colorScheme);
  }, [colorScheme]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.setAttribute('data-ui-theme', uiTheme);
    localStorage.setItem('ui-theme', uiTheme);
  }, [uiTheme]);

  const setIsDark = (dark: boolean) => {
    setIsDarkState(dark);
  };

  const toggleDark = () => {
    setIsDarkState((prev) => !prev);
  };

  const setColorScheme = (scheme: ColorScheme) => {
    if (!VALID_COLOR_SCHEMES.has(scheme)) return;
    setColorSchemeState(scheme);
    if (uiTheme !== 'standard') {
      setUiThemeState('standard');
    }
  };

  const setUiTheme = (theme: UiTheme) => {
    if (!VALID_UI_THEMES.has(theme)) return;
    setUiThemeState(theme);
    const meta = UI_THEMES.find((t) => t.id === theme);
    if (meta && typeof meta.preferredDark === 'boolean') {
      setIsDarkState(meta.preferredDark);
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        isDark,
        setIsDark,
        toggleDark,
        colorScheme,
        setColorScheme,
        uiTheme,
        setUiTheme,
      }}
    >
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
