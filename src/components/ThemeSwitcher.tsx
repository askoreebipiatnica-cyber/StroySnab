import React, { useEffect } from 'react';
import {
  useTheme,
  COLOR_SCHEMES,
  UI_THEMES,
} from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { Sun, Moon, Palette, Check } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import ThemePreviewMini from './ThemePreviewMini';

interface ThemeSwitcherProps {
  popoverDirection?: 'down' | 'up';
  compact?: boolean;
  tone?: 'auto' | 'dark-surface';
}

export default function ThemeSwitcher({
  popoverDirection = 'down',
  compact = false,
  tone = 'auto',
}: ThemeSwitcherProps) {
  const { isDark, toggleDark, colorScheme, setColorScheme, uiTheme, setUiTheme } = useTheme();
  const { language, toggleLanguage } = useLanguage();
  const [isOpen, setIsOpen] = React.useState(false);

  const isEn = language === 'en';
  const constructionThemes = UI_THEMES.filter((t) => t.group === 'construction');
  const osThemes = UI_THEMES.filter((t) => t.group === 'os');
  const activeThemeMeta = UI_THEMES.find((t) => t.id === uiTheme) || UI_THEMES[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const isUp = popoverDirection === 'up';
  const btnPadding = compact ? 'p-1.5' : 'p-2';
  const iconSize = compact ? 'w-4 h-4' : 'w-5 h-5';
  const controlToneClass =
    tone === 'dark-surface'
      ? 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20 hover:text-white rounded-md'
      : 'theme-control-btn text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200';

  return (
    <div className="relative">
      <div className={cn('flex items-center', compact ? 'gap-1' : 'gap-2')}>
        <button
          type="button"
          onClick={toggleLanguage}
          data-no-i18n="true"
          className={cn(
            compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-2 text-xs',
            'border font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap',
            controlToneClass
          )}
          title={isEn ? 'Switch to Russian' : 'Переключить на английский'}
          aria-label={isEn ? 'Switch language to Russian' : 'Переключить язык на английский'}
        >
          {isEn ? 'EN' : 'RU'}
        </button>

        <button
          type="button"
          onClick={toggleDark}
          className={cn(btnPadding, 'border transition-colors cursor-pointer', controlToneClass)}
          title={isDark ? (isEn ? 'Light Mode' : 'Светлый режим') : (isEn ? 'Dark Mode' : 'Темный режим')}
          aria-label={isDark ? (isEn ? 'Enable light mode' : 'Включить светлый режим') : (isEn ? 'Enable dark mode' : 'Включить темный режим')}
        >
          {isDark ? <Sun className={iconSize} /> : <Moon className={iconSize} />}
        </button>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            btnPadding,
            'border transition-all cursor-pointer flex items-center gap-1.5',
            isOpen ? 'theme-btn-primary' : controlToneClass
          )}
          title={`${isEn ? 'Theme' : 'Тема'}: ${isEn ? activeThemeMeta.nameEn : activeThemeMeta.name}`}
          aria-label={isEn ? 'Choose UI theme' : 'Выбрать тему оформления'}
          aria-expanded={isOpen}
        >
          <Palette className={iconSize} />
          {!compact && (
            <span className="hidden xl:inline text-xs font-semibold whitespace-nowrap pr-0.5">
              {isEn ? activeThemeMeta.shortNameEn : activeThemeMeta.shortName}
            </span>
          )}
        </button>
      </div>

      <AnimatePresence>
        {isOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: isUp ? -8 : 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: isUp ? -8 : 8 }}
              transition={{ duration: 0.15 }}
              className={cn(
                'absolute right-0 w-72 theme-popover p-3 z-50 space-y-3 text-left text-slate-900 dark:text-slate-100',
                isUp ? 'bottom-full mb-2' : 'top-full mt-2'
              )}
            >
              {/* Standard Theme + 6 Accent Colors */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {isEn ? 'Standard Theme' : 'Стандартная тема'}
                  </span>
                  {uiTheme === 'standard' && (
                    <span className="text-[11px] font-semibold text-primary-600 dark:text-primary-400">
                      {isEn ? 'Active' : 'Активна'}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setUiTheme('standard')}
                  className={cn(
                    'w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer',
                    uiTheme === 'standard'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ThemePreviewMini
                      themeId="standard"
                      isDark={isDark}
                      colorScheme={colorScheme}
                      compact
                    />
                    <span className="truncate whitespace-nowrap">
                      {isEn ? 'Standard' : 'Стандартная'}
                    </span>
                  </div>
                  {uiTheme === 'standard' && <Check className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />}
                </button>

                <div className="flex items-center justify-between gap-1.5 px-1 pt-0.5">
                  {COLOR_SCHEMES.map((scheme) => {
                    const isSelected = uiTheme === 'standard' && colorScheme === scheme.id;
                    const schemeLabel = isEn ? scheme.nameEn : scheme.name;
                    return (
                      <button
                        key={scheme.id}
                        type="button"
                        onClick={() => setColorScheme(scheme.id)}
                        title={`${isEn ? 'Accent' : 'Цвет'}: ${schemeLabel}`}
                        aria-label={`${isEn ? 'Standard theme' : 'Стандартная тема'} — ${schemeLabel}`}
                        aria-pressed={isSelected}
                        className={cn(
                          'w-8 h-8 rounded-lg flex items-center justify-center border transition-all cursor-pointer',
                          isSelected
                            ? 'border-primary-600 dark:border-primary-400 bg-slate-100 dark:bg-slate-800 scale-105'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                        )}
                      >
                        <span className={cn('w-4 h-4 rounded-full flex items-center justify-center', scheme.swatchClass)}>
                          {isSelected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700/70" />

              {/* Construction Themes */}
              <div className="space-y-1">
                <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {isEn ? 'Construction' : 'Строительство'}
                </div>
                {constructionThemes.map((theme) => {
                  const active = uiTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        setUiTheme(theme.id);
                        setIsOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer',
                        active
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ThemePreviewMini themeId={theme.id} isDark={isDark} compact />
                        <span className="truncate whitespace-nowrap">
                          {isEn ? theme.nameEn : theme.name}
                        </span>
                      </div>
                      {active && <Check className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700/70" />

              {/* Desktop Themes */}
              <div className="space-y-1">
                <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {isEn ? 'Desktop Shells' : 'Рабочие столы'}
                </div>
                {osThemes.map((theme) => {
                  const active = uiTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        setUiTheme(theme.id);
                        setIsOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer',
                        active
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ThemePreviewMini themeId={theme.id} isDark={isDark} compact />
                        <span className="truncate whitespace-nowrap">
                          {isEn ? theme.nameEn : theme.name}
                        </span>
                      </div>
                      {active && <Check className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
