import { useEffect, useState, useRef, useMemo } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  addDoc,
  updateDoc,
  writeBatch,
  onSnapshot,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/localClient';
import { useAuth } from '../hooks/useAuth';
import { Link } from 'react-router-dom';
import { 
  Plus, 
  Search, 
  Filter, 
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Download,
  Check,
  X,
  UserCheck,
  ShieldCheck,
  ChevronUp,
  Package2,
  PackageCheck,
  Trash2,
  CheckCircle2,
  Mail,
  MessageSquare,
  Building2,
  Truck,
  Calendar,
  RotateCcw,
  SlidersHorizontal,
  Layers,
  Receipt,
  UserCog,
  FileSpreadsheet,
  Coins,
  AlertTriangle
} from 'lucide-react';
import { formatDate, cn, sanitizeSpreadsheetCell, formatUpdSummary } from '../lib/utils';
import {
  canProfileViewBudget,
  formatRub,
  evaluateBudget,
  calculateProjectSpend,
  normalizeBudgetCodeKey,
  parseBudgetAmount,
} from '../lib/budget';
import { downloadRequestTemplate } from '../lib/excelImport';
import { createNotification } from '../lib/notifications';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import DeliveryModal from '../components/DeliveryModal';
import ProcurementModal from '../components/ProcurementModal';
import ReassignProcurementModal from '../components/ReassignProcurementModal';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';

interface StatusBadgeProps {
  status: string;
  statusColors: any;
  statusLabels: any;
  className?: string;
}

function StatusBadge({ status, statusColors, statusLabels, className }: StatusBadgeProps) {
  const [pulse, setPulse] = useState(false);
  const prevStatus = useRef<string | null>(null);

  useEffect(() => {
    if (prevStatus.current !== null && prevStatus.current !== status) {
      setPulse(true);
      const timer = setTimeout(() => {
        setPulse(false);
      }, 3000); // Длительность пульсации 3 секунды
      return () => clearTimeout(timer);
    }
    prevStatus.current = status;
  }, [status]);

  return (
    <span className="relative inline-flex items-center max-w-full">
      <span 
        title={statusLabels[status] || status}
        className={cn(
          "inline-flex items-center font-black uppercase tracking-wider leading-none max-w-full truncate transition-all duration-300",
          statusColors[status] || 'bg-slate-100 text-slate-600',
          pulse && "scale-105 shadow-md ring-2 ring-primary-500 dark:ring-primary-400 animate-pulse",
          className
        )}
      >
        <span className="truncate">{statusLabels[status] || status}</span>
      </span>
      {pulse && (
        <span className="absolute -inset-1 rounded-full bg-primary-500/40 animate-ping pointer-events-none" />
      )}
    </span>
  );
}

