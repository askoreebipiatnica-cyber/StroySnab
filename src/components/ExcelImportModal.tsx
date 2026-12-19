import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  FileSpreadsheet,
  AlertTriangle,
  Check,
  Replace,
  ListPlus,
} from 'lucide-react';
import {
  buildImportedRows,
  type ExcelColumnMapping,
  type ExcelTargetField,
  type ImportedRequestRow,
  type ParsedExcelSheet,
} from '../lib/excelImport';
import { cn } from '../lib/utils';

export type ExcelImportMode = 'replace' | 'append';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  sheet: ParsedExcelSheet | null;
  hasExistingRows: boolean;
  existingRowCount: number;
  onConfirm: (rows: ImportedRequestRow[], mode: ExcelImportMode) => void;
}

const FIELD_META: Array<{
  key: ExcelTargetField;
  label: string;
  required?: boolean;
}> = [
  { key: 'materialName', label: 'Наименование материала', required: true },
  { key: 'unit', label: 'Ед. изм.' },
  { key: 'quantity', label: 'Кол-во' },
  { key: 'supplierName', label: 'Поставщик' },
  { key: 'article', label: 'Артикул' },
  { key: 'note', label: 'Примечание' },
];

export default function ExcelImportModal({
  isOpen,
  onClose,
  sheet,
  hasExistingRows,
  existingRowCount,
  onConfirm,
}: ExcelImportModalProps) {
  const [mapping, setMapping] = useState<ExcelColumnMapping>({
    materialName: -1,
    unit: -1,
    quantity: -1,
    supplierName: -1,
    article: -1,
    note: -1,
  });
  const [mode, setMode] = useState<ExcelImportMode>('replace');

  useEffect(() => {
    if (!sheet) return;
    setMapping(sheet.mapping);
    setMode(hasExistingRows ? 'append' : 'replace');
  }, [sheet, hasExistingRows]);

  const previewRows = useMemo(() => {
    if (!sheet) return [];
    return buildImportedRows(sheet, mapping);
  }, [sheet, mapping]);

  if (!isOpen || !sheet) return null;

  const missingMaterialColumn = mapping.materialName === -1;

  const handleFieldChange = (field: ExcelTargetField, rawVal: string) => {
    const colIdx = parseInt(rawVal, 10);
    setMapping((prev) => ({
      ...prev,
      [field]: Number.isNaN(colIdx) ? -1 : colIdx,
    }));
  };

  const handleSubmit = () => {
    if (missingMaterialColumn || previewRows.length === 0) return;
    onConfirm(previewRows, hasExistingRows ? mode : 'replace');
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm dark:bg-slate-950/70"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="relative bg-white dark:bg-slate-900 w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight truncate">
                  Импорт из Excel
                </h3>
                <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 truncate mt-0.5">
                  {sheet.fileName} · Лист: {sheet.sheetName} · Найдено позиций: {previewRows.length}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
            {/* Contextual alert */}
            {!sheet.confidence.materialNameDetected && (
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <p className="text-xs font-semibold leading-relaxed">
                  Не удалось автоматически определить колонку «Наименование материала» в этом файле. Выберите нужную колонку в списке ниже — предпросмотр обновится сразу.
                </p>
              </div>
            )}

            {/* Replace / Append switcher when request already has rows */}
            {hasExistingRows && (
              <div className="space-y-2">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                  В заявке уже есть позиции ({existingRowCount}) — как выполнить импорт?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMode('append')}
                    className={cn(
                      'flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer',
                      mode === 'append'
                        ? 'bg-primary-50/70 dark:bg-primary-950/30 border-primary-500 text-slate-900 dark:text-white'
                        : 'bg-slate-50/60 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    )}
                  >
                    <ListPlus className="w-4 h-4 shrink-0 text-primary-600 dark:text-primary-400" />
                    <div>
                      <div className="text-xs font-bold">Добавить в конец списка</div>
                      <div className="text-[10px] opacity-75">Сохранить текущие позиции и дописать новые</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('replace')}
                    className={cn(
                      'flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer',
                      mode === 'replace'
                        ? 'bg-primary-50/70 dark:bg-primary-950/30 border-primary-500 text-slate-900 dark:text-white'
                        : 'bg-slate-50/60 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    )}
                  >
                    <Replace className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div>
                      <div className="text-xs font-bold">Заменить текущие позиции</div>
                      <div className="text-[10px] opacity-75">Очистить таблицу и загрузить строки из файла</div>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Column Mapping Grid */}
            <div className="space-y-2.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                Сопоставление колонок файла
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {FIELD_META.map((field) => {
                  const val = mapping[field.key];
                  const isMissingReq = Boolean(field.required && val === -1);
                  return (
                    <div key={field.key} className="space-y-1">
                      <label
                        className={cn(
                          'text-[11px] font-bold block',
                          isMissingReq
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-700 dark:text-slate-300'
                        )}
                      >
                        {field.label}
                        {field.required && <span className="text-red-500 ml-0.5">*</span>}
                      </label>
                      <select
                        value={val}
                        onChange={(e) => handleFieldChange(field.key, e.target.value)}
                        className={cn(
                          'w-full px-3 py-2 rounded-xl text-xs font-semibold outline-none border transition-colors cursor-pointer bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white',
                          isMissingReq
                            ? 'border-amber-400 dark:border-amber-500 ring-2 ring-amber-400/20'
                            : 'border-slate-200 dark:border-slate-800 focus:border-primary-600'
                        )}
                      >
                        <option value={-1}>— Не импортировать —</option>
                        {sheet.columns.map((col) => (
                          <option key={col.index} value={col.index}>
                            [{col.letter}] {col.header}
                            {col.sample ? ` (напр.: ${col.sample.slice(0, 22)})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Preview Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                  Предпросмотр (первые 5 строк)
                </span>
                <span className="text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                  Всего к загрузке: {previewRows.length}
                </span>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-2 text-[10px] font-black uppercase text-slate-400 w-8">#</th>
                      <th className="px-3 py-2 text-[10px] font-black uppercase text-slate-400">Наименование материала</th>
                      <th className="px-3 py-2 text-[10px] font-black uppercase text-slate-400 w-20">Ед. изм.</th>
                      <th className="px-3 py-2 text-[10px] font-black uppercase text-slate-400 w-20 text-right">Кол-во</th>
                      <th className="px-3 py-2 text-[10px] font-black uppercase text-slate-400">Примечание</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {previewRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-slate-400 font-semibold">
                          {missingMaterialColumn
                            ? 'Выберите колонку «Наименование материала», чтобы увидеть предпросмотр'
                            : 'Не найдено строк с заполненным наименованием'}
                        </td>
                      </tr>
                    ) : (
                      previewRows.slice(0, 5).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                          <td className="px-3 py-2 text-slate-400 tabular-nums font-bold">{idx + 1}</td>
                          <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100 max-w-[260px] truncate">
                            {row.materialName}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300 font-semibold">
                            {row.unit}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-slate-800 dark:text-slate-100">
                            {row.quantity}
                          </td>
                          <td className="px-3 py-2 text-slate-500 dark:text-slate-400 max-w-[160px] truncate">
                            {row.note || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs uppercase tracking-wider rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={missingMaterialColumn || previewRows.length === 0}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-md shadow-emerald-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Импортировать ({previewRows.length})</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
