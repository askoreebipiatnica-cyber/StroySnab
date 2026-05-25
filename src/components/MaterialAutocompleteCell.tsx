import React, { useState, useEffect, useRef } from 'react';
import { getMaterialSuggestions, MaterialSuggestion } from '../lib/materialsClassifier';
import { Sparkles, Layers, ChevronDown } from 'lucide-react';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';

interface MaterialAutocompleteCellProps {
  value: string;
  rowIndex: number;
  canEdit: boolean;
  budgetCodes: any[];
  projectId: string;
  projects: any[];
  onValueChange: (rowIndex: number, columnId: string, value: any) => void;
  setBudgetCodeId: (value: string) => void;
  setBudgetCode: (value: string) => void;
}

export default function MaterialAutocompleteCell({
  value,
  rowIndex,
  canEdit,
  budgetCodes,
  projectId,
  projects,
  onValueChange,
  setBudgetCodeId,
  setBudgetCode,
}: MaterialAutocompleteCellProps) {
  const [inputValue, setInputValue] = useState(value);
  const [suggestions, setSuggestions] = useState<MaterialSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync state with table cell value when it changes externally
  useEffect(() => {
    setInputValue(value);
  }, [value]);

  // Handle outside clicks to close the suggestions dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);
    onValueChange(rowIndex, 'materialName', val);

    if (val.trim().length > 1) {
      const filtered = getMaterialSuggestions(val);
      setSuggestions(filtered);
      setShowDropdown(filtered.length > 0);
      setActiveIndex(-1);
    } else {
      setSuggestions([]);
      setShowDropdown(false);
    }
  };

  const handleSelectSuggestion = (suggestion: MaterialSuggestion) => {
    setInputValue(suggestion.name);
    onValueChange(rowIndex, 'materialName', suggestion.name);
    onValueChange(rowIndex, 'unit', suggestion.unit);
    
    setShowDropdown(false);
    toast.success(`Интеллект: Подставлена ед. изм. (${suggestion.unit})`, { id: 'ac-unit' });

    // Auto classify budget code
    if (projectId && budgetCodes.length > 0) {
      const match = budgetCodes.find(
        (c) => c.code?.toLowerCase() === suggestion.budgetCode.toLowerCase() ||
               c.code?.toLowerCase().includes(suggestion.budgetCode.toLowerCase())
      );
      if (match) {
        setBudgetCodeId(match.id);
        const p = projects.find((pr) => pr.id === projectId);
        const fullCode = p?.baseCode ? `${p.baseCode}-${match.code}` : match.code;
        setBudgetCode(fullCode);
        toast.success(`Интеллект: Выбран шифр бюджета [${fullCode}]`, { id: 'ac-budget' });
      } else {
        toast(`Рекомендуемый шифр бюджета: ${suggestion.budgetCode} (не активирован для этого объекта)`, {
          icon: '💡',
          id: 'ac-budget-warn',
        });
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1 < suggestions.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 >= 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < suggestions.length) {
        handleSelectSuggestion(suggestions[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  return (
    <div ref={containerRef} className={cn("relative w-full", showDropdown ? "z-[60]" : "z-10")}>
      <div className="flex items-center gap-1.5 w-full">
        <input
          value={inputValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (inputValue.trim().length > 1) {
              const filtered = getMaterialSuggestions(inputValue);
              setSuggestions(filtered);
              setShowDropdown(filtered.length > 0);
            }
          }}
          disabled={!canEdit}
          className={cn(
            "w-full bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-50 dark:focus:bg-slate-800/80 focus:text-slate-900 dark:focus:text-white px-3 py-2.5 rounded disabled:cursor-not-allowed border-b-2 font-semibold transition-all text-sm",
            !inputValue ? "border-red-200 focus:border-red-500" : "border-transparent focus:border-primary-500/50"
          )}
          placeholder="Введите материал (напр. Кирпич...)"
        />
        {canEdit && (
          <span className="shrink-0 cursor-help" title="Интеллектуальный автокомплит и классификатор кодов">
            <Sparkles className="w-3.5 h-3.5 text-primary-500 dark:text-primary-400 opacity-60 hover:opacity-100 transition-opacity" />
          </span>
        )}
      </div>

      {showDropdown && suggestions.length > 0 && (
        <div className="absolute left-0 mt-1 w-80 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-xl z-50 overflow-hidden py-1 transition-all">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase text-slate-400 tracking-wider flex items-center justify-between">
            <span>Рекомендуемые позиции</span>
            <span className="text-primary-600 dark:text-primary-400 flex items-center gap-0.5">
              💡 Автоподстановка
            </span>
          </div>
          <ul className="max-h-60 overflow-y-auto">
            {suggestions.map((suggestion, index) => (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(suggestion)}
                  className={cn(
                    "w-full px-3 py-2 text-left text-xs flex flex-col gap-1 transition-all",
                    index === activeIndex 
                      ? "bg-primary-900 text-white" 
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
                  )}
                >
                  <span className="font-bold">{suggestion.name}</span>
                  <div className="flex items-center gap-3">
                    <span className={cn(
                      "px-1.5 py-0.5 rounded text-[10px] font-black tracking-wider uppercase",
                      index === activeIndex 
                        ? "bg-white/20 text-white" 
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    )}>
                      {suggestion.unit}
                    </span>
                    <span className={cn(
                      "text-[10px] font-bold flex items-center gap-1",
                      index === activeIndex ? "text-white/80" : "text-primary-600 dark:text-primary-400"
                    )}>
                      <Layers className="w-3 h-3" />
                      Раздел: {suggestion.budgetCode}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
