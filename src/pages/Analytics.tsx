import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  collectionGroup,
  deleteDoc,
  doc,
  db,
} from '../lib/localClient';
import { useAuth } from '../hooks/useAuth';
import { 
  BarChart3, 
  FileText, 
  Download, 
  Search, 
  Filter, 
  Calendar,
  Package,
  FileCheck2,
  ChevronRight,
  TrendingUp,
  Box,
  ClipboardList,
  ArrowRight,
  Trash2,
  Eye,
  FileCode,
  Info,
  HardDrive
} from 'lucide-react';
import { formatDate, cn, isSafeAttachmentUrl, sanitizeSpreadsheetCell } from '../lib/utils';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';

export default function Analytics() {
  const { profile, selectedCompanyId } = useAuth();
  const [completedRequests, setCompletedRequests] = useState<any[]>([]);
  const [allUpds, setAllUpds] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // States for Supply Analytics
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedBudgetCode, setSelectedBudgetCode] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [budgetCodes, setBudgetCodes] = useState<string[]>([]);
  const [updSearch, setUpdSearch] = useState<string>('');
  const [exportAllPeriod, setExportAllPeriod] = useState<boolean>(false);

  // States for UPD Archive Analytics
  const [updSelectedProject, setUpdSelectedProject] = useState<string>('all');
  const [updSelectedBudgetCode, setUpdSelectedBudgetCode] = useState<string>('all');
  const [updStartDate, setUpdStartDate] = useState<string>('');
  const [updEndDate, setUpdEndDate] = useState<string>('');
  const [updExportAllPeriod, setUpdExportAllPeriod] = useState<boolean>(false);

  useEffect(() => {
    if (!profile) return;
    
    const fetchData = async () => {
      setLoading(true);
      const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
      const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
      try {
        // 1. Fetch completed (delivered) requests without composite index dependency
        const q = isSuperWithAll
          ? query(collection(db, 'requests'))
          : query(collection(db, 'requests'), where('companyId', '==', targetCompId));
        const snap = await getDocs(q);
        let requests = (snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[])
          .filter(r => r.status === 'delivered')
          .sort((a, b) => String(b.deliveredAt || '').localeCompare(String(a.deliveredAt || '')));
        if (profile.role === 'employee') {
          const allowedIds = profile.assignedProjectIds || [];
          requests = requests.filter(r => allowedIds.includes(r.projectId || ''));
        }
        setCompletedRequests(requests);

        // 2. Fetch all UPD attachments
        const updPromises = requests.map(req => 
          getDocs(query(collection(db, `requests/${req.id}/attachments`), where('category', '==', 'upd')))
        );
        const updSnaps = await Promise.all(updPromises);
        const upds: any[] = [];
        updSnaps.forEach((snap, index) => {
          snap.docs.forEach(doc => {
            const docData = doc.data();
            upds.push({ 
              id: doc.id, 
              ...docData,
              fileUrl: docData.fileUrl || docData.url || '',
              requestId: requests[index].id,
              projectId: requests[index].projectId || '',
              requestNumber: requests[index].number,
              requestTitle: requests[index].title,
              projectName: requests[index].projectName,
              deliveredAt: requests[index].deliveredAt,
              budgetCode: requests[index].budgetCode,
              authorName: requests[index].authorName
            });
          });
        });
        setAllUpds(upds);

        // 3. Fetch projects for filters
        const projSnap = await getDocs(
          isSuperWithAll
            ? query(collection(db, 'projects'))
            : query(collection(db, 'projects'), where('companyId', '==', targetCompId))
        );
        let projData = projSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (profile.role === 'employee') {
          const allowedIds = profile.assignedProjectIds || [];
          projData = projData.filter(p => allowedIds.includes(p.id));
        }
        setProjects(projData);

        // Extract unique budget codes
        const codes = Array.from(new Set(requests.map(r => r.budgetCode))).filter(Boolean) as string[];
        setBudgetCodes(codes.sort());

      } catch (e) {
        console.error(e);
        toast.error('Ошибка загрузки данных аналитики');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [profile, selectedCompanyId]);

  const handleExportUpdArchive = () => {
    const ws = XLSX.utils.json_to_sheet(allUpds.map(u => ({
      '№ Заявки': sanitizeSpreadsheetCell(u.requestNumber || ''),
      'Название': sanitizeSpreadsheetCell(u.requestTitle || 'Без названия'),
      'Проект': sanitizeSpreadsheetCell(u.projectName || ''),
      'Шифр бюджета': sanitizeSpreadsheetCell(u.budgetCode || ''),
      'Кто создал': sanitizeSpreadsheetCell(u.authorName || ''),
      'Название файла': sanitizeSpreadsheetCell(u.name || ''),
      'Дата завершения': sanitizeSpreadsheetCell(formatDate(u.deliveredAt)),
      'Размер (байт)': u.size || 0,
      'Ссылка': sanitizeSpreadsheetCell(isSafeAttachmentUrl(u.fileUrl) ? u.fileUrl : '')
    })));

    // Auto-fit widths programmatically with padding
    const cols = ['№ Заявки', 'Название', 'Проект', 'Шифр бюджета', 'Кто создал', 'Название файла', 'Дата завершения', 'Размер (байт)', 'Ссылка'];
    const colWidths = cols.map(col => {
      let maxLen = col.length;
      allUpds.forEach(u => {
        const row = {
          '№ Заявки': u.requestNumber ? String(u.requestNumber) : '',
          'Название': u.requestTitle || '',
          'Проект': u.projectName || '',
          'Шифр бюджета': u.budgetCode || '',
          'Кто создал': u.authorName || '',
          'Название файла': u.name || '',
          'Дата завершения': formatDate(u.deliveredAt) || '',
          'Размер (байт)': u.size ? String(u.size) : '0',
          'Ссылка': isSafeAttachmentUrl(u.fileUrl) ? u.fileUrl : ''
        };
        const val = row[col as keyof typeof row];
        if (val) {
          maxLen = Math.max(maxLen, val.toString().length);
        }
      });
      return { wch: Math.min(Math.max(maxLen + 4, 12), 45) };
    });
    ws['!cols'] = colWidths;

    // Set row heights
    const rowHeights = Array(allUpds.length + 1).fill({ hpt: 22 });
    rowHeights[0] = { hpt: 28 };
    ws['!rows'] = rowHeights;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Архив УПД");
    XLSX.writeFile(wb, "Архив_УПД.xlsx");
    toast.success('Реестр сохраненных файлов успешно выгружен!');
  };

  const handleExportUpdStats = () => {
    if (completedRequests.length === 0) {
      toast.error('Нет данных по завершенным заявкам для выгрузки статистики');
      return;
    }

    const sheetData = completedRequests.map(r => {
      const hasUpd = allUpds.some(u => u.requestId === r.id);
      return {
        '№ Заявки': sanitizeSpreadsheetCell(r.number || ''),
        'Дата окончания': sanitizeSpreadsheetCell(formatDate(r.deliveredAt)),
        'Шифр бюджета': sanitizeSpreadsheetCell(r.budgetCode || ''),
        'Название': sanitizeSpreadsheetCell(r.title || 'Без названия'),
        'Кто создал': sanitizeSpreadsheetCell(r.authorName || ''),
        'Наличие УПД': hasUpd ? 'Да' : 'Нет'
      };
    });

    const ws = XLSX.utils.json_to_sheet(sheetData);

    // Auto-fit widths programmatically
    const cols = ['№ Заявки', 'Дата окончания', 'Шифр бюджета', 'Название', 'Кто создал', 'Наличие УПД'];
    const colWidths = cols.map(col => {
      let maxLen = col.length;
      sheetData.forEach(row => {
        const val = row[col as keyof typeof row];
        if (val) {
          maxLen = Math.max(maxLen, val.toString().length);
        }
      });
      return { wch: Math.min(Math.max(maxLen + 4, 12), 50) };
    });
    ws['!cols'] = colWidths;

    // Set row heights
    const rowHeights = Array(sheetData.length + 1).fill({ hpt: 22 });
    rowHeights[0] = { hpt: 28 }; // Header taller
    ws['!rows'] = rowHeights;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Статистика наличия УПД");
    XLSX.writeFile(wb, `Статистика_УПД_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('Статистика по наличию УПД выгружена!');
  };

  const handleExportSupplyAnalytics = () => {
    const filtered = completedRequests.filter(r => {
      const matchProj = selectedProject === 'all' || r.projectId === selectedProject;
      const matchCode = selectedBudgetCode === 'all' || r.budgetCode === selectedBudgetCode;
      
      if (exportAllPeriod) {
        return matchProj && matchCode;
      }

      const matchStart = !startDate || new Date(r.deliveredAt) >= new Date(startDate);
      const matchEnd = !endDate || new Date(r.deliveredAt) <= new Date(endDate);
      return matchProj && matchCode && matchStart && matchEnd;
    });

    if (filtered.length === 0) {
      toast.error('Нет данных для выгрузки по выбранным фильтрам');
      return;
    }

    const sheetData = filtered.map(r => ({
      'Номер': sanitizeSpreadsheetCell(r.number || ''),
      'Название': sanitizeSpreadsheetCell(r.title || 'Без названия'),
      'Проект': sanitizeSpreadsheetCell(r.projectName || ''),
      'Шифр (Код)': sanitizeSpreadsheetCell(r.budgetCode || ''),
      'Дата поставки': sanitizeSpreadsheetCell(formatDate(r.deliveredAt)),
      'Автор': sanitizeSpreadsheetCell(r.authorName || ''),
      'Тип доставки':
        r.deliveryType === 'forced_close'
          ? 'Частичная (закрыта принудительно)'
          : r.deliveryType === 'partial_completed'
          ? 'Полная (довоз 100%)'
          : r.deliveryType === 'full'
          ? 'Полная'
          : 'Частичная',
      'Принял': sanitizeSpreadsheetCell(r.deliveredBy || '')
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData);

    const cols = ['Номер', 'Название', 'Проект', 'Шифр (Код)', 'Дата поставки', 'Автор', 'Тип доставки', 'Принял'];
    const colWidths = cols.map(col => {
      let maxLen = col.length;
      sheetData.forEach(row => {
        const val = row[col as keyof typeof row];
        if (val) {
          maxLen = Math.max(maxLen, val.toString().length);
        }
      });
      return { wch: Math.min(Math.max(maxLen + 4, 12), 50) };
    });
    ws['!cols'] = colWidths;

    // Set row heights
    const rowHeights = Array(sheetData.length + 1).fill({ hpt: 22 });
    rowHeights[0] = { hpt: 28 }; // Header taller
    ws['!rows'] = rowHeights;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Аналитика поставок");
    XLSX.writeFile(wb, `Аналитика_поставок_${exportAllPeriod ? 'весь_период' : new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('Аналитика поставок выгружена!');
  };

  const getFilteredUpdsForExport = () => {
    return allUpds.filter(upd => {
      const matchProj = updSelectedProject === 'all' || upd.projectId === updSelectedProject;
      const matchCode = updSelectedBudgetCode === 'all' || upd.budgetCode === updSelectedBudgetCode;
      
      if (updExportAllPeriod) {
        return matchProj && matchCode;
      }

      const matchStart = !updStartDate || (upd.deliveredAt && new Date(upd.deliveredAt) >= new Date(updStartDate));
      const matchEnd = !updEndDate || (upd.deliveredAt && new Date(upd.deliveredAt) <= new Date(updEndDate));
      return matchProj && matchCode && matchStart && matchEnd;
    });
  };

  const handleExportFilteredUpdArchive = () => {
    const filtered = getFilteredUpdsForExport();
    if (filtered.length === 0) {
      toast.error('Нет документов УПД для выгрузки по выбранным фильтрам');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(filtered.map(u => ({
      '№ Заявки': sanitizeSpreadsheetCell(u.requestNumber || ''),
      'Название': sanitizeSpreadsheetCell(u.requestTitle || 'Без названия'),
      'Проект': sanitizeSpreadsheetCell(u.projectName || ''),
      'Шифр бюджета': sanitizeSpreadsheetCell(u.budgetCode || ''),
      'Кто создал': sanitizeSpreadsheetCell(u.authorName || ''),
      'Название файла': sanitizeSpreadsheetCell(u.name || ''),
      'Дата завершения': sanitizeSpreadsheetCell(formatDate(u.deliveredAt)),
      'Размер (байт)': u.size || 0,
      'Ссылка': sanitizeSpreadsheetCell(isSafeAttachmentUrl(u.fileUrl) ? u.fileUrl : '')
    })));

    // Auto-fit widths programmatically with padding
    const cols = ['№ Заявки', 'Название', 'Проект', 'Шифр бюджета', 'Кто создал', 'Название файла', 'Дата завершения', 'Размер (байт)', 'Ссылка'];
    const colWidths = cols.map(col => {
      let maxLen = col.length;
      filtered.forEach(u => {
        const row = {
          '№ Заявки': u.requestNumber ? String(u.requestNumber) : '',
          'Название': u.requestTitle || '',
          'Проект': u.projectName || '',
          'Шифр бюджета': u.budgetCode || '',
          'Кто создал': u.authorName || '',
          'Название файла': u.name || '',
          'Дата завершения': formatDate(u.deliveredAt) || '',
          'Размер (байт)': u.size ? String(u.size) : '0',
          'Ссылка': isSafeAttachmentUrl(u.fileUrl) ? u.fileUrl : ''
        };
        const val = row[col as keyof typeof row];
        if (val) {
          maxLen = Math.max(maxLen, val.toString().length);
        }
      });
      return { wch: Math.min(Math.max(maxLen + 4, 12), 45) };
    });
    ws['!cols'] = colWidths;

    // Set row heights
    const rowHeights = Array(filtered.length + 1).fill({ hpt: 22 });
    rowHeights[0] = { hpt: 28 };
    ws['!rows'] = rowHeights;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Архив УПД");
    XLSX.writeFile(wb, `Архив_УПД_${updExportAllPeriod ? 'весь_период' : new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('Реестр сохраненных файлов успешно выгружен!');
  };

  const handleDownloadFilteredUpdFiles = () => {
    const filtered = getFilteredUpdsForExport().filter(u => isSafeAttachmentUrl(u.fileUrl || u.url));
    if (filtered.length === 0) {
      toast.error('Нет безопасных файлов УПД для скачивания по выбранным фильтрам');
      return;
    }

    toast.success(`Начата загрузка файлов (${filtered.length} шт.)...`, { duration: 4000 });

    filtered.forEach((upd, idx) => {
      const safeHref = upd.fileUrl || upd.url;
      if (!isSafeAttachmentUrl(safeHref)) return;
      setTimeout(() => {
        const link = document.createElement('a');
        link.href = safeHref;
        link.download = upd.name || `upd_file_${idx}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }, idx * 600);
    });
  };
    
  const handleDeleteUpd = async (upd: any) => {
    if (!profile || (profile.role !== 'admin' && profile.role !== 'super_admin')) {
      toast.error('У вас нет прав для удаления документов');
      return;
    }

    try {
      await deleteDoc(doc(db, `requests/${upd.requestId}/attachments`, upd.id));
      setAllUpds(prev => prev.filter(u => u.id !== upd.id));
      toast.success('Документ из архива удален');
    } catch (e) {
      console.error(e);
      toast.error('Ошибка при удалении');
    }
  };

  const formatSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getFileType = (name: string) => {
    const ext = name.split('.').pop()?.toUpperCase();
    return ext || 'FILE';
  };

  const getSupplyStats = () => {
    const stats: Record<string, number> = {};
    completedRequests.forEach(r => {
      if (r.budgetCode) {
        stats[r.budgetCode] = (stats[r.budgetCode] || 0) + 1;
      }
    });
    return Object.entries(stats).map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count);
  };



  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="w-12 h-12 border-4 border-slate-200 border-t-primary-900 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
            <BarChart3 className="w-8 h-8 text-primary-900" /> Аналитика
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Архив документов и статистика поставок по объектам.</p>
        </div>
      </div>

      {/* Grid of 2 Main Blocks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Block 1: UPD Archive */}
        <div className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2.5">
              <FileCheck2 className="w-5 h-5 text-emerald-500" /> Архив УПД
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="p-5 bg-emerald-500/5 dark:bg-emerald-500/10 rounded-2xl border border-emerald-100/50 dark:border-emerald-950/30">
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400 mb-2">
                <FileCode className="w-5 h-5" />
                <span className="text-[10px] font-black uppercase tracking-widest opacity-85">Документов УПД</span>
              </div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400">{allUpds.length}</div>
            </div>
            <div className="p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-100/80 dark:border-slate-800">
              <div className="flex items-center gap-2.5 text-slate-400 mb-2">
                <HardDrive className="w-5 h-5" />
                <span className="text-[10px] font-black uppercase tracking-widest">Размер архива</span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {formatSize(allUpds.reduce((acc, u) => acc + (u.size || 0), 0))}
              </div>
            </div>
          </div>



          {/* Search bar & file feed */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center justify-between">
              <span>Поиск документов в архиве</span>
              <span className="text-[9px] text-slate-500 font-bold font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                Найдено: {
                  allUpds.filter(upd => {
                    if (!updSearch) return true;
                    const searchLower = updSearch.toLowerCase();
                    return (
                      upd.requestNumber?.toString().toLowerCase().includes(searchLower) ||
                      upd.requestTitle?.toLowerCase().includes(searchLower) ||
                      upd.projectName?.toLowerCase().includes(searchLower) ||
                      upd.budgetCode?.toLowerCase().includes(searchLower) ||
                      upd.authorName?.toLowerCase().includes(searchLower) ||
                      upd.name?.toLowerCase().includes(searchLower)
                    );
                  }).length
                }
              </span>
            </h4>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                value={updSearch}
                onChange={(e) => setUpdSearch(e.target.value)}
                placeholder="Поиск по номеру, шифру, названию, автору..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/85 border border-slate-200/80 dark:border-slate-700/80 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-semibold text-slate-900 dark:text-white"
              />
            </div>

            <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl bg-slate-50/20 dark:bg-slate-900/50 scrollbar-hide">
              {(() => {
                const filteredUpds = allUpds.filter(upd => {
                  if (!updSearch) return true;
                  const searchLower = updSearch.toLowerCase();
                  return (
                    upd.requestNumber?.toString().toLowerCase().includes(searchLower) ||
                    upd.requestTitle?.toLowerCase().includes(searchLower) ||
                    upd.projectName?.toLowerCase().includes(searchLower) ||
                    upd.budgetCode?.toLowerCase().includes(searchLower) ||
                    upd.authorName?.toLowerCase().includes(searchLower) ||
                    upd.name?.toLowerCase().includes(searchLower)
                  );
                });
                return filteredUpds.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs font-bold">
                    Документов УПД не найдено
                  </div>
                ) : (
                  filteredUpds.map((upd) => (
                    <div key={upd.id} className="p-3 hover:bg-white dark:hover:bg-slate-800/50 transition-all group flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[9px] font-black text-primary-950 dark:text-white uppercase tracking-widest bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                              № {upd.requestNumber}
                            </span>
                            {upd.budgetCode && (
                              <span className="text-[9px] font-bold text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/20 px-2 py-0.5 rounded-full uppercase font-mono">
                                {upd.budgetCode}
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs font-black text-slate-900 dark:text-white leading-snug group-hover:text-primary-900 transition-colors truncate" title={upd.requestTitle}>
                            {upd.requestTitle}
                          </h4>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            Проект: <span className="font-bold text-slate-600 dark:text-slate-300">{upd.projectName}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {isSafeAttachmentUrl(upd.fileUrl || upd.url) && (
                            <a 
                              href={upd.fileUrl || upd.url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="w-7 h-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 transition-all"
                              title="Просмотреть"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
                            <button 
                              onClick={() => handleDeleteUpd(upd)}
                              className="w-7 h-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 transition-all cursor-pointer"
                              title="Удалить"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-100/50 dark:border-slate-700/50">
                        <div className="min-w-0 flex-1 pr-2">
                          <p className="text-[10px] font-bold text-slate-800 dark:text-slate-300 truncate">{upd.name}</p>
                          <p className="text-[9px] text-slate-400 font-mono">{formatSize(upd.size)} • {formatDate(upd.deliveredAt)}</p>
                        </div>
                        {isSafeAttachmentUrl(upd.fileUrl || upd.url) ? (
                          <a 
                            href={upd.fileUrl || upd.url} 
                            download={upd.name}
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase hover:bg-emerald-600 hover:text-white transition-all flex items-center gap-1.5"
                          >
                            <Download className="w-2.5 h-2.5" /> Скачать
                          </a>
                        ) : (
                          <span className="text-[9px] font-bold text-slate-400 uppercase px-2">Нет файла</span>
                        )}
                      </div>
                    </div>
                  ))
                );
              })()}
            </div>
          </div>

          {/* UPD Export parameters form */}
          <div className="space-y-4 pt-6 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Параметры выгрузки УПД и файлов</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 font-sans">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Проект</label>
                <select 
                  value={updSelectedProject}
                  onChange={(e) => setUpdSelectedProject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer shadow-sm"
                >
                  <option value="all">Все проекты</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>

              <div className="space-y-1.5 font-sans">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Шифр бюджета</label>
                <select 
                  value={updSelectedBudgetCode}
                  onChange={(e) => setUpdSelectedBudgetCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer shadow-sm"
                >
                  <option value="all">Все шифры</option>
                  {budgetCodes.map(code => <option key={code} value={code}>{code}</option>)}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-y border-slate-100 dark:border-slate-800/50 select-none">
              <label className="flex items-center gap-2 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={updExportAllPeriod}
                  onChange={(e) => setUpdExportAllPeriod(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 bg-white border-slate-300 rounded focus:ring-emerald-500 cursor-pointer dark:bg-slate-800 dark:border-slate-700"
                />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Выгрузить за весь период</span>
              </label>
              
              {!updExportAllPeriod && (
                <div className="flex items-center gap-1.5">
                  <input 
                    type="date"
                    value={updStartDate}
                    onChange={(e) => setUpdStartDate(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer shadow-sm"
                  />
                  <span className="text-xs text-slate-400 font-bold">—</span>
                  <input 
                    type="date"
                    value={updEndDate}
                    onChange={(e) => setUpdEndDate(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer shadow-sm"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button 
                onClick={handleExportFilteredUpdArchive}
                className="w-full py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-800 dark:text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer shadow-sm"
                title="Сформировать Excel реестр УПД по фильтрам"
              >
                <FileText className="w-4 h-4 text-slate-400" /> Выгрузить реестр
              </button>

              <button 
                onClick={handleDownloadFilteredUpdFiles}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer shadow-md shadow-emerald-500/10"
                title="Скачать все файлы УПД по фильтрам"
              >
                <Download className="w-4 h-4" /> Скачать файлы УПД
              </button>
            </div>

            <div className="grid grid-cols-1 pt-2 border-t border-slate-100 dark:border-slate-800/60 font-sans">
              <button 
                onClick={handleExportUpdStats}
                className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 border border-slate-200/50 dark:border-slate-700 text-slate-650 dark:text-slate-300 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer active:scale-95 text-center"
              >
                Выгрузить общую статистику УПД
              </button>
            </div>
          </div>
        </div>

        {/* Block 2: Supply Analytics */}
        <div className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2.5">
              <TrendingUp className="w-5 h-5 text-indigo-500" /> Аналитика поставок
            </h3>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-5 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-2xl border border-indigo-100/50 dark:border-indigo-950/30">
              <div className="flex items-center gap-2.5 text-indigo-600 dark:text-indigo-400 mb-2">
                <Box className="w-5 h-5" />
                <span className="text-[10px] font-black uppercase tracking-widest opacity-85">Всего заявок</span>
              </div>
              <div className="text-2xl font-black text-indigo-700 dark:text-indigo-400">{completedRequests.length}</div>
            </div>
            <div className="p-5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-100/80 dark:border-slate-800">
              <div className="flex items-center gap-2.5 text-slate-400 mb-2">
                <ClipboardList className="w-5 h-5" />
                <span className="text-[10px] font-black uppercase tracking-widest">Объектов активно</span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">{projects.length}</div>
            </div>
          </div>



          {/* Quick Summary list by Budget Code */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Кол-во заявок по разделам</h4>
            <div className="space-y-2">
              {getSupplyStats().slice(0, 3).map(({ code, count }) => (
                <div key={code} className="flex items-center justify-between p-2.5 bg-slate-50/50 dark:bg-slate-800/30 rounded-xl group hover:bg-slate-55 transition-all border border-slate-100/30 dark:border-slate-800/50">
                   <div className="flex items-center gap-3">
                     <div className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center text-[9px] font-black text-slate-400 group-hover:text-primary-950 border border-slate-100 dark:border-slate-700 shadow-sm uppercase tracking-tighter">
                       {code.slice(0, 2)}
                     </div>
                     <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{code}</span>
                   </div>
                   <div className="flex items-center gap-2">
                     <span className="text-xs font-black text-slate-900 dark:text-white">{count} заков</span>
                     <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:translate-x-0.5 transition-transform" />
                   </div>
                </div>
              ))}
            </div>
          </div>

          {/* Excel Export filters section */}
          <div className="space-y-4 pt-6 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Параметры выгрузки отчетов по поставкам</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 font-sans">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Проект</label>
                <select 
                  value={selectedProject}
                  onChange={(e) => setSelectedProject(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer shadow-sm"
                >
                  <option value="all">Все проекты</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>

              <div className="space-y-1.5 font-sans">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Шифр бюджета</label>
                <select 
                  value={selectedBudgetCode}
                  onChange={(e) => setSelectedBudgetCode(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer shadow-sm"
                >
                  <option value="all">Все шифры</option>
                  {budgetCodes.map(code => <option key={code} value={code}>{code}</option>)}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-y border-slate-100 dark:border-slate-800/50 select-none">
              <label className="flex items-center gap-2 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={exportAllPeriod}
                  onChange={(e) => setExportAllPeriod(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 bg-white border-slate-300 rounded focus:ring-indigo-500 cursor-pointer dark:bg-slate-800 dark:border-slate-700"
                />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Выгрузить за весь период</span>
              </label>
              
              {!exportAllPeriod && (
                <div className="flex items-center gap-1.5">
                  <input 
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer shadow-sm"
                  />
                  <span className="text-xs text-slate-400 font-bold">—</span>
                  <input 
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700/50 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer shadow-sm"
                  />
                </div>
              )}
            </div>

            <button 
              onClick={handleExportSupplyAnalytics}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer shadow-md shadow-indigo-500/10"
              title="Выгрузить отчёт по поставкам"
            >
              <Download className="w-4 h-4" /> {exportAllPeriod ? 'Выгрузить отчет за весь период' : 'Выгрузить отчёт за период'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