export default function Requests() {
  const { profile, selectedCompanyId } = useAuth();
  const canViewBudget = canProfileViewBudget(profile);
  const [requests, setRequests] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [budgetCodes, setBudgetCodes] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [requestSupplierMap, setRequestSupplierMap] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    number: '',
    title: '',
    budgetCode: '',
    date: '',
    author: ''
  });
  const [quickFilters, setQuickFilters] = useState<{
    projectId: string;
    supplier: string;
    datePreset: 'all' | 'today' | '7days' | '30days' | 'thisMonth' | 'custom';
    startDate: string;
    endDate: string;
    dateField: 'createdAt' | 'deliveryDate';
  }>({
    projectId: '',
    supplier: '',
    datePreset: 'all',
    startDate: '',
    endDate: '',
    dateField: 'createdAt'
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedItems, setExpandedItems] = useState<any[]>([]);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  const [creationNotification, setCreationNotification] = useState<{
    number: string;
    title: string;
    projectName: string;
    email: string;
    phone: string;
    emailSent: boolean;
    smsSent: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem('new_request_created_details');
      if (stored) {
        const decoded = JSON.parse(stored);
        setCreationNotification(decoded);
        sessionStorage.removeItem('new_request_created_details');
      }
    } catch (e) {
      console.error('Error parsing new_request_created_details:', e);
    }
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false);
  const [bulkRejectTargets, setBulkRejectTargets] = useState<any[]>([]);
  const [sortBy, setSortBy] = useState<'createdAt' | 'deliveryDate'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Deletion Confirmation State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<any[]>([]);

  const canDeleteRequest = (request: any) => {
    if (!profile) return false;
    if (profile.role === 'admin' || profile.role === 'super_admin') return true;
    return request.status === 'draft' && (request.authorId === profile.uid || request.userId === profile.uid);
  };

  const [deleteRequestModalOpen, setDeleteRequestModalOpen] = useState(false);
  const [requestToDelete, setRequestToDelete] = useState<any | null>(null);

  const handleOpenDelete = (request: any) => {
    setRequestToDelete(request);
    setDeleteRequestModalOpen(true);
  };

  const deleteRequestCascade = async (requestId: string) => {
    const [itemsSnap, attachmentsSnap, logsSnap] = await Promise.all([
      getDocs(collection(db, `requests/${requestId}/items`)),
      getDocs(collection(db, `requests/${requestId}/attachments`)),
      getDocs(collection(db, `requests/${requestId}/logs`)),
    ]);

    // Delete subcollection documents before the parent document so security rules
    // evaluating getRequestData(requestId) continue to resolve the parent request.
    const allRefs = [
      ...itemsSnap.docs.map((d) => d.ref),
      ...attachmentsSnap.docs.map((d) => d.ref),
      ...logsSnap.docs.map((d) => d.ref),
      doc(db, 'requests', requestId),
    ];

    const CHUNK_SIZE = 450;
    for (let i = 0; i < allRefs.length; i += CHUNK_SIZE) {
      const chunk = allRefs.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    }
  };

  const handleBulkDeleteClick = async () => {
    const targets = requests.filter(r => selectedIds.includes(r.id) && canDeleteRequest(r));
    if (targets.length === 0) {
      toast.error('Нет подходящих заявок для удаления');
      return;
    }
    const loadingToast = toast.loading(`Удаление заявок... (${targets.length})`);
    try {
      await Promise.all(targets.map((r) => deleteRequestCascade(r.id)));
      toast.dismiss(loadingToast);
      toast.success(`Успешно удалено заявок: ${targets.length}`);
      
      const deletedIds = targets.map(t => t.id);
      setSelectedIds(prev => prev.filter(id => !deletedIds.includes(id)));
    } catch (error: any) {
      toast.dismiss(loadingToast);
      toast.error('Ошибка при удалении: ' + (error?.message || 'Недостаточно прав'));
    }
  };

  const confirmDelete = async () => {
    if (!requestToDelete) return;
    const loadingToast = toast.loading('Удаление заявки...');
    try {
      await deleteRequestCascade(requestToDelete.id);
      toast.dismiss(loadingToast);
      toast.success('Заявка успешно удалена!');
      setSelectedIds(prev => prev.filter(id => id !== requestToDelete.id));
    } catch (error: any) {
      toast.dismiss(loadingToast);
      toast.error('Ошибка при удалении: ' + (error?.message || 'Недостаточно прав'));
    } finally {
      setRequestToDelete(null);
    }
  };

  // Delivery Modal State
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [selectedRequestForDelivery, setSelectedRequestForDelivery] = useState<any>(null);
  const [selectedRequestItems, setSelectedRequestItems] = useState<any[]>([]);

  // Procurement Invoice/KP Modal State
  const [procurementModalOpen, setProcurementModalOpen] = useState(false);
  const [selectedRequestForProcurement, setSelectedRequestForProcurement] = useState<any>(null);

  // Reassign Procurement Modal State
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [selectedRequestForReassign, setSelectedRequestForReassign] = useState<any>(null);

  const canManageProcurementRequest = (request: any) => {
    if (!profile) return false;
    if (profile.role === 'admin' || profile.role === 'super_admin') return true;
    const assigneeId = request.workingById || request.procurementUserId || '';
    return Boolean(assigneeId) && assigneeId === profile.uid;
  };

  const handleOpenProcurement = (request: any) => {
    if (!canManageProcurementRequest(request)) {
      toast.error('Загружать счет или КП может только взявший заявку сотрудник или администратор');
      return;
    }
    setSelectedRequestForProcurement(request);
    setProcurementModalOpen(true);
  };

  const handleOpenReassign = (request: any) => {
    if (!canManageProcurementRequest(request)) {
      toast.error('Переназначать заявку может только взявший ее сотрудник или администратор');
      return;
    }
    setSelectedRequestForReassign(request);
    setReassignModalOpen(true);
  };

  const handleTakeInProcurement = async (request: any) => {
    if (!profile) return;
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'requests', request.id), {
        status: 'working',
        workingAt: nowIso,
        updatedAt: nowIso,
        procurementUserId: profile.uid,
        procurementUserName: profile.fullName || profile.email || 'Снабженец',
        procurementUserEmail: profile.email || '',
        workingById: profile.uid,
        workingByName: profile.fullName || profile.email || 'Снабженец',
      });

      await addDoc(collection(db, `requests/${request.id}/logs`), {
        userId: profile.uid,
        userName: profile.fullName || 'Снабженец',
        action: 'в снабжение',
        details: 'Заявка взята в работу снабжения',
        createdAt: nowIso,
      });

      const companyId = request.companyId || profile.companyId || '';
      if (request.authorId && request.authorId !== profile.uid && companyId) {
        await createNotification({
          userId: request.authorId,
          companyId,
          type: 'status_change',
          title: `Заявка №${request.number || ''} взята в работу`,
          message: `Ответственный снабженец: ${profile.fullName || 'Сотрудник'}`,
          link: `/requests/${request.id}`,
        });
      }

      toast.success(`Заявка №${request.number || ''} взята вами в работу`);
    } catch (error: any) {
      toast.error('Ошибка при взятии в работу: ' + (error?.message || 'Неизвестная ошибка'));
    }
  };

  const handleOpenDelivery = async (request: any) => {
    setSelectedRequestForDelivery(request);
    // Fetch items specifically for the modal
    try {
      const snap = await getDocs(collection(db, `requests/${request.id}/items`));
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setSelectedRequestItems(items);
    } catch (e) {
      console.warn('Could not load specific subcollection items, using empty fallback:', e);
      setSelectedRequestItems([]);
    } finally {
      setDeliveryModalOpen(true);
    }
  };

  const [expandedItemsRequestId, setExpandedItemsRequestId] = useState<string | null>(null);

  const fetchItems = async (requestId: string) => {
    setItemsLoading(true);
    try {
      const snap = await getDocs(collection(db, `requests/${requestId}/items`));
      setExpandedItems(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setExpandedItemsRequestId(requestId);
    } catch (e) {
      console.error(e);
    } finally {
      setItemsLoading(false);
    }
  };

  const toggleExpand = (requestId: string) => {
    if (expandedId === requestId) {
      setExpandedId(null);
      setExpandedItems([]);
      setExpandedItemsRequestId(null);
    } else {
      setExpandedItems([]);
      setExpandedItemsRequestId(null);
      setExpandedId(requestId);
      fetchItems(requestId);
    }
  };

  useEffect(() => {
    if (!profile) return;
    
    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
    const budgetSuffix = canViewBudget ? 'b1' : 'b0';
    const projectCacheKey = `projects_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}_${budgetSuffix}`;
    const requestsCacheKey = `requests_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}_${budgetSuffix}`;

    // Load projects from cache if exists
    const cachedProjects = localStorage.getItem(projectCacheKey);
    if (cachedProjects) {
      try {
        setProjects(JSON.parse(cachedProjects));
      } catch (e) {
        console.warn("Error parsing cached projects:", e);
      }
    }

    // Load requests from cache if exists
    const cachedRequests = localStorage.getItem(requestsCacheKey);
    if (cachedRequests) {
      try {
        setRequests(JSON.parse(cachedRequests));
        setLoading(false);
      } catch (e) {
        console.warn("Error parsing cached requests:", e);
      }
    }

    // Automatic draft deletion of requests created more than 30 days ago (admins only)
    const cleanOldDrafts = async () => {
      if (profile.role !== 'admin' && profile.role !== 'super_admin') return;
      try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const draftsQuery = isSuperWithAll
          ? query(collection(db, 'requests'))
          : query(collection(db, 'requests'), where('companyId', '==', targetCompId));

        const snapshot = await getDocs(draftsQuery);
        const oldDrafts = snapshot.docs.filter(docSnap => {
          const data = docSnap.data();
          if (data.status !== 'draft') return false;
          const timestamp = data.createdAt || data.date;
          if (!timestamp) return false;
          try {
            const parsed = new Date(timestamp);
            return !Number.isNaN(parsed.getTime()) && parsed < thirtyDaysAgo;
          } catch {
            return false;
          }
        });

        if (oldDrafts.length > 0) {
          await Promise.all(oldDrafts.map(docSnap => deleteRequestCascade(docSnap.id)));
        }
      } catch (err) {
        console.error("Failed to auto-delete old drafts:", err);
      }
    };

    cleanOldDrafts();

    // Fetch projects
    const projQ = isSuperWithAll
      ? query(collection(db, 'projects'))
      : query(collection(db, 'projects'), where('companyId', '==', targetCompId));
    getDocs(projQ)
      .then(projSnap => {
        let allProj = projSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (profile.role === 'employee') {
          const allowedIds = profile.assignedProjectIds || [];
          allProj = allProj.filter(p => allowedIds.includes(p.id));
        }
        setProjects(allProj);
        localStorage.setItem(projectCacheKey, JSON.stringify(allProj));
      })
      .catch(error => {
        handleFirestoreError(error, OperationType.GET, 'projects');
      });

    // Fetch suppliers
    const supplierCacheKey = `suppliers_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}`;
    const cachedSuppliers = localStorage.getItem(supplierCacheKey);
    if (cachedSuppliers) {
      try {
        setSuppliers(JSON.parse(cachedSuppliers));
      } catch (e) {
        console.warn("Error parsing cached suppliers:", e);
      }
    }

    const suppQ = isSuperWithAll
      ? query(collection(db, 'suppliers'))
      : query(collection(db, 'suppliers'), where('companyId', '==', targetCompId));
    getDocs(suppQ)
      .then(suppSnap => {
        const allSupp = suppSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setSuppliers(allSupp);
        localStorage.setItem(supplierCacheKey, JSON.stringify(allSupp));
      })
      .catch(error => {
        console.warn("Could not load suppliers:", error);
      });

    // Real-time requests listener
    const q = isSuperWithAll
      ? query(collection(db, 'requests'))
      : query(
          collection(db, 'requests'),
          where('companyId', '==', targetCompId)
        );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      let rawRequests = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      rawRequests.sort((a: any, b: any) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      if (profile.role === 'employee') {
        const allowedIds = profile.assignedProjectIds || [];
        rawRequests = rawRequests.filter((r: any) => allowedIds.includes(r.projectId || ''));
      }
      setRequests(rawRequests);
      localStorage.setItem(requestsCacheKey, JSON.stringify(rawRequests));
      setLoading(false);
    }, (error) => {
      console.error("Requests listener error:", error);
      setLoading(false);
      handleFirestoreError(error, OperationType.GET, 'requests');
    });

    // Fetch budget codes only when user is authorized to inspect budget limits
    if (canViewBudget) {
      const codesQ = isSuperWithAll
        ? query(collection(db, 'budget_codes'))
        : query(collection(db, 'budget_codes'), where('companyId', '==', targetCompId));
      getDocs(codesQ)
        .then(codeSnap => {
          setBudgetCodes(codeSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        })
        .catch(() => {
          setBudgetCodes([]);
        });
    } else {
      setBudgetCodes([]);
    }

    return () => unsubscribe();
  }, [profile, selectedCompanyId, canViewBudget]);

  // Background lazy-fetch for items' supplier names on requests that lack top-level supplier info
  useEffect(() => {
    if (requests.length === 0) return;
    const needsFetch = requests.filter(r => 
      !r.supplierNames && 
      !r.supplierName && 
      !r.supplier && 
      !requestSupplierMap[r.id]
    ).slice(0, 30);

    if (needsFetch.length === 0) return;

    let isMounted = true;
    Promise.all(
      needsFetch.map(async (r) => {
        try {
          const snap = await getDocs(collection(db, `requests/${r.id}/items`));
          const names = Array.from(new Set(snap.docs.map(d => d.data()?.supplierName?.trim()).filter(Boolean)));
          return { id: r.id, names };
        } catch {
          return { id: r.id, names: [] };
        }
      })
    ).then(results => {
      if (!isMounted) return;
      setRequestSupplierMap(prev => {
        const next = { ...prev };
        results.forEach(res => {
          next[res.id] = res.names;
        });
        return next;
      });
    });

    return () => { isMounted = false; };
  }, [requests]);

  const projectRequestCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    requests.forEach(r => {
      const key = r.projectId || r.projectName;
      if (key) {
        counts[key] = (counts[key] || 0) + 1;
      }
    });
    return counts;
  }, [requests]);

  const availableSuppliers = useMemo(() => {
    const set = new Set<string>();
    suppliers.forEach(s => {
      if (s.name?.trim()) set.add(s.name.trim());
    });
    requests.forEach(r => {
      if (Array.isArray(r.supplierNames)) {
        r.supplierNames.forEach((n: string) => {
          if (n?.trim()) set.add(n.trim());
        });
      }
      if (r.supplierName?.trim()) set.add(r.supplierName.trim());
      if (r.supplier?.trim()) set.add(r.supplier.trim());
      if (r.suppliersSummary?.trim()) {
        r.suppliersSummary.split(',').forEach((n: string) => {
          if (n?.trim()) set.add(n.trim());
        });
      }
      if (requestSupplierMap[r.id]) {
        requestSupplierMap[r.id].forEach((n: string) => {
          if (n?.trim()) set.add(n.trim());
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [suppliers, requests, requestSupplierMap]);

  const supplierRequestCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    requests.forEach(r => {
      const supps: string[] = [
        ...(Array.isArray(r.supplierNames) ? r.supplierNames : []),
        r.supplierName,
        r.supplier,
        ...(requestSupplierMap[r.id] || [])
      ].filter(Boolean).map(s => String(s).trim());

      const uniqueInReq = Array.from(new Set(supps));
      uniqueInReq.forEach(s => {
        counts[s] = (counts[s] || 0) + 1;
      });
    });
    return counts;
  }, [requests, requestSupplierMap]);

  const budgetHealthByProject = useMemo(() => {
    if (!canViewBudget) return {} as Record<string, { projectStatus: string; byCodeStatus: Record<string, string> }>;
    const map: Record<string, { projectStatus: string; byCodeStatus: Record<string, string> }> = {};
    projects.forEach(p => {
      const spend = calculateProjectSpend(requests, p.id, p.baseCode);
      const projEval = evaluateBudget(spend.projectSpent, p.budgetLimit);
      const byCodeStatus: Record<string, string> = {};
      budgetCodes
        .filter(bc => bc.projectId === p.id)
        .forEach(bc => {
          const normKey = normalizeBudgetCodeKey(bc.code, p.baseCode);
          const codeSpent = normKey ? (spend.byCode[normKey] ?? 0) : 0;
          const codeEval = evaluateBudget(codeSpent, bc.budgetLimit);
          if (normKey && codeEval.status !== 'none') {
            byCodeStatus[normKey] = codeEval.status;
          }
        });
      map[p.id] = { projectStatus: projEval.status, byCodeStatus };
    });
    return map;
  }, [canViewBudget, projects, requests, budgetCodes]);

  const getRequestBudgetAlert = (request: any): 'overrun' | 'warning' | null => {
    if (!canViewBudget || !request || request.status === 'draft' || request.status === 'rejected') return null;
    const info = budgetHealthByProject[request.projectId];
    if (!info) return null;
    const projObj = projects.find(p => p.id === request.projectId);
    const normCode = normalizeBudgetCodeKey(request.budgetCode, projObj?.baseCode);
    const codeStatus = normCode ? info.byCodeStatus[normCode] : undefined;
    if (info.projectStatus === 'overrun' || codeStatus === 'overrun') return 'overrun';
    if (info.projectStatus === 'warning' || codeStatus === 'warning') return 'warning';
    return null;
  };

  const exportToExcel = async () => {
    if (exportingExcel) return;
    const listToExport = filteredRequests.length > 0 ? filteredRequests : requests;
    if (listToExport.length === 0) {
      toast.error('Нет заявок для выгрузки');
      return;
    }

    setExportingExcel(true);
    try {
      const updMap: Record<string, any[]> = {};
      await Promise.all(
        listToExport.map(async (r) => {
          try {
            const snap = await getDocs(
              query(collection(db, `requests/${r.id}/attachments`), where('category', '==', 'upd'))
            );
            updMap[r.id] = snap.docs.map((d) => d.data());
          } catch {
            updMap[r.id] = [];
          }
        })
      );

      const sheetData = listToExport.map(r => {
        const supList = [
          ...(Array.isArray(r.supplierNames) ? r.supplierNames : []),
          r.supplierName,
          r.supplier,
          r.suppliersSummary,
          ...(requestSupplierMap[r.id] || [])
        ].filter(Boolean);
        const suppliersStr = Array.from(new Set(supList)).join(', ');
        const reqUpds = updMap[r.id] || [];
        const hasUpd = reqUpds.length > 0;

        return {
          'Номер': sanitizeSpreadsheetCell(r.number),
          'Название': sanitizeSpreadsheetCell(r.title),
          'Статус': sanitizeSpreadsheetCell(statusLabels[r.status] || r.status),
          'Проект': sanitizeSpreadsheetCell(r.projectName),
          'Поставщики': sanitizeSpreadsheetCell(suppliersStr || 'Не указан'),
          'Шифр': sanitizeSpreadsheetCell(r.budgetCode),
          ...(canViewBudget
            ? { 'Сумма (₽)': parseBudgetAmount(r.totalCost) ?? '' }
            : {}),
          'Автор': sanitizeSpreadsheetCell(r.authorName),
          'Дата создания': sanitizeSpreadsheetCell(formatDate(r.createdAt || r.date)),
          'Дата поставки': sanitizeSpreadsheetCell(r.deliveredAt || r.deliveryDate ? formatDate(r.deliveredAt || r.deliveryDate) : ''),
          'Наличие УПД': hasUpd ? 'Да' : 'Нет',
          'Дата и № УПД': sanitizeSpreadsheetCell(hasUpd ? formatUpdSummary(reqUpds) : '')
        };
      });

      const ws = XLSX.utils.json_to_sheet(sheetData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Заявки");
      XLSX.writeFile(wb, "Заявки_экспорт.xlsx");
      toast.success('Отчёт по заявкам выгружен!');
    } catch (err) {
      console.error('Error exporting requests:', err);
      toast.error('Ошибка при формировании Excel-отчёта');
    } finally {
      setExportingExcel(false);
    }
  };

  const statusColors: any = {
    draft: 'bg-gray-100 text-gray-600',
    pending: 'bg-amber-100 text-amber-600',
    approved: 'bg-emerald-100 text-emerald-600',
    working: 'bg-blue-100 text-blue-600 border border-blue-200 shadow-sm shadow-blue-50/50',
    ordered: 'bg-indigo-100 text-indigo-600',
    partial: 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    delivered: 'bg-blue-100 text-blue-800',
    rejected: 'bg-red-100 text-red-600',
  };

  const statusLabels: any = {
    draft: 'Черновик',
    pending: 'На согласовании',
    approved: 'Согласовано',
    working: 'В работе (Снабжение)',
    ordered: 'Заказано',
    partial: 'Частично доставлено',
    delivered: 'Доставлено',
    rejected: 'Отклонено',
  };

  const handleQuickStatus = async (request: any, action: 'approve_pm' | 'approve_admin' | 'approved' | 'rejected' | 'pending' | 'working' | 'ordered') => {
    if (!profile) return;

    if (action === 'working') {
      await handleTakeInProcurement(request);
      return;
    }

    try {
      const nowIso = new Date().toISOString();
      const updateData: any = {
        updatedAt: nowIso
      };

      const isEligibleApprover = profile.isApprover || profile.role === 'admin' || profile.role === 'super_admin';

      if (action === 'approved' || action === 'approve_pm' || action === 'approve_admin') {
        if (!isEligibleApprover) {
          toast.error('Недостаточно прав для согласования');
          return;
        }
        updateData.pmApproved = true;
        updateData.adminApproved = true;
        updateData.pmApproverName = profile.fullName;
        updateData.adminApproverName = profile.fullName;
        updateData.approvedById = profile.uid;
        updateData.approvedByName = profile.fullName;
        updateData.approvedAt = nowIso;
        updateData.status = 'approved';

        await updateDoc(doc(db, 'requests', request.id), updateData);
        await addDoc(collection(db, `requests/${request.id}/logs`), {
          userId: profile.uid,
          userName: profile.fullName,
          action: 'согласование',
          details: 'Заявка согласована',
          createdAt: nowIso,
        });

        const companyId = request.companyId || profile.companyId || '';
        if (request.authorId && request.authorId !== profile.uid && companyId) {
          await createNotification({
            userId: request.authorId,
            companyId,
            type: 'status_change',
            title: `Заявка №${request.number || ''} согласована`,
            message: `Согласовал(а): ${profile.fullName}`,
            link: `/requests/${request.id}`,
          });
        }
        toast.success('Заявка согласована');
        return;
      } else if (action === 'rejected') {
        if (!isEligibleApprover) {
          toast.error('Недостаточно прав для отклонения заявки');
          return;
        }
        updateData.status = 'rejected';
        await updateDoc(doc(db, 'requests', request.id), updateData);
        await addDoc(collection(db, `requests/${request.id}/logs`), {
          userId: profile.uid,
          userName: profile.fullName,
          action: 'отклонение',
          details: 'Заявка отклонена',
          createdAt: nowIso,
        });
        toast.error('Заявка отклонена');
        return;
      } else if (action === 'ordered') {
        if (!canManageProcurementRequest(request)) {
          toast.error('Отметить как заказано может только ответственный сотрудник или администратор');
          return;
        }
        updateData.status = 'ordered';
        await updateDoc(doc(db, 'requests', request.id), updateData);
        await addDoc(collection(db, `requests/${request.id}/logs`), {
          userId: profile.uid,
          userName: profile.fullName,
          action: 'заказ',
          details: 'Заявка отмечена как Заказано',
          createdAt: nowIso,
        });
        toast.success('Заявка отмечена как Заказано');
        return;
      }

      await updateDoc(doc(db, 'requests', request.id), updateData);
    } catch (error: any) {
      toast.error('Ошибка: ' + error.message);
    }
  };

  const filteredRequests = useMemo(() => {
    // Pre-calculate date boundaries for preset
    const now = new Date();
    let presetStartDate: Date | null = null;
    let presetEndDate: Date | null = null;

    if (quickFilters.datePreset === 'today') {
      presetStartDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      presetEndDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (quickFilters.datePreset === '7days') {
      presetStartDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      presetEndDate = new Date(now.getTime());
    } else if (quickFilters.datePreset === '30days') {
      presetStartDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      presetEndDate = new Date(now.getTime());
    } else if (quickFilters.datePreset === 'thisMonth') {
      presetStartDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
      presetEndDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (quickFilters.datePreset === 'custom') {
      if (quickFilters.startDate) {
        const s = new Date(quickFilters.startDate + 'T00:00:00');
        if (!isNaN(s.getTime())) presetStartDate = s;
      }
      if (quickFilters.endDate) {
        const e = new Date(quickFilters.endDate + 'T23:59:59.999');
        if (!isNaN(e.getTime())) presetEndDate = e;
      }
    }

    const selectedSupplierLower = quickFilters.supplier.trim().toLowerCase();

    const filtered = requests.filter(r => {
      // 1. Text Search
      const matchesSearch = !searchTerm || (
        r.number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.projectName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.budgetCode?.toLowerCase().includes(searchTerm.toLowerCase())
      );

      // 2. Advanced filters
      const matchesNumber = !filters.number || r.number?.toLowerCase().includes(filters.number.toLowerCase());
      const matchesTitle = !filters.title || r.title?.toLowerCase().includes(filters.title.toLowerCase());
      const matchesBudgetCode = !filters.budgetCode || r.budgetCode?.toLowerCase().includes(filters.budgetCode.toLowerCase());
      const matchesDate = !filters.date || r.date?.includes(filters.date);
      const matchesAuthor = !filters.author || r.authorName?.toLowerCase().includes(filters.author.toLowerCase());

      // 3. Quick Filter: Project
      const matchesProject = !quickFilters.projectId || (
        r.projectId === quickFilters.projectId ||
        r.projectName === quickFilters.projectId ||
        (projects.find(p => p.id === quickFilters.projectId)?.name && r.projectName === projects.find(p => p.id === quickFilters.projectId)?.name)
      );

      // 4. Quick Filter: Supplier
      let matchesSupplier = true;
      if (selectedSupplierLower) {
        const suppliersList: string[] = [
          ...(Array.isArray(r.supplierNames) ? r.supplierNames : []),
          r.supplierName,
          r.supplier,
          r.suppliersSummary,
          ...(requestSupplierMap[r.id] || [])
        ].filter(Boolean).map(s => String(s).toLowerCase());

        matchesSupplier = suppliersList.some(s => s.includes(selectedSupplierLower));
      }

      // 5. Quick Filter: Dates
      let matchesDateRange = true;
      if (presetStartDate || presetEndDate) {
        const rawDate = quickFilters.dateField === 'deliveryDate' 
          ? r.deliveryDate 
          : (r.createdAt || r.date);
        
        if (!rawDate) {
          matchesDateRange = false;
        } else {
          const itemDate = new Date(rawDate);
          if (isNaN(itemDate.getTime())) {
            matchesDateRange = false;
          } else {
            if (presetStartDate && itemDate < presetStartDate) matchesDateRange = false;
            if (presetEndDate && itemDate > presetEndDate) matchesDateRange = false;
          }
        }
      }

      return matchesSearch && matchesNumber && matchesTitle && matchesBudgetCode && matchesDate && matchesAuthor && matchesProject && matchesSupplier && matchesDateRange;
    });

    return [...filtered].sort((a, b) => {
      let valA = sortBy === 'createdAt' ? (a.createdAt || a.date || '') : (a.deliveryDate || '');
      let valB = sortBy === 'createdAt' ? (b.createdAt || b.date || '') : (b.deliveryDate || '');

      if (!valA && valB) return 1;
      if (valA && !valB) return -1;
      if (!valA && !valB) return 0;

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [requests, searchTerm, filters, quickFilters, sortBy, sortOrder, projects, requestSupplierMap]);

  const isAnyFilterActive = useMemo(() => {
    return Boolean(
      searchTerm ||
      quickFilters.projectId ||
      quickFilters.supplier ||
      quickFilters.datePreset !== 'all' ||
      quickFilters.startDate ||
      quickFilters.endDate ||
      filters.number ||
      filters.title ||
      filters.budgetCode ||
      filters.date ||
      filters.author
    );
  }, [searchTerm, quickFilters, filters]);

  const resetAllFilters = () => {
    setSearchTerm('');
    setQuickFilters({
      projectId: '',
      supplier: '',
      datePreset: 'all',
      startDate: '',
      endDate: '',
      dateField: 'createdAt'
    });
    setFilters({
      number: '',
      title: '',
      budgetCode: '',
      date: '',
      author: ''
    });
  };

  const handleSelectRow = (requestId: string) => {
    setSelectedIds(prev => 
      prev.includes(requestId) 
        ? prev.filter(id => id !== requestId) 
        : [...prev, requestId]
    );
  };

  const handleSelectAll = () => {
    const visibleIds = filteredRequests.map(r => r.id);
    const allVisibleSelected = visibleIds.every(id => selectedIds.includes(id));
    
    if (allVisibleSelected) {
      setSelectedIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedIds(prev => {
        const uniqueIds = new Set([...prev, ...visibleIds]);
        return Array.from(uniqueIds);
      });
    }
  };

  const handleBulkStatusChange = async (action: 'approved' | 'working' | 'ordered' | 'rejected') => {
    if (!profile) return;

    const selectedRequests = requests.filter(r => selectedIds.includes(r.id));
    let targets: any[] = [];
    let statusMsg = '';

    const isAdmin = profile.role === 'admin' || profile.role === 'super_admin';
    const isEligibleApprover = profile.isApprover || isAdmin;

    if (action === 'approved') {
      if (!isEligibleApprover) {
        toast.error('Недостаточно прав для согласования');
        return;
      }
      targets = selectedRequests.filter(r => r.status === 'pending');
      statusMsg = 'Согласование';
    } else if (action === 'rejected') {
      const targetsToReject = selectedRequests.filter(r => r.status !== 'rejected' && r.status !== 'delivered' && r.status !== 'partial');
      if (targetsToReject.length === 0) {
        toast.error('Нет подходящих заявок для отклонения');
        return;
      }
      setBulkRejectTargets(targetsToReject);
      setRejectConfirmOpen(true);
      return;
    } else if (action === 'working') {
      targets = selectedRequests.filter(r => r.status === 'approved');
      statusMsg = 'В снабжение';
    } else if (action === 'ordered') {
      targets = selectedRequests.filter(r => r.status === 'working' && canManageProcurementRequest(r));
      statusMsg = 'Заказ';
    }

    if (targets.length === 0) {
      toast.error('Нет подходящих заявок для выбранного действия');
      return;
    }

    const loadingToast = toast.loading(`Выполнение массового действия: ${statusMsg}...`);

    try {
      const nowIso = new Date().toISOString();
      const promises = targets.map(request => {
        const updateData: any = {
          updatedAt: nowIso
        };

        if (action === 'approved') {
          updateData.pmApproved = true;
          updateData.adminApproved = true;
          updateData.pmApproverName = profile.fullName;
          updateData.adminApproverName = profile.fullName;
          updateData.approvedById = profile.uid;
          updateData.approvedByName = profile.fullName;
          updateData.approvedAt = nowIso;
          updateData.status = 'approved';
        } else if (action === 'working') {
          updateData.status = 'working';
          updateData.workingAt = nowIso;
          updateData.procurementUserId = profile.uid;
          updateData.procurementUserName = profile.fullName;
          updateData.procurementUserEmail = profile.email || '';
          updateData.workingById = profile.uid;
          updateData.workingByName = profile.fullName;
        } else if (action === 'ordered') {
          updateData.status = 'ordered';
        }

        return updateDoc(doc(db, 'requests', request.id), updateData);
      });

      await Promise.all(promises);
      toast.dismiss(loadingToast);
      toast.success(`Успешно обновлено заявок: ${targets.length}!`);
      setSelectedIds([]);
    } catch (error: any) {
      toast.dismiss(loadingToast);
      toast.error('Ошибка при групповом обновлении: ' + error.message);
    }
  };

  const confirmBulkReject = async () => {
    if (bulkRejectTargets.length === 0) return;
    const loadingToast = toast.loading('Массовое отклонение заявок...');
    try {
      const promises = bulkRejectTargets.map(request => {
        const updateData: any = {
          status: 'rejected',
          updatedAt: new Date().toISOString()
        };
        return updateDoc(doc(db, 'requests', request.id), updateData);
      });
      await Promise.all(promises);
      toast.dismiss(loadingToast);
      toast.success(`Успешно отклонено заявок: ${bulkRejectTargets.length}!`);
      setSelectedIds([]);
      setRejectConfirmOpen(false);
      setBulkRejectTargets([]);
    } catch (error: any) {
      toast.dismiss(loadingToast);
      toast.error('Ошибка при отклонении: ' + error.message);
    }
  };

  // Virtualization state & logic
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(650);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleScroll = () => {
      setScrollTop(el.scrollTop);
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    
    const resizeObserver = new ResizeObserver(() => {
      setContainerHeight(el.clientHeight);
    });
    resizeObserver.observe(el);

    // Initial read
    setScrollTop(el.scrollTop);
    setContainerHeight(el.clientHeight);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      resizeObserver.disconnect();
    };
  }, [loading, filteredRequests.length]);

  const rowHeights = useMemo(() => {
    return filteredRequests.map((request) => {
      const hasManyActions = request.status === 'working' || request.status === 'ordered' || request.status === 'partial';
      const hasAssignee = Boolean(request.procurementUserName || request.workingByName);
      const hasBudgetLine = canViewBudget && (request.totalCost !== undefined && request.totalCost !== null);
      if (isMobile) {
        // Safe dynamic height calculation for mobile rows
        const baseMobileHeight =
          188 +
          (request.deliveryDate ? 18 : 0) +
          (hasAssignee ? 20 : 0) +
          (hasBudgetLine ? 22 : 0) +
          (hasManyActions ? 46 : 0);
        if (expandedId === request.id) {
          const isCurrentRequestItems = expandedItemsRequestId === request.id;
          const expandedHeight = (itemsLoading || !isCurrentRequestItems)
            ? 80 
            : (expandedItems.length > 0 ? expandedItems.length * 56 + 90 : 80);
          return baseMobileHeight + expandedHeight;
        }
        return baseMobileHeight;
      }
      const baseHeight = hasManyActions ? 132 : (hasAssignee || request.deliveryDate || hasBudgetLine ? 112 : 96);
      if (expandedId === request.id) {
        // Safe dynamic height calculation for expanded row
        const isCurrentRequestItems = expandedItemsRequestId === request.id;
        const expandedHeight = (itemsLoading || !isCurrentRequestItems)
          ? 80 
          : (expandedItems.length > 0 ? expandedItems.length * 60 + 90 : 80);
        return baseHeight + expandedHeight;
      }
      return baseHeight; // Standard row height on desktop
    });
  }, [filteredRequests, expandedId, expandedItems, expandedItemsRequestId, itemsLoading, isMobile, canViewBudget]);

  const { offsets, totalHeight } = useMemo(() => {
    const offsets: number[] = [];
    let currentOffset = 0;
    rowHeights.forEach((height) => {
      offsets.push(currentOffset);
      currentOffset += height;
    });
    return { offsets, totalHeight: currentOffset };
  }, [rowHeights]);

  const { startIndex, endIndex } = useMemo(() => {
    if (filteredRequests.length === 0) return { startIndex: 0, endIndex: 0 };
    
    const overscan = 6;
    
    let start = 0;
    while (start < filteredRequests.length - 1 && offsets[start + 1] < scrollTop - 200) {
      start++;
    }
    start = Math.max(0, start - overscan);

    let end = start;
    while (end < filteredRequests.length - 1 && offsets[end] < scrollTop + containerHeight + 200) {
      end++;
    }
    end = Math.min(filteredRequests.length - 1, end + overscan);

    return { startIndex: start, endIndex: end };
  }, [offsets, scrollTop, containerHeight, filteredRequests.length]);

  const virtualRows = useMemo(() => {
    const rows = [];
    for (let i = startIndex; i <= endIndex && i < filteredRequests.length; i++) {
      rows.push({
        index: i,
        request: filteredRequests[i],
        top: offsets[i],
        height: rowHeights[i],
      });
    }
    return rows;
  }, [startIndex, endIndex, filteredRequests, offsets, rowHeights]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Заявки</h2>
          <p className="text-slate-500 dark:text-slate-400">Управление и отслеживание заявок на поставку.</p>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await downloadRequestTemplate();
                toast.success('Шаблон заявки скачан (Шаблон_заявки.xlsx)');
              } catch (err) {
                console.error('Template download failed:', err);
                toast.error('Не удалось сформировать шаблон заявки');
              }
            }}
            className="flex items-center gap-2 px-4 py-2 border border-emerald-200 dark:border-emerald-800/60 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 transition-colors font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
            title="Скачать Excel-шаблон заявки для заполнения офлайн и последующего импорта"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Скачать шаблон заявки
          </button>
          <button 
            onClick={exportToExcel}
            disabled={exportingExcel}
            className="flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exportingExcel ? 'Экспорт...' : 'Экспорт'}
          </button>
          <Link 
            to="/requests/new"
            className="flex items-center gap-2 px-4 py-2 bg-primary-900 text-white rounded-lg hover:opacity-90 transition-all font-medium shadow-sm shadow-primary-900/20"
          >
            <Plus className="w-4 h-4" />
            Новая заявка
          </Link>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-4">
          <div className="flex-1 relative min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text"
              placeholder="Поиск по номеру, названию, проекту..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {/* Sorting Toggles */}
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl">
              <button
                onClick={() => {
                  if (sortBy === 'createdAt') {
                    setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                  } else {
                    setSortBy('createdAt');
                    setSortOrder('desc');
                  }
                }}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer",
                  sortBy === 'createdAt' 
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
                title="Сортировать по дате создания"
              >
                <span>Создана</span>
                {sortBy === 'createdAt' && (
                  sortOrder === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => {
                  if (sortBy === 'deliveryDate') {
                    setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                  } else {
                    setSortBy('deliveryDate');
                    setSortOrder('asc');
                  }
                }}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer",
                  sortBy === 'deliveryDate' 
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
                title="Сортировать по дате поставки"
              >
                <span>Поставка 🚚</span>
                {sortBy === 'deliveryDate' && (
                  sortOrder === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <button 
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                "flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-all border",
                showFilters 
                  ? "bg-primary-900 text-white border-primary-900 shadow-md shadow-primary-900/20" 
                  : "text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
              )}
            >
              <Filter className="w-4 h-4" />
              Фильтры
            </button>
          </div>
        </div>

        {/* Quick Filter Bar: Projects, Suppliers, Dates */}
        <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              {/* Project Quick Filter */}
              <div className="relative flex items-center min-w-[170px] sm:min-w-[200px] max-w-[250px]">
                <Building2 className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <select
                  value={quickFilters.projectId}
                  onChange={(e) => setQuickFilters(prev => ({ ...prev, projectId: e.target.value }))}
                  className={cn(
                    "w-full pl-8 pr-7 py-1.5 text-xs font-semibold rounded-lg border appearance-none outline-none cursor-pointer transition-all truncate",
                    quickFilters.projectId
                      ? "bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100 font-bold"
                      : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                  )}
                  title="Быстрый фильтр по проекту"
                >
                  <option value="">Все проекты ({requests.length})</option>
                  {projects.map((p) => {
                    const count = projectRequestCounts[p.id] || projectRequestCounts[p.name] || 0;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} {count > 0 ? `(${count})` : ''}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {/* Supplier Quick Filter */}
              <div className="relative flex items-center min-w-[170px] sm:min-w-[200px] max-w-[250px]">
                <Truck className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <select
                  value={quickFilters.supplier}
                  onChange={(e) => setQuickFilters(prev => ({ ...prev, supplier: e.target.value }))}
                  className={cn(
                    "w-full pl-8 pr-7 py-1.5 text-xs font-semibold rounded-lg border appearance-none outline-none cursor-pointer transition-all truncate",
                    quickFilters.supplier
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100 font-bold"
                      : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                  )}
                  title="Быстрый фильтр по поставщику"
                >
                  <option value="">Все поставщики</option>
                  {availableSuppliers.map((supp) => {
                    const count = supplierRequestCounts[supp] || 0;
                    return (
                      <option key={supp} value={supp}>
                        {supp} {count > 0 ? `(${count})` : ''}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              </div>

              {/* Date Presets Group */}
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
                <div className="flex items-center pl-2 pr-1 text-slate-400 shrink-0">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
                {[
                  { id: 'all', label: 'Все' },
                  { id: 'today', label: 'Сегодня' },
                  { id: '7days', label: '7 дн' },
                  { id: '30days', label: '30 дн' },
                  { id: 'thisMonth', label: 'Месяц' },
                  { id: 'custom', label: 'Период...' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => setQuickFilters(prev => ({ ...prev, datePreset: preset.id as any }))}
                    className={cn(
                      "px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer whitespace-nowrap",
                      quickFilters.datePreset === preset.id
                        ? "bg-primary-900 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/50"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Date Basis Toggle: Creation Date vs Delivery Date */}
              {quickFilters.datePreset !== 'all' && (
                <div className="flex items-center gap-1 text-[11px] bg-white dark:bg-slate-800 p-0.5 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Поле:</span>
                  <button
                    onClick={() => setQuickFilters(prev => ({ ...prev, dateField: 'createdAt' }))}
                    className={cn(
                      "px-1.5 py-0.5 rounded font-bold transition-all",
                      quickFilters.dateField === 'createdAt'
                        ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    )}
                  >
                    Создана
                  </button>
                  <button
                    onClick={() => setQuickFilters(prev => ({ ...prev, dateField: 'deliveryDate' }))}
                    className={cn(
                      "px-1.5 py-0.5 rounded font-bold transition-all",
                      quickFilters.dateField === 'deliveryDate'
                        ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-extrabold"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    )}
                  >
                    Доставка 🚚
                  </button>
                </div>
              )}
            </div>

            {/* Results count & Clear button */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Найдено: <strong className="text-slate-900 dark:text-white font-extrabold">{filteredRequests.length}</strong>
                <span className="text-slate-400 font-normal"> из {requests.length}</span>
              </span>
              {isAnyFilterActive && (
                <button
                  onClick={resetAllFilters}
                  className="flex items-center gap-1 px-2 py-1 text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-lg transition-all border border-red-200 dark:border-red-900/50 cursor-pointer"
                  title="Сбросить все примененные фильтры"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сброс</span>
                </button>
              )}
            </div>
          </div>

          {/* Custom Date Range Selectors */}
          {quickFilters.datePreset === 'custom' && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/60 dark:border-slate-700/50"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">С:</span>
                <input
                  type="date"
                  value={quickFilters.startDate}
                  onChange={(e) => setQuickFilters(prev => ({ ...prev, startDate: e.target.value }))}
                  className="px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">По:</span>
                <input
                  type="date"
                  value={quickFilters.endDate}
                  onChange={(e) => setQuickFilters(prev => ({ ...prev, endDate: e.target.value }))}
                  className="px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 text-slate-900 dark:text-white"
                />
              </div>
              {(quickFilters.startDate || quickFilters.endDate) && (
                <button
                  onClick={() => setQuickFilters(prev => ({ ...prev, startDate: '', endDate: '' }))}
                  className="text-[11px] text-slate-400 hover:text-red-500 transition-colors font-semibold"
                >
                  Очистить даты
                </button>
              )}
            </motion.div>
          )}

          {/* Active Filter Badges */}
          {isAnyFilterActive && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/50">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mr-1">
                Активно:
              </span>

              {quickFilters.projectId && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  <Building2 className="w-3 h-3" />
                  <span>Проект: {projects.find(p => p.id === quickFilters.projectId)?.name || quickFilters.projectId}</span>
                  <button 
                    onClick={() => setQuickFilters(prev => ({ ...prev, projectId: '' }))} 
                    className="hover:text-blue-950 dark:hover:text-white ml-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {quickFilters.supplier && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <Truck className="w-3 h-3" />
                  <span>Поставщик: {quickFilters.supplier}</span>
                  <button 
                    onClick={() => setQuickFilters(prev => ({ ...prev, supplier: '' }))} 
                    className="hover:text-emerald-950 dark:hover:text-white ml-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {quickFilters.datePreset !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Calendar className="w-3 h-3" />
                  <span>
                    {quickFilters.dateField === 'deliveryDate' ? 'Поставка: ' : 'Дата: '}
                    {quickFilters.datePreset === 'today' && 'Сегодня'}
                    {quickFilters.datePreset === '7days' && '7 дней'}
                    {quickFilters.datePreset === '30days' && '30 дней'}
                    {quickFilters.datePreset === 'thisMonth' && 'Этот месяц'}
                    {quickFilters.datePreset === 'custom' && `${quickFilters.startDate || '...'} — ${quickFilters.endDate || '...'}`}
                  </span>
                  <button 
                    onClick={() => setQuickFilters(prev => ({ ...prev, datePreset: 'all', startDate: '', endDate: '' }))} 
                    className="hover:text-amber-950 dark:hover:text-white ml-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {searchTerm && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                  <Search className="w-3 h-3" />
                  <span>«{searchTerm}»</span>
                  <button 
                    onClick={() => setSearchTerm('')} 
                    className="hover:text-slate-950 dark:hover:text-white ml-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="px-4 py-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Номер', key: 'number', placeholder: 'Напр: 001', type: 'text' },
                  { label: 'Название', key: 'title', placeholder: 'Напр: Арматура', type: 'text' },
                  { label: 'Шифр (Код)', key: 'budgetCode', placeholder: 'Напр: 01.01', type: 'text' },
                  { label: 'Дата', key: 'date', type: 'date' },
                  { label: 'Автор', key: 'author', placeholder: 'Имя автора...', type: 'text' }
                ].map(f => (
                  <div key={f.key} className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">{f.label}</label>
                    <input 
                      type={f.type}
                      value={(filters as any)[f.key]}
                      onChange={e => setFilters(prev => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-4 flex justify-end">
                <button 
                  onClick={() => setFilters({ number: '', title: '', budgetCode: '', date: '', author: '' })}
                  className="text-[10px] font-black text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 uppercase tracking-widest transition-colors"
                >
                  Сбросить фильтры
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Column Headers */}
        <div className="hidden md:grid grid-cols-[30px_96px_1fr_1fr_104px_170px_250px_36px] gap-4 px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 items-center">
          <div className="flex items-center justify-center">
            <input 
              type="checkbox"
              checked={filteredRequests.length > 0 && filteredRequests.every(r => selectedIds.includes(r.id))}
              onChange={handleSelectAll}
              className="w-4 h-4 rounded text-primary-900 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-primary-900 cursor-pointer"
            />
          </div>
          <button 
            onClick={() => {
              if (sortBy === 'createdAt') {
                setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
              } else {
                setSortBy('createdAt');
                setSortOrder('desc');
              }
            }}
            className="text-[10px] font-black text-left uppercase tracking-widest flex items-center gap-1 cursor-pointer select-none text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <span>Номер / Дата</span>
            {sortBy === 'createdAt' && (
              sortOrder === 'asc' ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Название</span>
          <button 
            onClick={() => {
              if (sortBy === 'deliveryDate') {
                setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
              } else {
                setSortBy('deliveryDate');
                setSortOrder('asc');
              }
            }}
            className="text-[10px] font-black text-left uppercase tracking-widest flex items-center gap-1 cursor-pointer select-none text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <span>Проект / Шифр / Поставка</span>
            {sortBy === 'deliveryDate' && (
              sortOrder === 'asc' ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Автор</span>
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Статус / ПРОВЕРКА</span>
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Действия</span>
          <span></span>
        </div>
 
        <div 
          ref={containerRef}
          className="overflow-y-auto max-h-[650px] scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800 scrollbar-track-transparent pr-1 relative"
        >
          {loading ? (
            <div className="space-y-4 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-20 bg-slate-50 dark:bg-slate-800 animate-pulse rounded-2xl" />
              ))}
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
              Заявки не найдены
            </div>
          ) : (
            <div style={{ height: `${totalHeight}px`, position: 'relative', width: '100%' }}>
              {virtualRows.map((virtualRow) => {
                const request = virtualRow.request;
                return (
                  <div 
                    key={request.id} 
                    style={{
                      position: 'absolute',
                      top: `${virtualRow.top}px`,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.height}px`,
                    }}
                    className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 group overflow-hidden transition-colors"
                  >
                    {isMobile ? (
                      <div className="p-4 flex flex-col justify-between h-full select-none gap-3">
                        {/* Title and Top Row */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <Link 
                                to={`/requests/${request.id}`}
                                className="font-extrabold text-slate-900 dark:text-white text-sm hover:text-primary-600 transition-colors uppercase"
                              >
                                № {request.number}
                              </Link>
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">{formatDate(request.date)}</span>
                              <StatusBadge
                                status={request.status}
                                statusColors={statusColors}
                                statusLabels={statusLabels}
                                className="px-1.5 py-0.5 rounded-full text-[9px] shrink-0"
                              />
                            </div>
                            <h3 className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm line-clamp-2 leading-snug">{request.title || 'Без названия'}</h3>
                          </div>
                          
                          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(request.id)}
                              onChange={() => handleSelectRow(request.id)}
                              className="w-4 h-4 rounded text-primary-900 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-primary-900 cursor-pointer"
                            />
                            <button 
                              onClick={() => toggleExpand(request.id)}
                              className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                            >
                              {expandedId === request.id ? <ChevronUp className="w-4.5 h-4.5" /> : <ChevronDown className="w-4.5 h-4.5" />}
                            </button>
                          </div>
                        </div>

                        {/* Project / Budget details */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 border-t border-dashed border-slate-100 dark:border-slate-800/60 pt-2 font-medium">
                          <span className="font-bold text-slate-705 dark:text-slate-350 truncate max-w-[150px]">{request.projectName}</span>
                          <span className="text-slate-300 dark:text-slate-705 font-normal">•</span>
                          <span className="font-mono text-[9px] font-black uppercase bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-slate-600 dark:text-slate-400">{request.budgetCode}</span>
                          {Boolean((Array.isArray(request.supplierNames) && request.supplierNames.length > 0) || request.supplierName || request.supplier || request.suppliersSummary || requestSupplierMap[request.id]?.length) && (
                            <>
                              <span className="text-slate-300 dark:text-slate-705 font-normal">•</span>
                              <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-bold truncate max-w-[130px]">
                                🚚 {Array.isArray(request.supplierNames) ? request.supplierNames.join(', ') : (request.supplierName || request.supplier || request.suppliersSummary || requestSupplierMap[request.id]?.join(', '))}
                              </span>
                            </>
                          )}
                          {request.deliveryDate && (
                            <>
                              <span className="text-slate-300 dark:text-slate-750 font-normal">•</span>
                              <span className="text-amber-600 dark:text-amber-500 font-bold whitespace-nowrap">
                                Дост: {formatDate(request.deliveryDate)}
                              </span>
                            </>
                          )}
                          {canViewBudget && (request.totalCost !== undefined && request.totalCost !== null) && (
                            <>
                              <span className="text-slate-300 dark:text-slate-750 font-normal">•</span>
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                                <Coins className="w-3 h-3 text-amber-500" />
                                {formatRub(parseBudgetAmount(request.totalCost))}
                              </span>
                            </>
                          )}
                          {canViewBudget && getRequestBudgetAlert(request) === 'overrun' && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                              <AlertTriangle className="w-2.5 h-2.5" /> Перерасход
                            </span>
                          )}
                        </div>

                        {/* Approver indicators and call-to-action trigger row */}
                        <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/60 mt-auto" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>Согласование:</span>
                            <div className="flex items-center gap-1.5">
                              {(() => {
                                const isReqApproved = Boolean(request.approvedByName || request.pmApproved || request.adminApproved || request.finalApproved);
                                const approverLabel = request.approvedByName || request.pmApproverName || request.adminApproverName || request.finalApproverName || '';
                                return (
                                  <div
                                    title={isReqApproved ? `Согласовано: ${approverLabel}` : 'Ожидает согласования'}
                                    className={cn(
                                      "px-1.5 h-5 rounded-md flex items-center gap-1 border transition-all shrink-0 text-[10px] font-bold",
                                      isReqApproved
                                        ? "bg-emerald-50 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 shadow-sm"
                                        : "bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-400 dark:text-slate-500"
                                    )}
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    <span className="max-w-[95px] truncate">{isReqApproved ? (approverLabel || 'Да') : 'Ожидает'}</span>
                                  </div>
                                );
                              })()}
                              {(request.procurementUserName || request.workingByName) && (
                                <Link
                                  to={`/users?search=${encodeURIComponent(request.procurementUserName || request.workingByName)}`}
                                  className="text-[9px] bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-400 border border-sky-200/70 dark:border-sky-800 px-1.5 py-0.5 rounded font-black max-w-[120px] truncate leading-tight block"
                                  title={`В работе: ${request.procurementUserName || request.workingByName}`}
                                >
                                  В работе: {request.procurementUserName || request.workingByName}
                                </Link>
                              )}
                            </div>
                          </div>

                          {/* Primary Buttons: Открыть, Согласовать, Отклонить */}
                          <div className="grid grid-cols-3 gap-2">
                            <Link 
                              to={`/requests/${request.id}`}
                              className="px-2 py-3 bg-slate-105 hover:bg-slate-205 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold rounded-xl text-[11px] uppercase tracking-wider text-center flex items-center justify-center gap-1 transition-all active:scale-95 min-h-[44px]"
                            >
                              Открыть
                            </Link>

                            <button 
                              type="button"
                              onClick={() => handleQuickStatus(request, 'approved')}
                              disabled={request.status !== 'pending' || !(profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin')}
                              className={cn(
                                "px-2 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-[11px] uppercase tracking-wider text-center flex items-center justify-center gap-1 transition-all active:scale-95 min-h-[44px]",
                                (request.status !== 'pending' || !(profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin')) && "opacity-30 cursor-not-allowed"
                              )}
                            >
                              Согласовать
                            </button>

                            <button 
                              type="button"
                              onClick={() => handleQuickStatus(request, 'rejected')}
                              disabled={request.status !== 'pending' || !(profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin')}
                              className={cn(
                                "px-2 py-3 bg-red-650 hover:bg-red-750 text-white font-extrabold rounded-xl text-[11px] uppercase tracking-wider text-center flex items-center justify-center gap-1 transition-all active:scale-95 min-h-[44px]",
                                (request.status !== 'pending' || !(profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin')) && "opacity-30 cursor-not-allowed"
                              )}
                            >
                              Отклонить
                            </button>
                          </div>

                          {/* Secondary specific statuses: В снабжение, Счет/КП, Переназначить, Заказать, УПД... */}
                          {(request.status === 'approved' || request.status === 'working' || request.status === 'ordered' || request.status === 'partial' || canDeleteRequest(request)) && (
                            <div className="flex flex-wrap gap-2 items-center justify-end mt-1">
                              {request.status === 'approved' && (
                                <button 
                                  onClick={() => handleTakeInProcurement(request)}
                                  className="px-3 py-2 bg-sky-500 hover:bg-sky-600 text-white font-black text-[10px] uppercase tracking-wider rounded-lg shadow-sm flex items-center gap-1 cursor-pointer transition-all active:scale-95 min-h-[38px] flex-1 justify-center"
                                >
                                  <Package2 className="w-3.5 h-3.5" />
                                  <span>В снабжение</span>
                                </button>
                              )}

                              {(request.status === 'working' || request.status === 'ordered' || request.status === 'partial') && canManageProcurementRequest(request) && (
                                <>
                                  <button
                                    onClick={() => handleOpenProcurement(request)}
                                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider rounded-lg shadow-sm flex items-center gap-1 cursor-pointer transition-all active:scale-95 min-h-[38px] flex-1 justify-center"
                                    title="Загрузить счет или КП"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                    <span>Счет / КП</span>
                                  </button>
                                  <button
                                    onClick={() => handleOpenReassign(request)}
                                    className="p-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/30 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 font-bold rounded-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center shrink-0 min-h-[38px] w-10"
                                    title="Переназначить ответственного"
                                  >
                                    <UserCog className="w-4 h-4" />
                                  </button>
                                </>
                              )}

                              {request.status === 'working' && canManageProcurementRequest(request) && (
                                <button 
                                  onClick={() => handleQuickStatus(request, 'ordered')}
                                  className="px-3 py-2 bg-indigo-500 hover:bg-indigo-600 text-white font-black text-[10px] uppercase tracking-wider rounded-lg shadow-sm flex items-center gap-1 cursor-pointer transition-all active:scale-95 min-h-[38px] flex-1 justify-center"
                                >
                                  <Download className="w-3.5 h-3.5 rotate-180" />
                                  <span>Заказать</span>
                                </button>
                              )}

                              {(request.status === 'approved' || request.status === 'working' || request.status === 'ordered' || request.status === 'partial' || (profile?.role === 'super_admin' && request.status === 'pending')) && (
                                <button 
                                  onClick={() => handleOpenDelivery(request)}
                                  className={cn(
                                    'px-3 py-2 text-white font-black text-[10px] uppercase tracking-wider rounded-lg shadow-sm flex items-center gap-1 cursor-pointer transition-all active:scale-95 whitespace-nowrap min-h-[38px] flex-1 justify-center',
                                    request.status === 'partial'
                                      ? 'bg-amber-600 hover:bg-amber-700'
                                      : 'bg-sky-600 hover:bg-sky-700'
                                  )}
                                  title={request.status === 'partial' ? 'Принять довоз по УПД или закрыть принудительно' : 'Подтвердить получение и загрузить УПД'}
                                >
                                  <PackageCheck className="w-4 h-4" />
                                  <span>{request.status === 'partial' ? 'Принять довоз' : 'Загрузить УПД'}</span>
                                </button>
                              )}

                              {canDeleteRequest(request) && (
                                <button 
                                  onClick={() => handleOpenDelete(request)}
                                  className="p-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-900/40 text-red-650 dark:text-red-400 font-bold rounded-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center shrink-0 min-h-[38px] w-10 text-center"
                                  title="Удалить заявку"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="px-6 py-3 flex items-center justify-between gap-4">
                        <div className="flex items-center justify-center w-[30px] shrink-0" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(request.id)}
                            onChange={() => handleSelectRow(request.id)}
                            className="w-4 h-4 rounded text-primary-900 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-primary-900 cursor-pointer"
                          />
                        </div>
                        <div className="flex-1 grid grid-cols-2 md:grid-cols-[96px_1fr_1fr_104px_170px_250px] gap-4 items-center">
                          <div className="flex flex-col min-w-0">
                            <Link 
                              to={`/requests/${request.id}`}
                              className="font-bold text-slate-900 dark:text-white text-sm hover:text-primary-600 transition-colors uppercase truncate"
                            >
                              № {request.number}
                            </Link>
                            <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none mt-0.5">{formatDate(request.date)}</span>
                          </div>

                          <div className="flex flex-col min-w-0 gap-1">
                            <Link
                              to={`/requests/${request.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-sm font-bold text-slate-800 dark:text-slate-200 hover:text-primary-600 dark:hover:text-primary-400 transition-colors truncate leading-tight"
                            >
                              {request.title || 'Без названия'}
                            </Link>
                            {canViewBudget && (request.totalCost !== undefined && request.totalCost !== null || getRequestBudgetAlert(request)) && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {request.totalCost !== undefined && request.totalCost !== null && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                                    <Coins className="w-3 h-3 text-amber-500" />
                                    {formatRub(parseBudgetAmount(request.totalCost))}
                                  </span>
                                )}
                                {getRequestBudgetAlert(request) === 'overrun' && (
                                  <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                                    <AlertTriangle className="w-2.5 h-2.5" /> Перерасход
                                  </span>
                                )}
                                {getRequestBudgetAlert(request) === 'warning' && (
                                  <span className="inline-flex items-center gap-0.5 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                    <AlertTriangle className="w-2.5 h-2.5" /> ≥90% лимита
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-col min-w-0">
                            <span className="text-[13px] font-bold text-slate-600 dark:text-slate-400 truncate leading-tight">{request.projectName}</span>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 font-bold uppercase truncate">{request.budgetCode}</span>
                              {Boolean((Array.isArray(request.supplierNames) && request.supplierNames.length > 0) || request.supplierName || request.supplier || request.suppliersSummary || requestSupplierMap[request.id]?.length) && (
                                <span 
                                  className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1 py-0.2 rounded truncate max-w-[140px]" 
                                  title={`Поставщик: ${Array.isArray(request.supplierNames) ? request.supplierNames.join(', ') : (request.supplierName || request.supplier || request.suppliersSummary || requestSupplierMap[request.id]?.join(', '))}`}
                                >
                                  🚚 {Array.isArray(request.supplierNames) ? request.supplierNames.join(', ') : (request.supplierName || request.supplier || request.suppliersSummary || requestSupplierMap[request.id]?.join(', '))}
                                </span>
                              )}
                            </div>
                            {request.deliveryDate && (
                              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-500 mt-0.5 whitespace-nowrap">
                                Поставка: {formatDate(request.deliveryDate)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-500 truncate">{request.authorName}</span>
                          </div>

                          <div className="flex flex-col gap-1.5 min-w-0 justify-center">
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                status={request.status}
                                statusColors={statusColors}
                                statusLabels={statusLabels}
                                className="px-2 py-0.5 rounded-full text-[9px]"
                              />
                            </div>
                            {(request.procurementUserName || request.workingByName) && (
                              <Link
                                to={`/users?search=${encodeURIComponent(request.procurementUserName || request.workingByName)}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[10px] bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-400 border border-sky-200/70 dark:border-sky-800 px-1.5 py-0.5 rounded-md font-extrabold hover:underline leading-tight w-fit max-w-full truncate"
                                title={`Ответственный в снабжении: ${request.procurementUserName || request.workingByName} (нажмите для контактов)`}
                              >
                                <span className="truncate">В работе: {request.procurementUserName || request.workingByName}</span>
                              </Link>
                            )}
                            {(() => {
                              const isReqApproved = Boolean(request.approvedByName || request.pmApproved || request.adminApproved || request.finalApproved);
                              const approverLabel = request.approvedByName || request.pmApproverName || request.adminApproverName || request.finalApproverName || '';
                              return (
                                <div className="flex items-center gap-1.5">
                                  <div
                                    title={isReqApproved ? `Согласовано: ${approverLabel}` : 'Ожидает согласования'}
                                    className={cn(
                                      "h-5 px-1.5 rounded-md flex items-center gap-1 border transition-all text-[10px] font-bold max-w-full",
                                      isReqApproved
                                        ? "bg-emerald-50 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 shadow-sm"
                                        : "bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-400 dark:text-slate-500"
                                    )}
                                  >
                                    <ShieldCheck className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{isReqApproved ? (approverLabel || 'Согласовано') : 'Ожидает'}</span>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>

                          {/* Explicit actions column */}
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0 font-bold">
                            {request.status === 'pending' && (profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin') && (
                              <>
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleQuickStatus(request, 'approved');
                                  }}
                                  className="px-2 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg shadow-sm transition-all flex items-center gap-1 text-[10px] uppercase tracking-wider active:scale-95 cursor-pointer shrink-0"
                                  title="Согласовать заявку"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span className="hidden lg:inline">Согласовать</span>
                                </button>
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleQuickStatus(request, 'rejected');
                                  }}
                                  className="w-7 h-7 bg-red-500 hover:bg-red-600 text-white rounded-lg shadow-sm transition-all flex items-center justify-center active:scale-95 cursor-pointer shrink-0"
                                  title="Отклонить"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            {request.status === 'approved' && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleTakeInProcurement(request);
                                }}
                                className="px-2 py-1 bg-sky-500 hover:bg-sky-600 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg shadow-sm transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                                title="Взять заявку в работу снабжения"
                              >
                                <Package2 className="w-3 h-3" />
                                <span className="hidden lg:inline">В снабжение</span>
                                <span className="lg:hidden">Работа</span>
                              </button>
                            )}
                            {(request.status === 'working' || request.status === 'ordered' || request.status === 'partial') && canManageProcurementRequest(request) && (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenProcurement(request);
                                  }}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg shadow-sm transition-all flex items-center gap-1 active:scale-95 cursor-pointer whitespace-nowrap"
                                  title="Загрузить счет или КП"
                                >
                                  <Receipt className="w-3 h-3" />
                                  <span>Счет / КП</span>
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenReassign(request);
                                  }}
                                  className="p-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/30 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-lg transition-all active:scale-95 cursor-pointer shrink-0"
                                  title="Переназначить ответственного"
                                >
                                  <UserCog className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {request.status === 'working' && canManageProcurementRequest(request) && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQuickStatus(request, 'ordered');
                                }}
                                className="px-2 py-1 bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg shadow-sm transition-all flex items-center gap-1 active:scale-95 cursor-pointer"
                                title="Отметить как Заказано"
                              >
                                <Download className="w-3 h-3 rotate-180" />
                                <span>Заказать</span>
                              </button>
                            )}
                            {(request.status === 'approved' || request.status === 'working' || request.status === 'ordered' || request.status === 'partial' || (profile?.role === 'super_admin' && request.status === 'pending')) && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDelivery(request);
                                }}
                                className={cn(
                                  'px-2 py-1 text-white font-bold text-[10px] uppercase tracking-wider rounded-lg shadow-sm flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap',
                                  request.status === 'partial'
                                    ? 'bg-amber-600 hover:bg-amber-700'
                                    : 'bg-sky-600 hover:bg-sky-700'
                                )}
                                title={request.status === 'partial' ? 'Принять довоз по УПД или закрыть принудительно' : 'Доставлено (Подтвердить получение и загрузить УПД)'}
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span>{request.status === 'partial' ? 'Принять довоз' : 'Доставлено'}</span>
                              </button>
                            )}
                            {canDeleteRequest(request) && (
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDelete(request);
                                }}
                                className="p-1 px-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-900/40 text-red-650 dark:text-red-400 font-bold rounded-lg transition-all active:scale-95 cursor-pointer text-center flex items-center justify-center shrink-0"
                                title="Удалить заявку"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {request.status !== 'pending' && request.status !== 'approved' && request.status !== 'working' && request.status !== 'ordered' && request.status !== 'partial' && !canDeleteRequest(request) && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-black uppercase tracking-wider italic">Нет действий</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end w-[45px]">
                          <button 
                            onClick={() => toggleExpand(request.id)}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-all shrink-0 cursor-pointer"
                          >
                            {expandedId === request.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}
 
                    <AnimatePresence>
                      {expandedId === request.id && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 p-6"
                        >
                          {itemsLoading ? (
                            <div className="flex items-center justify-center py-4">
                              <div className="w-6 h-6 border-2 border-slate-200 dark:border-slate-700 border-t-slate-900 dark:border-t-primary-500 rounded-full animate-spin" />
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div className="flex items-center justify-between">
                                <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none font-bold">Содержимое заявки ({expandedItems.length})</h4>
                              </div>
                              <div className="grid grid-cols-1 gap-2">
                                {expandedItems.map((item: any) => (
                                  <div key={item.id} className="flex items-baseline justify-between p-3 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                                    <div className="flex flex-col">
                                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{item.materialName}</span>
                                      {item.description && <span className="text-[10px] text-slate-400 dark:text-slate-500">{item.description}</span>}
                                      {item.supplierName && (
                                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                                          Поставщик: {item.supplierName}
                                        </span>
                                      )}
                                      {(request.status === 'delivered' || request.status === 'partial' || (item.actualDeliveredQuantity || 0) > 0) && item.actualDeliveredQuantity !== undefined && (
                                        <span
                                          className={cn(
                                            'text-[10px] font-bold font-mono tabular-nums',
                                            item.actualDeliveredQuantity >= item.quantity
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : 'text-amber-600 dark:text-amber-400'
                                          )}
                                        >
                                          Принято: {item.actualDeliveredQuantity} / {item.quantity} {item.unit || 'шт'}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-right">
                                      <span className="text-sm font-black text-slate-900 dark:text-white">{item.quantity}</span>
                                      <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 ml-1 uppercase">{item.unit || 'шт'}</span>
                                    </div>
                                  </div>
                                ))}
                                {expandedItems.length === 0 && (
                                  <p className="text-center py-4 text-xs text-slate-400 dark:text-slate-600 italic">В заявке нет позиций</p>
                                )}
                              </div>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <DeliveryModal 
        isOpen={deliveryModalOpen}
        onClose={() => setDeliveryModalOpen(false)}
        request={selectedRequestForDelivery}
        items={selectedRequestItems}
        profile={profile}
      />

      {procurementModalOpen && selectedRequestForProcurement && (
        <ProcurementModal
          isOpen={procurementModalOpen}
          onClose={() => {
            setProcurementModalOpen(false);
            setSelectedRequestForProcurement(null);
          }}
          request={selectedRequestForProcurement}
          profile={profile}
        />
      )}

      {reassignModalOpen && selectedRequestForReassign && (
        <ReassignProcurementModal
          isOpen={reassignModalOpen}
          onClose={() => {
            setReassignModalOpen(false);
            setSelectedRequestForReassign(null);
          }}
          request={selectedRequestForReassign}
          profile={profile}
        />
      )}

      <DeleteConfirmationModal
        isOpen={deleteRequestModalOpen}
        onClose={() => {
          setDeleteRequestModalOpen(false);
          setRequestToDelete(null);
        }}
        onConfirm={confirmDelete}
        entityName={requestToDelete?.requestTitle || 'Без названия'}
        entityTypeLabel="заявку"
      />

      {/* Confirm Bulk Reject Modal */}
      <AnimatePresence>
        {rejectConfirmOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setRejectConfirmOpen(false);
                setBulkRejectTargets([]);
              }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            
            {/* Modal Box */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 overflow-hidden z-10"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 rounded-xl shrink-0">
                  <X className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider mb-2">
                    Подтверждение отклонения
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                    Вы уверены, что хотите отклонить <strong className="font-extrabold text-red-600 dark:text-red-400">{bulkRejectTargets.length}</strong> {bulkRejectTargets.length === 1 ? 'выбранную заявку' : bulkRejectTargets.length < 5 ? 'выбранные заявки' : 'выбранных заявок'}? Данное действие изменит их статус на «Отклонена».
                  </p>
                  
                  {/* List of requests being rejected */}
                  <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-3 max-h-40 overflow-y-auto mb-6 flex flex-col gap-2 border border-slate-100 dark:border-slate-800/60">
                    {bulkRejectTargets.map((req) => (
                      <div key={req.id} className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="truncate max-w-[70%]">#{req.number} {req.title}</span>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-800 font-black tracking-wider shrink-0 ml-2">
                          {statusLabels[req.status] || req.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-3 justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectConfirmOpen(false);
                        setBulkRejectTargets([]);
                      }}
                      className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      onClick={confirmBulkReject}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors shadow-sm active:scale-95 cursor-pointer"
                    >
                      Отклонить все
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      {/* Bulk Actions Floating Panel */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2 sm:px-5 sm:py-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col md:flex-row items-center gap-2 sm:gap-4 max-w-5xl w-[96vw] justify-between cursor-default"
          >
            <div className="flex items-center gap-3 shrink-0">
              <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 bg-primary-100 dark:bg-primary-950 text-primary-900 dark:text-primary-300 rounded-lg text-[10px] sm:text-xs font-black tracking-wider uppercase">
                Выбрано: {selectedIds.length}
              </div>
              <button
                onClick={() => setSelectedIds([])}
                className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Сбросить
              </button>
            </div>

            <div className="flex flex-nowrap md:flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1 md:pb-0 md:justify-end w-full md:w-auto scrollbar-none">
              {/* Single-Step Approval Action */}
              {(profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin') && (
                <button
                  onClick={() => handleBulkStatusChange('approved')}
                  className="px-2.5 py-1.5 sm:px-3 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] sm:text-xs uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                  title="Согласовать выбранные заявки"
                >
                  <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Согласовать ({requests.filter(r => selectedIds.includes(r.id) && r.status === 'pending').length})</span>
                </button>
              )}

              {/* In Procurement / Working Action */}
              <button
                onClick={() => handleBulkStatusChange('working')}
                className="px-2.5 py-1.5 sm:px-3 sm:py-2 bg-sky-500 hover:bg-sky-600 text-white font-bold text-[10px] sm:text-xs uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                title="Взять выбранные согласованные заявки в работу"
              >
                <Package2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>В снабжение ({requests.filter(r => selectedIds.includes(r.id) && r.status === 'approved').length})</span>
              </button>

              {/* Order Action */}
              <button
                onClick={() => handleBulkStatusChange('ordered')}
                className="px-2.5 py-1.5 sm:px-3 sm:py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] sm:text-xs uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                title="Отметить выбранные заявки в работе как заказанные"
              >
                <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5 rotate-180" />
                <span>Заказать ({requests.filter(r => selectedIds.includes(r.id) && r.status === 'working' && canManageProcurementRequest(r)).length})</span>
              </button>

              {/* Reject Action */}
              <button
                onClick={() => handleBulkStatusChange('rejected')}
                className="px-2.5 py-1.5 sm:px-3 sm:py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 dark:border-none font-bold text-[10px] sm:text-xs uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                title="Отклонить выбранные заявки"
              >
                <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Отклонить ({requests.filter(r => selectedIds.includes(r.id) && r.status !== 'rejected' && r.status !== 'delivered' && r.status !== 'partial').length})</span>
              </button>

              {/* Delete Action */}
              {requests.filter(r => selectedIds.includes(r.id) && canDeleteRequest(r)).length > 0 && (
                <button
                  onClick={handleBulkDeleteClick}
                  className="px-2.5 py-1.5 sm:px-3 sm:py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] sm:text-xs uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                  title="Удалить выбранные заявки"
                >
                  <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Удалить ({requests.filter(r => selectedIds.includes(r.id) && canDeleteRequest(r)).length})</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slide-up bottom notification modal */}
      <AnimatePresence>
        {creationNotification && (
          <motion.div
            initial={{ opacity: 0, y: 100, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 100, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="fixed bottom-6 right-6 left-6 md:left-auto md:w-[420px] bg-white dark:bg-slate-900 border border-emerald-500/30 dark:border-emerald-500/20 shadow-2xl rounded-2xl p-5 z-50 overflow-hidden"
          >
            {/* Top decorative gradient bar */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-400 via-teal-500 to-emerald-600" />
            
            <button
              onClick={() => setCreationNotification(null)}
              className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex gap-4 items-start pt-1">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-1.5 leading-snug">
                  Заявка успешно отправлена!
                </h3>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200 mt-1">
                  Заявка: <span className="text-indigo-600 dark:text-indigo-400">№{creationNotification.number}</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate italic">
                  &ldquo;{creationNotification.title}&rdquo; &bull; {creationNotification.projectName || 'Проект'}
                </p>

                {/* Dispatch Statuses */}
                <div className="mt-4 space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                  {/* Email dispatch */}
                  <div className="flex items-center justify-between text-xs gap-4">
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 min-w-0">
                      <Mail className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="truncate">
                        {creationNotification.email ? (
                          <>Почта: <span className="font-semibold text-slate-800 dark:text-slate-200">{creationNotification.email}</span></>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">Почта не указана у сотрудника</span>
                        )}
                      </span>
                    </div>
                    {creationNotification.email ? (
                      <span className="text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 flex items-center gap-0.5">
                        <Check className="w-2.5 h-2.5" /> Отправлено
                      </span>
                    ) : (
                      <span className="text-[10px] bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400 px-2 py-0.5 rounded-full shrink-0">
                        Пропущено
                      </span>
                    )}
                  </div>

                  {/* SMS dispatch */}
                  <div className="flex items-center justify-between text-xs gap-4">
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 min-w-0">
                      <MessageSquare className="w-4 h-4 text-sky-500 shrink-0" />
                      <span className="truncate">
                        {creationNotification.phone ? (
                          <>Смс: <span className="font-semibold text-slate-800 dark:text-slate-200">{creationNotification.phone}</span></>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 italic">Телефон не указан у сотрудника</span>
                        )}
                      </span>
                    </div>
                    {creationNotification.phone ? (
                      <span className="text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 flex items-center gap-0.5">
                        <Check className="w-2.5 h-2.5" /> Отправлено
                      </span>
                    ) : (
                      <span className="text-[10px] bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400 px-2 py-0.5 rounded-full shrink-0">
                        Пропущено
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => setCreationNotification(null)}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-extrabold text-[11px] uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95 cursor-pointer animate-pulse"
                  >
                    Понятно
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}



