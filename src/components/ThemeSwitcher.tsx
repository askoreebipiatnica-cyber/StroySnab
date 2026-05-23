import React from 'react';
import { useTheme, ColorScheme } from '../context/ThemeContext';
import { Sun, Moon, Palette, Check } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const schemes: { id: ColorScheme; name: string; color: string }[] = [
  { id: 'slate', name: 'Стандарт', color: 'bg-slate-900' },
  { id: 'indigo', name: 'Синий', color: 'bg-indigo-600' },
  { id: 'emerald', name: 'Зеленый', color: 'bg-emerald-600' },
  { id: 'rose', name: 'Розовый', color: 'bg-rose-600' },
  { id: 'amber', name: 'Оранжевый', color: 'bg-amber-600' },
  { id: 'violet', name: 'Фиолетовый', color: 'bg-violet-600' },
];

export default function ThemeSwitcher() {
  const { isDark, toggleDark, colorScheme, setColorScheme } = useTheme();
  const [isOpen, setIsOpen] = React.useState(false);

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <button
          onClick={toggleDark}
          className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          title={isDark ? "Светлая тема" : "Темная тема"}
        >
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
        
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "p-2 rounded-lg border transition-all",
            isOpen 
              ? "bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/20" 
              : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
          )}
          title="Сменить палитру"
        >
          <Palette className="w-5 h-5" />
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
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-2 z-50 overflow-hidden"
            >
              <div className="grid grid-cols-1 gap-1">
                {schemes.map((scheme) => (
                  <button
                    key={scheme.id}
                    onClick={() => {
                      setColorScheme(scheme.id);
                      setIsOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between p-2 rounded-lg text-sm font-medium transition-colors hover:bg-slate-50 dark:hover:bg-slate-700",
                      colorScheme === scheme.id 
                        ? "bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white" 
                        : "text-slate-600 dark:text-slate-400"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <div className={cn("w-3 h-3 rounded-full", scheme.color)} />
                      {scheme.name}
                    </div>
                    {colorScheme === scheme.id && <Check className="w-4 h-4 text-emerald-500" />}
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
