import { useState } from 'react';
import { UiTheme } from '../../context/ThemeContext';
import macosLightWallpaper from '../../assets/images/wallpaper_macos_light_1797366560004.jpg';
import macosDarkWallpaper from '../../assets/images/wallpaper_macos_dark_1797366558460.jpg';
import fluentAbstractWallpaper from '../../assets/images/wallpaper_fluent_abstract_waves_1797369218517.jpg';
import concreteMonolithTexture from '../../assets/images/texture_concrete_monolith_1797366559806.jpg';

interface ThemeBackdropProps {
  uiTheme: UiTheme;
  isDark: boolean;
}

export const THEME_WALLPAPERS: Partial<Record<UiTheme, string>> = {
  'macos-light': macosLightWallpaper,
  'macos-dark': macosDarkWallpaper,
  'windows-fluent': fluentAbstractWallpaper,
  concrete: concreteMonolithTexture,
  site: concreteMonolithTexture,
};

export default function ThemeBackdrop({ uiTheme, isDark }: ThemeBackdropProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (uiTheme === 'standard') return null;

  const src = THEME_WALLPAPERS[uiTheme];
  const showImage = Boolean(src && failedSrc !== src);

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      {showImage && src && (
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className={
            uiTheme === 'concrete'
              ? 'w-full h-full object-cover grayscale contrast-110 opacity-50 dark:opacity-18'
              : uiTheme === 'site'
                ? 'w-full h-full object-cover grayscale contrast-115 opacity-20 dark:opacity-12'
                : uiTheme === 'windows-fluent'
                  ? isDark
                    ? 'w-full h-full object-cover brightness-[0.58] contrast-115 saturate-130'
                    : 'w-full h-full object-cover opacity-100 saturate-110'
                  : uiTheme === 'macos-light'
                    ? isDark
                      ? 'w-full h-full object-cover brightness-[0.32] saturate-110'
                      : 'w-full h-full object-cover opacity-100'
                    : // macos-dark (Про)
                      isDark
                      ? 'w-full h-full object-cover opacity-100'
                      : 'w-full h-full object-cover opacity-20 brightness-150 saturate-50'
          }
        />
      )}

      {/* CAD (AutoCAD / Revit technical coordinate drafting field) */}
      {uiTheme === 'blueprint' && (
        <div
          className={
            isDark
              ? 'absolute inset-0 bg-[#12161d] blueprint-grid-overlay'
              : 'absolute inset-0 bg-[#edf1f6] blueprint-grid-overlay'
          }
        />
      )}

      {/* Монолит (Cool architectural gray concrete, zero sandy tint) */}
      {uiTheme === 'concrete' && (
        <div
          className={
            isDark
              ? 'absolute inset-0 bg-[#12161c]/82'
              : 'absolute inset-0 bg-[#d5dbe2]/66'
          }
        />
      )}

      {/* Объект (Clean cool steel-gray / carbon industrial deck) */}
      {uiTheme === 'site' && (
        <div
          className={
            isDark
              ? 'absolute inset-0 bg-[#111317]/88'
              : 'absolute inset-0 bg-[#e8ecf1]/84'
          }
        />
      )}

      {/* Эйр */}
      {uiTheme === 'macos-light' && (
        <div
          className={
            isDark
              ? 'absolute inset-0 bg-[#12151e]/45'
              : 'absolute inset-0 bg-white/10'
          }
        />
      )}

      {/* Про */}
      {uiTheme === 'macos-dark' && (
        <div
          className={
            isDark
              ? 'absolute inset-0 bg-black/20'
              : 'absolute inset-0 bg-[#e7eaf2]/72'
          }
        />
      )}

      {/* Флюент (Translucent veil preserving 3D sapphire & turquoise glass waves) */}
      {uiTheme === 'windows-fluent' && (
        <div
          className={
            isDark
              ? 'absolute inset-0 bg-[#0b1322]/34'
              : 'absolute inset-0 bg-white/8'
          }
        />
      )}
    </div>
  );
}
