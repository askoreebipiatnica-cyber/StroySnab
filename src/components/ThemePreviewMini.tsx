import { ColorScheme, UiTheme } from '../context/ThemeContext';
import { cn } from '../lib/utils';
import { THEME_WALLPAPERS } from './shells/ThemeBackdrop';

interface ThemePreviewMiniProps {
  themeId: UiTheme;
  isDark: boolean;
  colorScheme?: ColorScheme;
  compact?: boolean;
}

const STANDARD_ACCENT_BUTTON: Record<ColorScheme, string> = {
  slate: 'bg-slate-900 dark:bg-slate-600',
  indigo: 'bg-indigo-600',
  emerald: 'bg-emerald-600',
  rose: 'bg-rose-600',
  amber: 'bg-amber-600',
  violet: 'bg-violet-600',
};

export default function ThemePreviewMini({
  themeId,
  isDark,
  colorScheme = 'slate',
  compact = false,
}: ThemePreviewMiniProps) {
  const effectiveDark =
    themeId === 'macos-light' ? false : themeId === 'macos-dark' ? true : isDark;
  const dark = compact ? effectiveDark : isDark;
  const wallpaper = THEME_WALLPAPERS[themeId];

  // Compact icon thumbnail (used inside quick ThemeSwitcher dropdown)
  if (compact) {
    if (themeId === 'macos-light' || themeId === 'macos-dark') {
      return (
        <div
          className="relative w-8 h-5 rounded-md overflow-hidden border border-slate-300/80 dark:border-white/15 shrink-0 flex flex-col justify-between"
          aria-hidden="true"
        >
          {wallpaper && (
            <img
              src={wallpaper}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className={cn('relative h-1 w-full', dark ? 'bg-black/60' : 'bg-white/75')} />
          <div className="relative mx-auto w-5 h-2 rounded-[2px] bg-white/85 dark:bg-[#23252c]/85 border border-black/10" />
          <div className="relative mx-auto mb-0.5 w-4 h-1 rounded-full bg-white/80 dark:bg-black/60" />
        </div>
      );
    }

    if (themeId === 'windows-fluent') {
      return (
        <div
          className="relative w-8 h-5 rounded overflow-hidden border border-slate-300/80 dark:border-white/15 shrink-0 flex flex-col justify-between"
          aria-hidden="true"
        >
          {wallpaper && (
            <img
              src={wallpaper}
              alt=""
              referrerPolicy="no-referrer"
              className={cn('absolute inset-0 w-full h-full object-cover', dark && 'brightness-[0.65]')}
            />
          )}
          <div className="relative mx-1 mt-1 flex-1 rounded-[2px] bg-white/75 dark:bg-[#141c2a]/75 border border-white/60 dark:border-white/15" />
          <div className="relative h-1.5 w-full bg-white/82 dark:bg-[#101826]/90 flex items-center justify-center gap-0.5">
            <span className="w-1 h-1 rounded-[1px] bg-[#0078d4]" />
            <span className="w-1 h-1 rounded-[1px] bg-cyan-500" />
          </div>
        </div>
      );
    }

    if (themeId === 'blueprint') {
      return (
        <div
          className={cn(
            'w-8 h-5 rounded-[2px] overflow-hidden border shrink-0 flex flex-col',
            dark
              ? 'preview-pattern-blueprint-dark border-[#2e3847]'
              : 'preview-pattern-blueprint-light border-[#b8c5d6]'
          )}
          aria-hidden="true"
        >
          <div className="h-1.5 w-full bg-[#171c23] flex items-center gap-0.5 px-0.5">
            <span className="w-1.5 h-1 bg-[#0ea5e9]" />
            <span className="w-2 h-0.5 bg-white/40" />
          </div>
          <div className="flex-1 flex">
            <div className="w-1.5 h-full bg-[#1b212a] border-r border-[#2c3647]" />
            <div className="flex-1 m-0.5 border border-[#0284c7]/45" />
          </div>
        </div>
      );
    }

    if (themeId === 'concrete') {
      return (
        <div
          className={cn(
            'w-8 h-5 rounded-[3px] overflow-hidden border shrink-0 flex',
            dark
              ? 'preview-pattern-concrete-dark border-[#384351]'
              : 'preview-pattern-concrete-light border-[#bac3ce]'
          )}
          aria-hidden="true"
        >
          <div className="w-2 h-full bg-[#1e252d] border-r border-[#3f5264]" />
          <div className="flex-1 p-0.5 flex flex-col justify-between">
            <div className="h-1.5 w-full bg-[#f5f7f9] dark:bg-[#232b34] border border-slate-400/40" />
            <div className="h-1 w-3 bg-[#2c3844] dark:bg-[#55708a]" />
          </div>
        </div>
      );
    }

    if (themeId === 'site') {
      return (
        <div
          className={cn(
            'w-8 h-5 rounded-[3px] overflow-hidden border shrink-0 flex flex-col',
            dark
              ? 'preview-pattern-site-dark border-[#313744]'
              : 'preview-pattern-site-light border-[#cbd2dc]'
          )}
          aria-hidden="true"
        >
          <div className="h-[2px] w-full preview-site-stripe" />
          <div className="h-2 w-full bg-[#15181e] flex items-center gap-0.5 px-0.5">
            <span className="w-2 h-1 rounded-[1px] bg-[#f59e0b]" />
            <span className="w-1.5 h-1 rounded-[1px] bg-white/25" />
          </div>
        </div>
      );
    }

    // Standard compact
    const accent = STANDARD_ACCENT_BUTTON[colorScheme];
    return (
      <div
        className={cn(
          'w-8 h-5 rounded-md overflow-hidden border flex shrink-0',
          dark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'
        )}
        aria-hidden="true"
      >
        <div className={cn('w-2.5 h-full border-r', dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200')} />
        <div className="flex-1 p-0.5 flex flex-col justify-between">
          <div className={cn('h-1.5 w-full rounded-[1px]', dark ? 'bg-slate-800' : 'bg-white border border-slate-200')} />
          <div className={cn('h-1.5 w-3 rounded-[1px]', accent)} />
        </div>
      </div>
    );
  }

  /* ==========================================================================
     FULL STRUCTURAL PREVIEW CARDS (Used in SettingsModal)
     ========================================================================== */

  // 1. Эйр & Про: Wallpaper + Top Bar + Floating Glass Window + Bottom Dock
  if (themeId === 'macos-light' || themeId === 'macos-dark') {
    return (
      <div
        className="relative w-full h-26 rounded-xl overflow-hidden border border-black/15 dark:border-white/15 flex flex-col justify-between select-none"
        aria-hidden="true"
      >
        {wallpaper && (
          <img
            src={wallpaper}
            alt=""
            referrerPolicy="no-referrer"
            className={cn(
              'absolute inset-0 w-full h-full object-cover',
              themeId === 'macos-light' && dark && 'brightness-[0.4]',
              themeId === 'macos-dark' && !dark && 'opacity-25 brightness-150'
            )}
          />
        )}

        <div
          className={cn(
            'relative z-10 h-3 px-2 flex items-center justify-between text-[6px] backdrop-blur-md border-b',
            dark
              ? 'bg-[#1c1d22]/80 border-white/10 text-white/80'
              : 'bg-white/75 border-black/10 text-slate-800'
          )}
        >
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-xs bg-[#007aff]" />
            <span className="w-6 h-1 rounded-full bg-current opacity-70" />
          </div>
          <span className="w-4 h-1 rounded-full bg-current opacity-60" />
        </div>

        <div className="relative z-10 flex-1 px-2.5 py-1.5 flex">
          <div
            className={cn(
              'w-full rounded-lg border shadow-md backdrop-blur-md flex flex-col overflow-hidden',
              dark
                ? 'bg-[#202229]/88 border-white/15'
                : 'bg-white/86 border-white/80'
            )}
          >
            <div
              className={cn(
                'h-3 px-1.5 flex items-center justify-between border-b',
                dark ? 'border-white/10 bg-white/5' : 'border-black/8 bg-black/[0.02]'
              )}
            >
              <div className="flex items-center gap-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff5f57]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#febc2e]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#28c840]" />
              </div>
              <span className="w-8 h-1 rounded-full bg-slate-400/50" />
              <span className="w-2 h-1" />
            </div>
            <div className="flex-1 p-1.5 grid grid-cols-2 gap-1">
              <div className={cn('rounded border', dark ? 'bg-white/8 border-white/10' : 'bg-white border-black/8')} />
              <div className={cn('rounded border', dark ? 'bg-white/8 border-white/10' : 'bg-white border-black/8')} />
            </div>
          </div>
        </div>

        <div className="relative z-10 pb-1 flex justify-center">
          <div
            className={cn(
              'px-2 py-0.5 rounded-lg border backdrop-blur-md flex items-center gap-1',
              dark ? 'bg-black/55 border-white/15' : 'bg-white/70 border-white/80'
            )}
          >
            <span className="w-2.5 h-2.5 rounded-[3px] bg-sky-500" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-blue-600" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-amber-500" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-500" />
            <span className="w-2.5 h-2.5 rounded-[3px] bg-violet-500" />
          </div>
        </div>
      </div>
    );
  }

  // 2. Флюент: 3D Blue/Turquoise Glass Waves + Translucent Acrylic Window + Bottom Taskbar
  if (themeId === 'windows-fluent') {
    return (
      <div
        className="relative w-full h-26 rounded-lg overflow-hidden border border-black/15 dark:border-white/15 flex flex-col justify-between select-none"
        aria-hidden="true"
      >
        {wallpaper && (
          <img
            src={wallpaper}
            alt=""
            referrerPolicy="no-referrer"
            className={cn('absolute inset-0 w-full h-full object-cover', dark && 'brightness-[0.6]')}
          />
        )}

        <div className="relative z-10 flex-1 px-2.5 pt-2 pb-1.5 flex">
          <div
            className={cn(
              'w-full rounded-[6px] border shadow-md backdrop-blur-md flex flex-col overflow-hidden',
              dark
                ? 'bg-[#121a28]/72 border-white/18'
                : 'bg-white/72 border-white/80'
            )}
          >
            <div
              className={cn(
                'h-3 px-1.5 flex items-center justify-between border-b',
                dark ? 'border-white/10 bg-black/25' : 'border-black/8 bg-white/65'
              )}
            >
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-[1px] bg-[#0078d4]" />
                <span className="w-8 h-1 rounded-xs bg-slate-500/60" />
              </div>
              <div className="flex items-center gap-1 opacity-60">
                <span className="w-1.5 h-[1px] bg-current" />
                <span className="w-1.5 h-1.5 border border-current" />
              </div>
            </div>
            <div className="flex-1 p-1.5 grid grid-cols-2 gap-1.5">
              <div className={cn('rounded-[3px] border', dark ? 'bg-[#1b2638]/80 border-white/12' : 'bg-white/82 border-black/8')} />
              <div className={cn('rounded-[3px] border flex items-end justify-end p-1', dark ? 'bg-[#1b2638]/80 border-white/12' : 'bg-white/82 border-black/8')}>
                <span className="w-5 h-1.5 rounded-[2px] bg-[#0078d4]" />
              </div>
            </div>
          </div>
        </div>

        <div
          className={cn(
            'relative z-10 h-4 px-2 border-t backdrop-blur-xl flex items-center justify-between',
            dark
              ? 'bg-[#101826]/85 border-white/12'
              : 'bg-white/78 border-white/70'
          )}
        >
          <span className="w-3 h-1 rounded-xs bg-slate-400/50" />
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-[2px] bg-[#0078d4]" />
            <span className="w-2 h-2 rounded-[2px] bg-cyan-500/80 border-b border-[#0078d4]" />
            <span className="w-2 h-2 rounded-[2px] bg-slate-400/55" />
            <span className="w-2 h-2 rounded-[2px] bg-slate-400/55" />
          </div>
          <span className="w-4 h-1 rounded-xs bg-slate-400/60" />
        </div>
      </div>
    );
  }

  // 3. CAD (AutoCAD & Revit): Dark Graphite Top Bar + Left Tool Rail + View Tabs + Grid
  if (themeId === 'blueprint') {
    return (
      <div
        className={cn(
          'w-full h-26 rounded-[3px] overflow-hidden border flex flex-col select-none',
          dark
            ? 'preview-pattern-blueprint-dark border-[#2e3847]'
            : 'preview-pattern-blueprint-light border-[#bcc7d6]'
        )}
        aria-hidden="true"
      >
        {/* Dark Graphite Top CAD Bar */}
        <div className="h-4 px-2 bg-[#171c23] border-b border-[#2b3444] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-[1px] bg-[#0ea5e9]" />
            <span className="w-8 h-1 bg-white/75" />
          </div>
          <span className="w-4 h-1.5 rounded-[1px] bg-sky-500/40 border border-sky-400/50" />
        </div>

        {/* Left Tool Rail + View Tabs & Coordinate Grid */}
        <div className="flex-1 flex min-h-0">
          <div className="w-4 bg-[#1b212a] border-r border-[#2c3647] flex flex-col items-center py-1 gap-1 shrink-0">
            <span className="w-2.5 h-2.5 rounded-[1px] bg-sky-500/35 border-l border-[#38bdf8]" />
            <span className="w-2 h-2 rounded-[1px] bg-white/15" />
            <span className="w-2 h-2 rounded-[1px] bg-white/15" />
            <span className="w-2 h-2 rounded-[1px] bg-white/15" />
          </div>

          <div className="flex-1 flex flex-col min-w-0">
            <div
              className={cn(
                'h-3 px-1.5 flex items-end gap-1 border-b',
                dark ? 'bg-[#191f28] border-[#2c3647]' : 'bg-[#dde4ee] border-[#bcc7d6]'
              )}
            >
              <span
                className={cn(
                  'w-7 h-2.5 rounded-t-[2px] border-t-2 border-t-[#0ea5e9]',
                  dark ? 'bg-[#12161d]' : 'bg-[#edf1f6]'
                )}
              />
              <span className="w-6 h-2 rounded-t-[2px] bg-slate-400/25" />
              <span className="w-6 h-2 rounded-t-[2px] bg-slate-400/25" />
            </div>

            <div className="flex-1 p-1.5 grid grid-cols-2 gap-1.5">
              <div className={cn('border rounded-[2px]', dark ? 'bg-[#1b212a] border-[#2e3847]' : 'bg-white border-[#c5d0dd]')} />
              <div className={cn('border rounded-[2px] flex items-end justify-end p-1', dark ? 'bg-[#1b212a] border-[#2e3847]' : 'bg-white border-[#c5d0dd]')}>
                <span className="w-5 h-1.5 rounded-[1px] bg-[#0284c7]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. Монолит: Cool Architectural Gray Concrete + Compact Forged-Steel Left Rail
  if (themeId === 'concrete') {
    return (
      <div
        className={cn(
          'w-full h-26 rounded-[4px] overflow-hidden border-2 flex select-none',
          dark
            ? 'preview-pattern-concrete-dark border-[#384351]'
            : 'preview-pattern-concrete-light border-[#bac3ce]'
        )}
        aria-hidden="true"
      >
        <div className="w-7 bg-[#1e252d] border-r-2 border-[#333f4c] flex flex-col items-center py-1.5 gap-1.5 shrink-0">
          <span className="w-3.5 h-3.5 rounded-[2px] bg-[#3f5264]" />
          <span className="w-4 h-2.5 bg-[#334454] border-l-2 border-[#8fb1cf]" />
          <span className="w-3.5 h-2 bg-white/12" />
          <span className="w-3.5 h-2 bg-white/12" />
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          <div
            className={cn(
              'h-5 px-2 border-b-2 flex items-center justify-between',
              dark
                ? 'bg-[#181e25] border-[#333e4b]'
                : 'bg-[#e6ebf0] border-[#b5bfca]'
            )}
          >
            <span className="w-10 h-1.5 bg-slate-700 dark:bg-slate-200" />
            <span className="w-6 h-2.5 rounded-[2px] bg-[#2c3844] dark:bg-[#55708a] border border-black/30" />
          </div>
          <div className="flex-1 p-1.5 grid grid-cols-2 gap-1.5">
            <div className={cn('border-2 rounded-[3px]', dark ? 'bg-[#1d232b] border-[#384351]' : 'bg-[#f5f7f9] border-[#bac3ce]')} />
            <div className={cn('border-2 rounded-[3px]', dark ? 'bg-[#1d232b] border-[#384351]' : 'bg-[#f5f7f9] border-[#bac3ce]')} />
          </div>
        </div>
      </div>
    );
  }

  // 5. Объект: Dark Brushed-Metal Command Bar + Hazard Strip + Recessed Track + Amber Switches
  if (themeId === 'site') {
    return (
      <div
        className={cn(
          'w-full h-26 rounded-[6px] overflow-hidden border-2 flex flex-col select-none',
          dark
            ? 'preview-pattern-site-dark border-[#303744]'
            : 'preview-pattern-site-light border-[#cbd2dc]'
        )}
        aria-hidden="true"
      >
        <div className="h-[2.5px] w-full preview-site-stripe shrink-0" />
        <div className="bg-[#15181e] px-2 py-1 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-gradient-to-b from-[#fbbf24] to-[#d97706]" />
            <span className="w-9 h-1 bg-white/80" />
          </div>
          <span className="w-4 h-1.5 rounded-[2px] bg-white/20" />
        </div>
        <div className="bg-[#101318] px-2 py-1 flex items-center gap-1 border-b border-[#2c323e]">
          <span className="h-2.5 w-7 rounded-[2px] bg-gradient-to-b from-[#fbbf24] to-[#e07b0a]" />
          <span className="h-2.5 w-6 rounded-[2px] bg-[#222732] border border-white/10" />
          <span className="h-2.5 w-6 rounded-[2px] bg-[#222732] border border-white/10" />
        </div>
        <div className="flex-1 p-1.5 grid grid-cols-2 gap-1.5">
          <div className={cn('border rounded-[4px] border-t-2 border-t-amber-500/40', dark ? 'bg-[#1b1f26] border-[#303744]' : 'bg-white border-[#cbd2dc]')} />
          <div className={cn('border rounded-[4px] flex items-end justify-end p-1', dark ? 'bg-[#1b1f26] border-[#303744]' : 'bg-white border-[#cbd2dc]')}>
            <span className="w-6 h-2 rounded-[2px] bg-[#c2590a]" />
          </div>
        </div>
      </div>
    );
  }

  // 6. Standard Theme: Classic Left Sidebar + Header + Accent Color
  const accent = STANDARD_ACCENT_BUTTON[colorScheme];
  return (
    <div
      className={cn(
        'w-full h-26 rounded-lg overflow-hidden border flex select-none',
        dark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
      )}
      aria-hidden="true"
    >
      <div
        className={cn(
          'w-12 border-r p-1.5 flex flex-col gap-1.5 shrink-0',
          dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        )}
      >
        <div className={cn('w-5 h-1.5 rounded-xs', dark ? 'bg-slate-700' : 'bg-slate-200')} />
        <div className={cn('h-2.5 w-full rounded', accent)} />
        <div className={cn('h-1.5 w-7 rounded-xs opacity-70', dark ? 'bg-slate-700' : 'bg-slate-200')} />
        <div className={cn('h-1.5 w-6 rounded-xs opacity-50', dark ? 'bg-slate-700' : 'bg-slate-200')} />
      </div>

      <div className="flex-1 p-2 flex flex-col justify-between gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className={cn('h-2 w-12 rounded-xs', dark ? 'bg-slate-700' : 'bg-slate-200')} />
          <div className={cn('h-3.5 w-9 rounded', accent)} />
        </div>
        <div className="grid grid-cols-2 gap-1.5 flex-1">
          <div className={cn('rounded-md border p-1.5', dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200')} />
          <div className={cn('rounded-md border p-1.5', dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200')} />
        </div>
      </div>
    </div>
  );
}
