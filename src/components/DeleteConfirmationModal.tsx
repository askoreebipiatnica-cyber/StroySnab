import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trash2, X, AlertTriangle } from 'lucide-react';

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  entityName: string; // Название/имя сущности, которое нужно ввести для подтверждения
  entityTypeLabel: string; // Например, "пользователя", "подрядчика", "поставщика" или "заявку"
  title?: string; // Кастомный заголовок
}

export default function DeleteConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  entityName,
  entityTypeLabel,
  title = 'Подтверждение удаления'
}: DeleteConfirmationModalProps) {
  const [inputValue, setInputValue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Сбрасываем поле при открытии/закрытии
  useEffect(() => {
    if (isOpen) {
      setInputValue('');
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const cleanEntityName = entityName.trim();
  const isMatch = inputValue.trim().toLowerCase() === cleanEntityName.toLowerCase();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMatch || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await onConfirm();
      onClose();
    } catch (error) {
      console.error('Ошибка при удалении:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Фон слайдер */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
          />

          {/* Содержимое окна */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            {/* Иконка закрытия */}
            <button
              onClick={onClose}
              className="absolute top-5 right-5 p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <form onSubmit={handleSubmit} className="p-6 md:p-8">
              {/* Предупреждающий баннер/иконка */}
              <div className="flex items-center gap-3.5 mb-5">
                <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-500 rounded-2xl shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Это действие необратимо
                  </p>
                </div>
              </div>

              {/* Текст запроса */}
              <div className="space-y-3 mb-6">
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Вы собираетесь удалить {entityTypeLabel}: <strong className="text-slate-900 dark:text-white font-semibold">«{cleanEntityName}»</strong>.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Для подтверждения введите имя/название ниже в точности как указано выше:
                </p>
              </div>

              {/* Поле ввода */}
              <div className="space-y-2 mb-6">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={cleanEntityName}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all text-sm font-medium"
                  required
                  autoFocus
                />
              </div>

              {/* Кнопки действий */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-1/2 py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-colors cursor-pointer text-sm"
                  disabled={isSubmitting}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={!isMatch || isSubmitting}
                  className={`w-1/2 py-3 px-4 flex items-center justify-center gap-2 font-bold rounded-xl text-white transition-all text-sm cursor-pointer ${
                    isMatch && !isSubmitting
                      ? 'bg-red-600 hover:bg-red-700 shadow-md shadow-red-500/10'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed border border-transparent'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {isSubmitting ? 'Удаление...' : 'Удалить'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
