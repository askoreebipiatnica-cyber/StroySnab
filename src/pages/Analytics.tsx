import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  HardDrive,
  Wallet,
  Loader2
} from 'lucide-react';
import {
  formatDate,
  cn,
  isSafeAttachmentUrl,
  sanitizeSpreadsheetCell,
  formatUpdReference,
  formatUpdSummary,
  fetchAttachmentBlob,
  downloadAttachmentFile,
  resolvePreviewUrls
} from '../lib/utils';
import {
  canProfileViewBudget,
  parseBudgetAmount,
  formatRub
} from '../lib/budget';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';

function isInDateRange(rawDate: string | undefined, start: string, end: string): boolean {
  if (!start && !end) return true;
  if (!rawDate) return false;
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return false;
  if (start) {
    const startD = new Date(`${start}T00:00:00`);
    if (d < startD) return false;
  }
  if (end) {
    const endD = new Date(`${end}T23:59:59.999`);
    if (d > endD) return false;
  }
  return true;
}

export default function Analytics() {
  const { profile, selectedCompanyId } = useAuth();
  const canViewBudget = canProfileViewBudget(profile);
  const [completedRequests, setCompletedRequests] = useState<any[]>([]);
  const [allUpds, setAllUpds] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingUpds, setDownloadingUpds] = useState(false);
  const [previewUrlMap, setPreviewUrlMap] = useState<Record<string, string>>({});
  const [previewResolving, setPreviewResolving] = useState(false);
  const [previewRefreshTick, setPreviewRefreshTick] = useState(0);
  const previewResolvedAtRef = useRef<number>(0);
  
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
        // 1. Fetch completed (delivered) and partial requests without composite index dependency
        const q = isSuperWithAll
          ? query(collection(db, 'requests'))
          : query(collection(db, 'requests'), where('companyId', '==', targetCompId));
        const snap = await getDocs(q);
        let requests = (snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[])
          .filter(r => r.status === 'delivered' || r.status === 'partial')
          .sort((a, b) =>
            String(b.deliveredAt || b.lastPartialDeliveryAt || b.updatedAt || '').localeCompare(
              String(a.deliveredAt || a.lastPartialDeliveryAt || a.updatedAt || '')
            )
          );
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
          const req = requests[index];
          snap.docs.forEach(docSnap => {
            const docData = docSnap.data();
            upds.push({ 
              id: docSnap.id, 
              ...docData,
              fileUrl: docData.fileUrl || docData.url || '',
              updNumber: docData.updNumber || '',
              updDate: docData.updDate || '',
              createdAt: docData.createdAt || '',
              requestId: req.id,
              requestStatus: req.status,
              projectId: req.projectId || '',
              requestNumber: req.number,
              requestTitle: req.title,
              projectName: req.projectName,
              deliveredAt: req.deliveredAt || req.lastPartialDeliveryAt || docData.createdAt || '',
              budgetCode: req.budgetCode,
              authorName: req.authorName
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

  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        allUpds.length > 0 &&
        previewResolvedAtRef.current > 0 &&
        Date.now() - previewResolvedAtRef.current > 20 * 60 * 1000
      ) {
        setPreviewRefreshTick((t) => t + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [allUpds.length]);

  useEffect(() => {
    let cancelled = false;
    let createdBlobUrls: string[] = [];

    const rawUrls = allUpds
      .map((u) => String(u.fileUrl || u.url || '').trim())
      .filter((u) => u.length > 0);

    if (rawUrls.length === 0) {
      setPreviewUrlMap({});
      setPreviewResolving(false);
      return;
    }

    setPreviewResolving(true);
    resolvePreviewUrls(rawUrls)
      .then(({ map, blobUrls }) => {
        if (cancelled) {
          blobUrls.forEach((b) => URL.revokeObjectURL(b));
          return;
        }
        createdBlobUrls = blobUrls;
        previewResolvedAtRef.current = Date.now();
        setPreviewUrlMap(map);
      })
      .finally(() => {
        if (!cancelled) {
          setPreviewResolving(false);
        }
      });

    return () => {
      cancelled = true;
      createdBlobUrls.forEach((b) => URL.revokeObjectURL(b));
    };
  }, [allUpds, previewRefreshTick]);

  const updsByRequestId = useMemo(() => {
    const map: Record<string, any[]> = {};
    allUpds.forEach((u) => {
      if (!u.requestId) return;
      if (!map[u.requestId]) map[u.requestId] = [];
      map[u.requestId].push(u);
    });
    return map;
  }, [allUpds]);

  const totalSuppliedAmount = useMemo(() => {
    if (!canViewBudget) return 0;
    return completedRequests.reduce((sum, r) => sum + (parseBudgetAmount(r.totalCost) ?? 0), 0);
  }, [canViewBudget, completedRequests]);

  const filteredUpdsForSearch = useMemo(() => {
    if (!updSearch.trim()) return allUpds;
    const searchLower = updSearch.trim().toLowerCase();
    return allUpds.filter(upd =>
      upd.requestNumber?.toString().toLowerCase().includes(searchLower) ||
      upd.requestTitle?.toLowerCase().includes(searchLower) ||
      upd.projectName?.toLowerCase().includes(searchLower) ||
      upd.budgetCode?.toLowerCase().includes(searchLower) ||
      upd.authorName?.toLowerCase().includes(searchLower) ||
      upd.name?.toLowerCase().includes(searchLower) ||
      upd.updNumber?.toLowerCase().includes(searchLower) ||
      formatUpdReference(upd).toLowerCase().includes(searchLower)
    );
  }, [allUpds, updSearch]);

  const handleExportUpdStats = () => {
    if (completedRequests.length === 0) {
      toast.error('Нет данных по завершенным заявкам для выгрузки статистики');
      return;
    }

    const sheetData = completedRequests.map(r => {
      const reqUpds = updsByRequestId[r.id] || [];
      const hasUpd = reqUpds.length > 0;
      const effectiveDate = r.deliveredAt || r.lastPartialDeliveryAt || '';
      return {
        '№ Заявки': sanitizeSpreadsheetCell(r.number || ''),
        'Дата окончания': sanitizeSpreadsheetCell(formatDate(effectiveDate)),
        'Шифр бюджета': sanitizeSpreadsheetCell(r.budgetCode || ''),
        'Название': sanitizeSpreadsheetCell(r.title || 'Без названия'),
        'Кто создал': sanitizeSpreadsheetCell(r.authorName || ''),
        'Наличие УПД': hasUpd ? 'Да' : 'Нет',
        'Дата и № УПД': sanitizeSpreadsheetCell(hasUpd ? formatUpdSummary(reqUpds) : '')
      };
    });

    const ws = XLSX.utils.json_to_sheet(sheetData);

    const cols = ['№ Заявки', 'Дата окончания', 'Шифр бюджета', 'Название', 'Кто создал', 'Наличие УПД', 'Дата и № УПД'];
    const colWidths = cols.map(col => {
      let maxLen = col.length;
      sheetData.forEach(row => {
        const val = row[col as keyof typeof row];
        if (val) {
          maxLen = Math.max(maxLen, val.toString().length);
        }
      });
      return { wch: Math.min(Math.max(maxLen + 4, 12), 55) };
    });
    ws['!cols'] = colWidths;

    const rowHeights = Array(sheetData.length + 1).fill({ hpt: 22 });
    rowHeights[0] = { hpt: 28 };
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

      const effectiveDate = r.deliveredAt || r.lastPartialDeliveryAt || '';
      return matchProj && matchCode && isInDateRange(effectiveDate, startDate, endDate);
    });

    if (filtered.length === 0) {
      toast.error('Нет данных для выгрузки по выбранным фильтрам');
      return;
    }

    let totalSum = 0;
    const sheetData: Record<string, any>[] = filtered.map(r => {
      const reqUpds = updsByRequestId[r.id] || [];
      const hasUpd = reqUpds.length > 0;
      const effectiveDate = r.deliveredAt || r.lastPartialDeliveryAt || '';
      const parsedCost = canViewBudget ? parseBudgetAmount(r.totalCost) : null;
      if (canViewBudget && parsedCost !== null) {
        totalSum += parsedCost;
      }

      const deliveryTypeLabel =
        r.deliveryType === 'forced_close'
          ? 'Частичная (закрыта принудительно)'
          : r.deliveryType === 'partial_completed'
          ? 'Полная (довоз 100%)'
          : r.deliveryType === 'full'
          ? 'Полная'
          : 'Частичная';

      return {
        'Номер': sanitizeSpreadsheetCell(r.number || ''),
        'Название': sanitizeSpreadsheetCell(r.title || 'Без названия'),
        'Проект': sanitizeSpreadsheetCell(r.projectName || ''),
        'Шифр (Код)': sanitizeSpreadsheetCell(r.budgetCode || ''),
        'Дата поставки': sanitizeSpreadsheetCell(formatDate(effectiveDate)),
        'Автор': sanitizeSpreadsheetCell(r.authorName || ''),
        'Тип доставки': deliveryTypeLabel,
        'Принял': sanitizeSpreadsheetCell(r.deliveredBy || r.lastDeliveredBy || ''),
        'Наличие УПД': hasUpd ? 'Да' : 'Нет',
        'Дата и № УПД': sanitizeSpreadsheetCell(hasUpd ? formatUpdSummary(reqUpds) : ''),
        ...(canViewBudget
          ? { 'Сумма (₽)': parsedCost !== null ? Math.round(parsedCost * 100) / 100 : '' }
          : {})
      };
    });

    if (canViewBudget) {
      sheetData.push({
        'Номер': 'ИТОГО',
        'Название': '',
        'Проект': '',
        'Шифр (Код)': '',
        'Дата поставки': '',
        'Автор': '',
        'Тип доставки': '',
        'Принял': '',
        'Наличие УПД': '',
        'Дата и № УПД': '',
        'Сумма (₽)': Math.round(totalSum * 100) / 100
      });
    }

    const ws = XLSX.utils.json_to_sheet(sheetData);

    const cols = [
      'Номер',
      'Название',
      'Проект',
      'Шифр (Код)',
      'Дата поставки',
      'Автор',
      'Тип доставки',
      'Принял',
      'Наличие УПД',
      'Дата и № УПД',
      ...(canViewBudget ? ['Сумма (₽)'] : [])
    ];
    const colWidths = cols.map(col => {
      let maxLen = col.length;
      sheetData.forEach(row => {
        const val = row[col];
        if (val !== undefined && val !== null && val !== '') {
          maxLen = Math.max(maxLen, String(val).length);
        }
      });
      return { wch: Math.min(Math.max(maxLen + 4, 12), 55) };
    });
    ws['!cols'] = colWidths;

    const rowHeights = Array(sheetData.length + 1).fill({ hpt: 22 });
    rowHeights[0] = { hpt: 28 };
    if (canViewBudget) {
      rowHeights[rowHeights.length - 1] = { hpt: 26 };
    }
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

      const effectiveDate = upd.updDate || upd.deliveredAt || upd.createdAt || '';
      return matchProj && matchCode && isInDateRange(effectiveDate, updStartDate, updEndDate);
    });
  };

  const handleDownloadFilteredUpdFiles = async () => {
    if (downloadingUpds) return;
    const filtered = getFilteredUpdsForExport().filter(u => isSafeAttachmentUrl(u.fileUrl || u.url));
    if (filtered.length === 0) {
      toast.error('Нет доступных файлов УПД для скачивания по выбранным фильтрам');
      return;
    }

    setDownloadingUpds(true);
    try {
      if (filtered.length === 1) {
        const single = filtered[0];
        const safeHref = single.fileUrl || single.url;
        const safeName = single.name || `upd_${single.requestNumber || 'file'}`;
        await downloadAttachmentFile(safeHref, safeName);
        toast.success(`Файл «${safeName}» скачан`);
        return;
      }

      const zip = new JSZip();
      const usedNames = new Set<string>();
      let addedCount = 0;
      let failedCount = 0;

      for (let idx = 0; idx < filtered.length; idx++) {
        const upd = filtered[idx];
        const safeHref = upd.fileUrl || upd.url;
        try {
          const blob = await fetchAttachmentBlob(safeHref);
          const reqPart = String(upd.requestNumber || upd.requestId || idx + 1).replace(/[\\/:*?"<>|]+/g, '_');
          const origName = String(upd.name || `upd_${idx + 1}`).replace(/[\\/:*?"<>|]+/g, '_');
          let candidate = `Заявка_${reqPart}_${origName}`;
          let counter = 2;
          while (usedNames.has(candidate.toLowerCase())) {
            const dotIdx = origName.lastIndexOf('.');
            const base = dotIdx > 0 ? origName.slice(0, dotIdx) : origName;
            const ext = dotIdx > 0 ? origName.slice(dotIdx) : '';
            candidate = `Заявка_${reqPart}_${base}_${counter}${ext}`;
            counter++;
          }
          usedNames.add(candidate.toLowerCase());
          zip.file(candidate, blob);
          addedCount++;
        } catch (err) {
          console.warn('Skipped UPD file during ZIP export:', upd.name, err);
          failedCount++;
        }
      }

      if (addedCount === 0) {
        toast.error('Не удалось скачать выбранные файлы УПД');
        return;
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const objectUrl = URL.createObjectURL(zipBlob);
      const archiveName = `УПД_архив_${updExportAllPeriod ? 'весь_период' : new Date().toISOString().split('T')[0]}.zip`;
      try {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = archiveName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } finally {
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      }

      if (failedCount > 0) {
        toast.success(`Архив скачан (${addedCount} шт.), пропущено недоступных: ${failedCount}`);
      } else {
        toast.success(`Архив УПД скачан (${addedCount} шт.)`);
      }
    } catch (err: any) {
      console.error('Error downloading UPD files:', err);
      toast.error(err?.message || 'Ошибка при скачивании файлов УПД');
    } finally {
      setDownloadingUpds(false);
    }
  };

  const handleDownloadSingleUpd = async (upd: any) => {
    const safeHref = upd.fileUrl || upd.url;
    if (!isSafeAttachmentUrl(safeHref)) {
      toast.error('Файл УПД недоступен');
      return;
    }
    try {
      await downloadAttachmentFile(safeHref, upd.name || 'upd_document');
    } catch (err: any) {
      toast.error(err?.message || 'Ошибка при скачивании файла');
    }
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
                Найдено: {filteredUpdsForSearch.length}
              </span>
            </h4>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                value={updSearch}
                onChange={(e) => setUpdSearch(e.target.value)}
                placeholder="Поиск по № заявки, № УПД, шифру, названию..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/85 border border-slate-200/80 dark:border-slate-700/80 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-semibold text-slate-900 dark:text-white"
              />
            </div>

            <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl bg-slate-50/20 dark:bg-slate-900/50 scrollbar-hide">
              {filteredUpdsForSearch.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs font-bold">
                  Документов УПД не найдено
                </div>
              ) : (
                filteredUpdsForSearch.map((upd) => {
                  const updRef = formatUpdReference(upd);
                  const rawUrl = String(upd.fileUrl || upd.url || '').trim();
                  const hasSafeUrl = isSafeAttachmentUrl(rawUrl);
                  const previewHref = hasSafeUrl
                    ? previewUrlMap[rawUrl] ||
                      (rawUrl.toLowerCase().startsWith('http://') || rawUrl.toLowerCase().startsWith('https://')
                        ? rawUrl
                        : '')
                    : '';
                  const isBlobPreview = previewHref.startsWith('blob:');
                  return (
                    <div key={upd.id} className="p-3 hover:bg-white dark:hover:bg-slate-800/50 transition-all group flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[9px] font-black text-primary-950 dark:text-white uppercase tracking-widest bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                              № {upd.requestNumber}
                            </span>
                            {updRef !== '—' && (
                              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full font-mono">
                                УПД {updRef}
                              </span>
                            )}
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
                          {hasSafeUrl && previewHref ? (
                            <a
                              href={previewHref}
                              target="_blank"
                              rel={isBlobPreview ? undefined : 'noopener noreferrer'}
                              className="w-7 h-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 transition-all"
                              title="Просмотреть в новой вкладке"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </a>
                          ) : hasSafeUrl && previewResolving ? (
                            <span
                              className="w-7 h-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center text-slate-300"
                              title="Подготовка просмотра..."
                            >
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            </span>
                          ) : hasSafeUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewRefreshTick((t) => t + 1);
                                toast('Обновляем ссылку для просмотра...');
                              }}
                              className="w-7 h-7 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-center text-slate-400 hover:text-emerald-600 transition-all cursor-pointer"
                              title="Обновить ссылку для просмотра"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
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
                          <p className="text-[9px] text-slate-400 font-mono">{formatSize(upd.size)} • {formatDate(upd.updDate || upd.deliveredAt || upd.createdAt)}</p>
                        </div>
                        {hasSafeUrl ? (
                          <button 
                            type="button"
                            onClick={() => handleDownloadSingleUpd(upd)}
                            className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase hover:bg-emerald-600 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-2.5 h-2.5" /> Скачать
                          </button>
                        ) : (
                          <span className="text-[9px] font-bold text-slate-400 uppercase px-2">Нет файла</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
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

            <div className="pt-2">
              <button 
                onClick={handleDownloadFilteredUpdFiles}
                disabled={downloadingUpds}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-wait text-white rounded-xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer shadow-md shadow-emerald-500/10"
                title="Скачать файлы УПД по выбранным фильтрам (несколько файлов упаковываются в ZIP-архив)"
              >
                {downloadingUpds ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Формируем загрузку...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" /> Скачать файлы УПД
                  </>
                )}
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
          <div className={cn('grid gap-4', canViewBudget ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2')}>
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
            {canViewBudget && (
              <div className="p-5 bg-emerald-500/5 dark:bg-emerald-500/10 rounded-2xl border border-emerald-100/60 dark:border-emerald-950/30 col-span-2 sm:col-span-1">
                <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400 mb-2">
                  <Wallet className="w-5 h-5" />
                  <span className="text-[10px] font-black uppercase tracking-widest opacity-85">Сумма поставок</span>
                </div>
                <div className="text-lg font-black text-emerald-700 dark:text-emerald-300 font-mono tabular-nums leading-tight">
                  {formatRub(totalSuppliedAmount)}
                </div>
              </div>
            )}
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
