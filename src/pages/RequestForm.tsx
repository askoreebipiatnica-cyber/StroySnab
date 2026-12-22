import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { offlineStore } from '../lib/offlineStore';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  addDoc,
  deleteDoc,
  updateDoc,
  writeBatch,
  onSnapshot,
  orderBy,
  getCountFromServer,
  db,
  storage,
  ref,
  uploadBytes,
  getDownloadURL,
  handleFirestoreError,
  OperationType,
} from '../lib/localClient';
import { useAuth } from '../hooks/useAuth';
import { 
  Plus, 
  Trash2, 
  Save, 
  Download, 
  Upload, 
  ArrowLeft,
  Copy,
  Printer,
  Paperclip,
  History,
  FileText,
  Check,
  X,
  PackageCheck,
  Package2,
  Receipt,
  UserCog,
  ShieldCheck,
  Coins,
  AlertTriangle,
  CheckCircle2,
  Truck
} from 'lucide-react';
import { 
  useReactTable, 
  getCoreRowModel, 
  flexRender, 
  createColumnHelper 
} from '@tanstack/react-table';
import { cn, getAuthHeaders, isAllowedUploadFile, isSafeAttachmentUrl, SAFE_FILE_ACCEPT, sanitizeSpreadsheetCell, downloadAttachmentFile, formatUpdReference } from '../lib/utils';
import {
  canProfileViewBudget,
  parseBudgetAmount,
  formatRub,
  evaluateBudget,
  calculateProjectSpend,
  normalizeBudgetCodeKey,
} from '../lib/budget';
import { toast } from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { createNotification, notifyCompanyRole } from '../lib/notifications';
import MaterialAutocompleteCell from '../components/MaterialAutocompleteCell';
import PrintModal from '../components/PrintModal';
import DeliveryModal from '../components/DeliveryModal';
import ProcurementModal from '../components/ProcurementModal';
import ReassignProcurementModal from '../components/ReassignProcurementModal';
import RequestChatPanel from '../components/RequestChatPanel';
import ExcelImportModal, { type ExcelImportMode } from '../components/ExcelImportModal';
import {
  parseExcelWorkbook,
  buildImportedRows,
  type ParsedExcelSheet,
  type ImportedRequestRow,
} from '../lib/excelImport';

interface TableItem {
  id: string;
  index: number;
  materialName: string;
  unit: string;
  quantity: number;
  supplierName: string;
  article: string;
  note: string;
  actualDeliveredQuantity?: number;
  isDelivered?: boolean;
}

interface Attachment {
  id: string;
  name: string;
  url?: string;
  fileUrl?: string;
  size: number;
  createdAt: string;
  uploadedBy: string;
  uploadedById?: string;
  type?: string;
  category?: string;
  comment?: string;
  updNumber?: string;
  updDate?: string;
}

interface AuditLog {
  id: string;
  userName: string;
  action: string;
  details: string;
  createdAt: string;
}

const columnHelper = createColumnHelper<TableItem>();

export default function RequestForm() {
  const { id } = useParams();
  const { profile, user, loading: authLoading, selectedCompanyId } = useAuth();
  const navigate = useNavigate();
  const targetCompId = (profile?.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile?.companyId;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Header State
  const [requestNumber, setRequestNumber] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [budgetCodeId, setBudgetCodeId] = useState('');
  const [budgetCode, setBudgetCode] = useState('');
  const [title, setTitle] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().split('T')[0]);
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState('draft');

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

  const statusColors: any = {
    draft: 'bg-slate-100 text-slate-600',
    pending: 'bg-amber-100 text-amber-600',
    approved: 'bg-emerald-100 text-emerald-600',
    working: 'bg-blue-100 text-blue-600 border border-blue-200 shadow-sm shadow-blue-50/50',
    ordered: 'bg-indigo-100 text-indigo-600',
    partial: 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    delivered: 'bg-blue-100 text-blue-800',
    rejected: 'bg-red-100 text-red-600',
  };
  const [pmApproved, setPmApproved] = useState(false);
  const [pmApproverName, setPmApproverName] = useState('');
  const [adminApproved, setAdminApproved] = useState(false);
  const [adminApproverName, setAdminApproverName] = useState('');
  const [projectPMId, setProjectPMId] = useState('');

  // Related Data
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  // Options State
  const [projects, setProjects] = useState<any[]>([]);
  const [budgetCodes, setBudgetCodes] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);

  // Table Data
  const [data, setData] = useState<TableItem[]>([]);

  // Mobile viewport detection
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Print-related States
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [pdfAutoTrigger, setPdfAutoTrigger] = useState(false);
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [procurementModalOpen, setProcurementModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [excelImportModalOpen, setExcelImportModalOpen] = useState(false);
  const [parsedExcelSheet, setParsedExcelSheet] = useState<ParsedExcelSheet | null>(null);
  const [procurementUserName, setProcurementUserName] = useState('');
  const [procurementUserId, setProcurementUserId] = useState('');
  const [approvedByName, setApprovedByName] = useState('');
  const [requestCompanyId, setRequestCompanyId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [authorId, setAuthorId] = useState('');
  const [createdAt, setCreatedAt] = useState('');
  const canViewBudget = canProfileViewBudget(profile);
  const [totalCostInput, setTotalCostInput] = useState('');
  const [companyRequests, setCompanyRequests] = useState<any[]>([]);
  const [isSavingCost, setIsSavingCost] = useState(false);
  const [deliveryType, setDeliveryType] = useState('');
  const [forceClosed, setForceClosed] = useState(false);
  const [forceCloseReason, setForceCloseReason] = useState('');

  // Auto-backup current active draft to localStorage for offline protection
  useEffect(() => {
    if (id && id !== 'new') return; // Only backup new requests
    if (!profile) return;
    if (!projectId && !budgetCodeId && !title && data.length <= 1 && !data[0]?.materialName) return;

    const draft = {
      title,
      projectId,
      projectName,
      budgetCodeId,
      budgetCode,
      deliveryDate,
      comment,
      items: data.map(({ materialName, quantity, unit, supplierName, article, note }) => ({ materialName, quantity, unit, supplierName, article, note }))
    };

    localStorage.setItem('stroy_current_draft', JSON.stringify(draft));
  }, [title, projectId, projectName, budgetCodeId, budgetCode, deliveryDate, comment, data, id, profile]);

  // Restore current active draft on mount/load for offline protection
  useEffect(() => {
    if (id && id !== 'new') return; // Only check for new requests
    const cached = localStorage.getItem('stroy_current_draft');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (!parsed.title && !parsed.projectId && (!parsed.items || parsed.items.length === 0)) return;
        
        setTitle(parsed.title || '');
        setProjectId(parsed.projectId || '');
        setProjectName(parsed.projectName || '');
        setBudgetCodeId(parsed.budgetCodeId || '');
        setBudgetCode(parsed.budgetCode || '');
        setDeliveryDate(parsed.deliveryDate || new Date().toISOString().split('T')[0]);
        setComment(parsed.comment || '');
        if (parsed.items && parsed.items.length > 0) {
          setData(parsed.items.map((it: any, index: number) => ({
            id: crypto.randomUUID(),
            index: index + 1,
            materialName: it.materialName || '',
            unit: it.unit || 'шт',
            quantity: Number(it.quantity) || 0,
            supplierName: it.supplierName || '',
            article: it.article || '',
            note: it.note || ''
          })));
        }
        toast('Восстановлен несохраненный черновик заявки с устройства (Local-first Автосохранение)', { icon: '📝' });
      } catch (e) {
        console.error("Failed to restore storage backup:", e);
      }
    }
  }, [id]);

  useEffect(() => {
    // Wait for auth to finish loading
    if (authLoading) return;
    
    // If auth finished and no profile, that's an error state
    if (!profile) {
      setLoading(false);
      return;
    }

    const isSuperWithAll = profile?.role === 'super_admin' && !selectedCompanyId;

    // Fetch dropdown options once
    const fetchOptions = async () => {
      try {
        const projectsSnap = isSuperWithAll
          ? await getDocs(query(collection(db, 'projects')))
          : await getDocs(query(collection(db, 'projects'), where('companyId', '==', targetCompId)));
        let allProjects = projectsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (profile?.role === 'employee') {
          const allowedIds = profile.assignedProjectIds || [];
          allProjects = allProjects.filter(p => allowedIds.includes(p.id));
        }
        setProjects(allProjects);
        
        const suppliersSnap = isSuperWithAll
          ? await getDocs(query(collection(db, 'suppliers')))
          : await getDocs(query(collection(db, 'suppliers'), where('companyId', '==', targetCompId)));
        setSuppliers(suppliersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        
        // Fetch company name
        if (targetCompId) {
          const compSnap = await getDoc(doc(db, 'companies', targetCompId));
          if (compSnap.exists()) {
            setCompanyName(compSnap.data().name || '');
          }
        } else {
          setCompanyName('Все компании');
        }

        if (canProfileViewBudget(profile)) {
          const reqSnap = isSuperWithAll
            ? await getDocs(query(collection(db, 'requests')))
            : await getDocs(query(collection(db, 'requests'), where('companyId', '==', targetCompId)));
          setCompanyRequests(reqSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        } else {
          setCompanyRequests([]);
        }
      } catch (e) {
        console.error("Error fetching options:", e);
      }
    };
    fetchOptions();

    if (!id || id === 'new') {
      setData([{
        id: crypto.randomUUID(),
        index: 1,
        materialName: '',
        unit: 'шт',
        quantity: 0,
        supplierName: '',
        article: '',
        note: ''
      }]);
      setLoading(false);
      return;
    }

    setLoading(true);
    
    // Real-time listener for current request
    const unsubscribeRequest = onSnapshot(doc(db, 'requests', id), (reqSnap) => {
      if (reqSnap.exists()) {
        const reqData = reqSnap.data();
        
        // Security check
        if (reqData.companyId !== profile.companyId && profile.role !== 'admin' && profile.role !== 'super_admin') {
          setError('Доступ запрещен');
          return;
        }

        setRequestNumber(reqData.number);
        setTitle(reqData.title || '');
        setProjectId(reqData.projectId);
        setProjectName(reqData.projectName);
        setBudgetCodeId(reqData.budgetCodeId);
        setBudgetCode(reqData.budgetCode);
        setDeliveryDate(reqData.deliveryDate);
        setComment(reqData.comment || '');
        setStatus(reqData.status);
        setPmApproved(reqData.pmApproved || false);
        setPmApproverName(reqData.pmApproverName || '');
        setAdminApproved(reqData.adminApproved || reqData.finalApproved || false);
        setAdminApproverName(reqData.adminApproverName || reqData.finalApproverName || '');
        setAuthorName(reqData.authorName || '');
        setAuthorId(reqData.authorId || '');
        setCreatedAt(reqData.createdAt || '');
        setRequestCompanyId(reqData.companyId || '');
        setProcurementUserName(reqData.procurementUserName || reqData.workingByName || '');
        setProcurementUserId(reqData.workingById || reqData.procurementUserId || '');
        setApprovedByName(
          reqData.approvedByName ||
            reqData.pmApproverName ||
            reqData.adminApproverName ||
            reqData.finalApproverName ||
            ''
        );
        setDeliveryType(reqData.deliveryType || '');
        setForceClosed(Boolean(reqData.forceClosed));
        setForceCloseReason(reqData.forceCloseReason || '');
        if (canProfileViewBudget(profile)) {
          setTotalCostInput(
            reqData.totalCost !== undefined && reqData.totalCost !== null ? String(reqData.totalCost) : ''
          );
        } else {
          setTotalCostInput('');
        }
        
        if (reqData.projectId) {
          getDoc(doc(db, 'projects', reqData.projectId))
            .then(pSnap => {
              if (pSnap.exists()) setProjectPMId(pSnap.data().projectManagerId || '');
            })
            .catch(err => {
              handleFirestoreError(err, OperationType.GET, `projects/${reqData.projectId}`);
            });
        }
      } else {
        setError('Заявка не найдена');
      }
      setLoading(false);
    }, (err) => {
      console.error("Request listener error:", err);
      setError('Ошибка загрузки данных');
      setLoading(false);
      handleFirestoreError(err, OperationType.GET, `requests/${id}`);
    });

    // Real-time listener for items
    const unsubscribeItems = onSnapshot(query(collection(db, `requests/${id}/items`), orderBy('index')), (itemsSnap) => {
      const items = itemsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as TableItem));
      // Only update local data if it's currently empty or if it's a remote change
      // Actually, for "real-time" to work when another person saves, we should update local data
      // BUT we must be careful not to overwrite the user's current edits.
      // A common pattern is to only update if not dirty, but we don't have a reliable dirty check easily.
      // For now, we update it and user loses unsaved changes if someone else saves.
      setData(items);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `requests/${id}/items`);
    });

    // Real-time listener for logs
    const unsubscribeLogs = onSnapshot(query(collection(db, `requests/${id}/logs`), orderBy('createdAt', 'desc')), (logsSnap) => {
      setLogs(logsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as AuditLog)));
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `requests/${id}/logs`);
    });

    // Real-time listener for attachments
    const unsubscribeAttachments = onSnapshot(query(collection(db, `requests/${id}/attachments`), orderBy('createdAt', 'desc')), (attSnap) => {
      setAttachments(attSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Attachment)));
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `requests/${id}/attachments`);
    });

    return () => {
      unsubscribeRequest();
      unsubscribeItems();
      unsubscribeLogs();
      unsubscribeAttachments();
    };
  }, [id, profile, authLoading]);

  // Update budget codes when project changes
  useEffect(() => {
    if (projectId && profile) {
      const p = projects.find(pr => pr.id === projectId);
      const activeCompId = p?.companyId || targetCompId;

      getDocs(query(
        collection(db, 'budget_codes'), 
        where('projectId', '==', projectId),
        where('companyId', '==', activeCompId)
      ))
        .then(snap => setBudgetCodes(snap.docs.map(doc => ({ id: doc.id, ...doc.data() }))))
        .catch(err => {
          handleFirestoreError(err, OperationType.GET, 'budget_codes');
        });
      
      if (p) {
        setProjectName(p.name);
        setProjectPMId(p.projectManagerId || '');
        
        // Generate request number for NEW requests
        if (!id || id === 'new') {
          const fetchNextNumber = async () => {
             try {
               if (!activeCompId) {
                 console.warn("fetchNextNumber: activeCompId is missing, skipping");
                 return;
               }
               const q = query(collection(db, 'requests'), where('companyId', '==', activeCompId));
               const snap = await getCountFromServer(q);
               const count = snap.data().count + 1;
               const prefix = (p.name || 'З').charAt(0).toUpperCase();
               const paddedNumber = count.toString().padStart(4, '0');
               setRequestNumber(`${prefix}-${paddedNumber}`);
             } catch (err: any) {
               console.error("Error generating next request number:", err);
               // Fallback: use prefix + date and random 3 digits as a temporary/safe unique number
               const prefix = (p?.name || 'З').charAt(0).toUpperCase();
               const randomPart = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
               const d = new Date();
               const dateStr = `${d.getDate().toString().padStart(2, '0')}${randomPart}`;
               setRequestNumber(`${prefix}-${dateStr}`);
               toast.error('Не удалось автоматически получить порядковый номер. Создан надежный временный номер.');
             }
          };
          fetchNextNumber();
        }
      }
    }
  }, [projectId, projects, profile, id]);

  const updateCellValue = useCallback((rowIndex: number, columnId: string, value: any) => {
    setData(old => old.map((row, index) => {
      if (index === rowIndex) {
        return { ...old[rowIndex], [columnId]: value };
      }
      return row;
    }));
  }, []);

  const addNewRow = useCallback(() => {
    setData(prev => [
      ...prev,
      {
        id: crypto.randomUUID(),
        index: prev.length + 1,
        materialName: '',
        unit: 'шт',
        quantity: 0,
        supplierName: '',
        article: '',
        note: ''
      }
    ]);
  }, []);

  const removeRow = useCallback((rowIndex: number) => {
    setData(prev => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, i) => i !== rowIndex).map((row, i) => ({ ...row, index: i + 1 }));
    });
  }, []);

  const copyRow = useCallback((rowIndex: number) => {
    setData(prev => {
      const rowToCopy = prev[rowIndex];
      const newRow = { ...rowToCopy, id: crypto.randomUUID(), index: prev.length + 1 };
      return [...prev, newRow];
    });
  }, []);

  const canEdit = useMemo(() => {
    if (!profile) return false;
    if (status === 'approved') return false; // Approved requests cannot be edited
    if (profile.role === 'admin' || profile.role === 'super_admin') return true;
    if (status === 'draft') return true; 
    return false;
  }, [profile, status]);

  const canChangeStatus = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'super_admin'].includes(profile.role);
  }, [profile]);

  const selectedProjectObj = useMemo(
    () => projects.find((pr) => pr.id === projectId),
    [projects, projectId]
  );

  const selectedBudgetCodeObj = useMemo(
    () => budgetCodes.find((bc) => bc.id === budgetCodeId),
    [budgetCodes, budgetCodeId]
  );

  const budgetEvaluation = useMemo(() => {
    if (!canViewBudget || !projectId) {
      return { projectEval: null, codeEval: null, currentCost: 0 };
    }
    const currentCost = parseBudgetAmount(totalCostInput) ?? 0;
    const isCounted = status !== 'rejected';
    const spend = calculateProjectSpend(
      companyRequests,
      projectId,
      selectedProjectObj?.baseCode,
      id && id !== 'new' ? id : undefined
    );
    const projectEval = evaluateBudget(
      spend.projectSpent + (isCounted ? currentCost : 0),
      selectedProjectObj?.budgetLimit
    );

    const codeKey = normalizeBudgetCodeKey(
      selectedBudgetCodeObj?.code || budgetCode,
      selectedProjectObj?.baseCode
    );
    const codeSpentBefore = codeKey ? spend.byCode[codeKey] ?? 0 : 0;
    const codeEval = selectedBudgetCodeObj
      ? evaluateBudget(
          codeSpentBefore + (isCounted ? currentCost : 0),
          selectedBudgetCodeObj.budgetLimit
        )
      : null;

    return { projectEval, codeEval, currentCost };
  }, [
    canViewBudget,
    projectId,
    totalCostInput,
    status,
    companyRequests,
    selectedProjectObj,
    selectedBudgetCodeObj,
    budgetCode,
    id,
  ]);

  const handleSaveCostOnly = async () => {
    if (!id || id === 'new' || !canViewBudget) return;
    const trimmed = totalCostInput.trim();
    const parsedCost = trimmed === '' ? null : parseBudgetAmount(trimmed);
    if (trimmed !== '' && parsedCost === null) {
      toast.error('Введите корректную сумму в рублях');
      return;
    }

    setIsSavingCost(true);
    try {
      await updateDoc(doc(db, 'requests', id), {
        totalCost: parsedCost,
        updatedAt: new Date().toISOString(),
      });
      toast.success('Сметная сумма заявки обновлена');
      if (
        budgetEvaluation.projectEval?.status === 'overrun' ||
        budgetEvaluation.codeEval?.status === 'overrun'
      ) {
        toast('Превышен сметный лимит (сохранено без блокировки)', { icon: '⚠️', duration: 5000 });
      }
    } catch (err: any) {
      toast.error('Ошибка сохранения суммы: ' + (err?.message || 'Неизвестная ошибка'));
    } finally {
      setIsSavingCost(false);
    }
  };

  const handleSave = async (isNewStatus?: string) => {
    if (!profile) return;
    if (!projectId || !budgetCodeId) {
      toast.error('Выберите проект и шифр бюджета');
      return;
    }

    if (!title.trim()) {
      toast.error('Введите краткое название заявку (поле "Название")');
      setLoading(false);
      return;
    }

    setLoading(true);
    
    // Validation
    const errors: string[] = [];
    data.forEach((row, idx) => {
      if (!row.materialName || !row.materialName.trim()) {
        errors.push(`Строка ${idx + 1}: Наименование материала обязательно`);
      }
      if (!row.unit || !row.unit.trim()) {
        errors.push(`Строка ${idx + 1}: Единица измерения обязательна`);
      }
      if (row.quantity <= 0) {
        errors.push(`Строка ${idx + 1}: Количество должно быть положительным числом`);
      }
    });

    if (errors.length > 0) {
      toast.error(
        <div className="max-h-60 overflow-auto">
          <p className="font-bold mb-1">Ошибки в позициях:</p>
          <ul className="text-xs list-disc list-inside">
            {errors.slice(0, 5).map((err, i) => <li key={i}>{err}</li>)}
            {errors.length > 5 && <li>... и еще {errors.length - 5}</li>}
          </ul>
        </div>
      );
      setLoading(false);
      return;
    }

    let finalStatus = status;
    let finalPmApproved = pmApproved;
    let finalPmApproverName = pmApproverName;
    let finalAdminApproved = adminApproved;
    let finalAdminApproverName = adminApproverName;

    const isEligibleApprover = profile.isApprover || profile.role === 'admin' || profile.role === 'super_admin';

    if (isNewStatus === 'approved' || isNewStatus === 'approve_pm' || isNewStatus === 'approve_admin') {
      if (!isEligibleApprover) {
        toast.error('Недостаточно прав для согласования');
        setLoading(false);
        return;
      }
      finalPmApproved = true;
      finalAdminApproved = true;
      finalPmApproverName = profile.fullName;
      finalAdminApproverName = profile.fullName;
      finalStatus = 'approved';
      toast.success('Заявка согласована');
    } else if (isNewStatus === 'rejected') {
      if (!isEligibleApprover) {
        toast.error('Недостаточно прав для отклонения заявки');
        setLoading(false);
        return;
      }
      finalStatus = 'rejected';
    } else if (isNewStatus === 'pending') {
      finalStatus = 'pending';
    } else if (isNewStatus) {
      finalStatus = isNewStatus;
    }

    // Validate item quantities (no NaN, Infinity, or negative quantities)
    const invalidItem = data.find(item => {
      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty < 0) return true;
      if (finalStatus !== 'draft' && item.materialName?.trim() && qty <= 0) return true;
      return false;
    });
    if (invalidItem) {
      toast.error(`Укажите корректное положительное количество для позиции "${invalidItem.materialName || 'без названия'}"`);
      setLoading(false);
      return;
    }

    const pSelected = projects.find(pr => pr.id === projectId);
    const activeCompId = pSelected?.companyId || targetCompId;

    let finalRequestNumber = requestNumber;
    if (!finalRequestNumber && (!id || id === 'new')) {
      const prefix = (pSelected?.name || 'З').charAt(0).toUpperCase();
      const randomPart = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      const d = new Date();
      const dateStr = `${d.getDate().toString().padStart(2, '0')}${randomPart}`;
      finalRequestNumber = `${prefix}-${dateStr}`;
    }

    const supplierNames = Array.from(new Set(data.map(i => i.supplierName?.trim()).filter(Boolean)));
    const parsedCostForSave = canViewBudget
      ? totalCostInput.trim() === ''
        ? null
        : parseBudgetAmount(totalCostInput)
      : undefined;

    const requestData = {
      number: finalRequestNumber,
      date: new Date().toISOString(),
      authorId: id && id !== 'new' && authorId ? authorId : profile.uid,
      authorName: id && id !== 'new' && authorName ? authorName : profile.fullName,
      title: title.trim(),
      projectId,
      projectName,
      budgetCodeId,
      budgetCode,
      status: finalStatus,
      pmApproved: finalPmApproved,
      pmApproverName: finalPmApproverName,
      adminApproved: finalAdminApproved,
      adminApproverName: finalAdminApproverName,
      ...(finalStatus === 'approved' && (isNewStatus === 'approved' || isNewStatus === 'approve_pm' || isNewStatus === 'approve_admin')
        ? {
            approvedById: profile.uid,
            approvedByName: profile.fullName,
            approvedAt: new Date().toISOString(),
          }
        : {}),
      ...(canViewBudget && parsedCostForSave !== undefined ? { totalCost: parsedCostForSave } : {}),
      deliveryDate,
      comment,
      companyId: activeCompId,
      supplierNames,
      suppliersSummary: supplierNames.join(', '),
      updatedAt: new Date().toISOString()
    };

    // Save form data temporarily in IndexedDB before attempting to sync with Firestore
    const localRequest = {
      number: finalRequestNumber,
      title: title.trim(),
      projectId,
      projectName,
      budgetCodeId,
      budgetCode,
      deliveryDate,
      comment,
      items: data.map(({ materialName, quantity, unit, supplierName, article, note, index }) => ({
        materialName,
        quantity: Number(quantity),
        unit,
        supplierName: supplierName || '',
        article: article || '',
        note: note || '',
        index: index || 1
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      companyId: activeCompId,
      authorName: requestData.authorName,
      authorId: requestData.authorId,
      status: finalStatus as any,
      pmApproved: finalPmApproved,
      pmApproverName: finalPmApproverName,
      adminApproved: finalAdminApproved,
      adminApproverName: finalAdminApproverName
    };

    let localId: number | null = null;
    try {
      localId = await offlineStore.saveRequest(localRequest);
      console.log("💾 Form data temporarily saved in IndexedDB with local id:", localId);
    } catch (err: any) {
      console.error("Local-first IndexedDB save failed:", err);
    }

    try {
      let requestId = id;
      const isNewRequest = !requestId || requestId === 'new';
      if (isNewRequest) {
        const docRef = await addDoc(collection(db, 'requests'), { ...requestData, createdAt: new Date().toISOString() });
        requestId = docRef.id;
      } else {
        await updateDoc(doc(db, 'requests', requestId), requestData);
      }

      // Sync Items only when creating or when user has edit permissions
      if (isNewRequest || canEdit) {
        const batch = writeBatch(db);
        const existingItems = await getDocs(collection(db, `requests/${requestId}/items`));
        existingItems.forEach(d => batch.delete(d.ref));

        data.forEach(item => {
          const itemRef = doc(collection(db, `requests/${requestId}/items`), item.id);
          const { id: _, ...itemPayload } = item;
          batch.set(itemRef, {
            ...itemPayload,
            quantity: Math.max(0, Number(itemPayload.quantity) || 0),
            ...(itemPayload.actualDeliveredQuantity !== undefined
              ? { actualDeliveredQuantity: Math.max(0, Number(itemPayload.actualDeliveredQuantity) || 0) }
              : {}),
            ...(itemPayload.isDelivered !== undefined ? { isDelivered: Boolean(itemPayload.isDelivered) } : {}),
            companyId: activeCompId,
          });
        });

        await batch.commit();
      }
      
      // Save Audit Log
      await addDoc(collection(db, `requests/${requestId}/logs`), {
        userId: profile.uid,
        userName: profile.fullName,
        action: isNewRequest ? 'создание' : 'редактирование',
        details: isNewStatus ? `смена статуса на ${statusLabels[finalStatus] || finalStatus}` : 'сохранение изменений',
        createdAt: new Date().toISOString()
      });

      // Clear the temporary IndexedDB cache on successful cloud write
      if (localId !== null) {
        await offlineStore.deleteRequest(localId);
      }

      toast.success('Сохранено успешно в облако!');
      if (
        canViewBudget &&
        finalStatus !== 'draft' &&
        finalStatus !== 'rejected' &&
        (budgetEvaluation.projectEval?.status === 'overrun' || budgetEvaluation.codeEval?.status === 'overrun')
      ) {
        toast('Превышен сметный лимит по объекту или шифру (заявка сохранена без блокировки)', {
          icon: '⚠️',
          duration: 6000,
        });
      }

      if (isNewRequest) {
        // Trigger Email and SMS notifications for the employee
        const email = profile?.personalEmail || '';
        const phone = profile?.phone || '';
        
        let emailSent = false;
        let smsSent = false;

        const emailSubject = `Заявка №${finalRequestNumber} успешно создана`;
        const emailBody = `Здравствуйте, ${profile?.fullName || 'сотрудник'}!\n\nВаша заявка №${finalRequestNumber} "${title.trim()}" на проект "${projectName}" успешно создана и отправлена на согласование.\n\nС уважением,\nСистема снабжения СтройСнаб`;
        const smsMessage = `Заявка №${finalRequestNumber} успешно создана. Тема: ${title.trim()}.`;
        const authHeaders = await getAuthHeaders({ 'Content-Type': 'application/json' });

        if (email) {
          try {
            const resp = await fetch('/api/notify-email', {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({
                to: email,
                subject: emailSubject,
                body: emailBody
              })
            });
            emailSent = resp.ok;
          } catch (e) {
            console.error('Error sending email:', e);
          }
        }

        if (phone) {
          try {
            const resp = await fetch('/api/notify-sms', {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({
                to: phone,
                message: smsMessage
              })
            });
            smsSent = resp.ok;
          } catch (e) {
            console.error('Error sending SMS:', e);
          }
        }

        // Store details in sessionStorage for the bottom popup on the redirect page
        sessionStorage.setItem('new_request_created_details', JSON.stringify({
          number: finalRequestNumber,
          title: title.trim(),
          projectName: projectName,
          email: email,
          phone: phone,
          emailSent: emailSent,
          smsSent: smsSent
        }));
      }

      // Notification Logic
      if (finalStatus !== status) {
        // Notify Author if status changed and current user is not author
        if (profile.uid !== requestData.authorId) {
          await createNotification({
            userId: requestData.authorId,
            title: `Статус заявки №${finalRequestNumber} изменен`,
            message: `Новый статус: ${statusLabels[finalStatus] || finalStatus}. Изменил: ${profile.fullName}`,
            type: 'status_change',
            link: `/requests/${requestId}`,
            companyId: activeCompId
          });
        }

        // Notify Admins if status is pending
        if (finalStatus === 'pending') {
          await notifyCompanyRole(activeCompId, 'admin', {
            title: 'Новая заявка на согласование',
            message: `Заявка №${finalRequestNumber} от ${requestData.authorName} требует вашего внимания.`,
            type: 'approval_required',
            link: `/requests/${requestId}`
          });
          await notifyCompanyRole(activeCompId, 'super_admin', {
            title: 'Новая заявка на согласование',
            message: `Заявка №${finalRequestNumber} от ${requestData.authorName} требует вашего внимания.`,
            type: 'approval_required',
            link: `/requests/${requestId}`
          });
        }
      }

      localStorage.removeItem('stroy_current_draft');
      navigate('/requests');
    } catch (error: any) {
      console.warn("⚠️ Firestore write failed, utilizing fallback IndexedDB backup:", error);
      if (localId !== null) {
        toast.success(`Сохранено локально в IndexedDB (буфер №ОФ-${localId})! Заявка автоматически отправится в облако при обнаружении сети на стройке.`, {
          duration: 10000,
          icon: '💾'
        });
        localStorage.removeItem('stroy_current_draft');
        navigate('/requests');
      } else {
        toast.error('Ошибка сохранения: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const filledExistingRows = useMemo(
    () =>
      data.filter(
        (r) =>
          r.materialName.trim() !== '' ||
          Number(r.quantity) > 0 ||
          r.note.trim() !== '' ||
          r.article.trim() !== '' ||
          r.supplierName.trim() !== ''
      ),
    [data]
  );

  const applyImportedRows = useCallback(
    (rows: ImportedRequestRow[], mode: ExcelImportMode) => {
      if (rows.length === 0) {
        toast.error('В файле не найдено позиций с заполненным наименованием');
        return;
      }

      const toTableItems = (list: ImportedRequestRow[], startIdx: number): TableItem[] =>
        list.map((row, i) => ({
          id: crypto.randomUUID(),
          index: startIdx + i + 1,
          materialName: row.materialName,
          unit: row.unit || 'шт',
          quantity: row.quantity,
          supplierName: row.supplierName,
          article: row.article,
          note: row.note,
        }));

      if (mode === 'append' && filledExistingRows.length > 0) {
        const reindexedExisting = filledExistingRows.map((row, idx) => ({
          ...row,
          index: idx + 1,
        }));
        const appended = toTableItems(rows, reindexedExisting.length);
        setData([...reindexedExisting, ...appended]);
        toast.success(`Добавлено позиций из Excel: ${rows.length}`);
      } else {
        setData(toTableItems(rows, 0));
        toast.success(`Загружено позиций из Excel: ${rows.length}`);
      }
    },
    [filledExistingRows]
  );

  const handleExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file works immediately
    e.target.value = '';
    if (!file) return;

    if (!canEdit) {
      toast.error('Редактирование позиций недоступно в текущем статусе заявки');
      return;
    }

    const MAX_EXCEL_SIZE_BYTES = 15 * 1024 * 1024;
    if (file.size > MAX_EXCEL_SIZE_BYTES) {
      toast.error('Файл слишком большой (максимум 15 МБ)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const buffer = event.target?.result;
        if (!(buffer instanceof ArrayBuffer)) {
          toast.error('Не удалось прочитать файл Excel');
          return;
        }

        const parsed = parseExcelWorkbook(buffer, file.name);
        const hasExisting = filledExistingRows.length > 0;

        if (parsed.confidence.materialNameDetected && !hasExisting) {
          const rows = buildImportedRows(parsed, parsed.mapping);
          if (rows.length > 0) {
            applyImportedRows(rows, 'replace');
            return;
          }
        }

        setParsedExcelSheet(parsed);
        setExcelImportModalOpen(true);
      } catch (err: any) {
        console.error('Excel import failed:', err);
        toast.error(err?.message || 'Ошибка чтения файла Excel. Проверьте формат (.xlsx, .xls, .csv).');
      }
    };
    reader.onerror = () => {
      toast.error('Ошибка чтения файла с диска');
    };
    reader.readAsArrayBuffer(file);
  };

  const handleExcelExport = () => {
    const exportData = data.map(item => ({
      '№': item.index,
      'Наименование материала': sanitizeSpreadsheetCell(item.materialName),
      'Ед. изм.': sanitizeSpreadsheetCell(item.unit),
      'Кол-во': item.quantity,
      'Поставщик': sanitizeSpreadsheetCell(item.supplierName),
      'Артикул': sanitizeSpreadsheetCell(item.article),
      'Примечание': sanitizeSpreadsheetCell(item.note)
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Позиции");
    XLSX.writeFile(wb, `Заявка_${requestNumber || 'экспорт'}.xlsx`);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (!canEdit) return;
    const clipboardData = e.clipboardData.getData('Text');
    if (!clipboardData) return;

    // Excel and Google Sheets copy data as Tab-Separated Values (TSV)
    const rows = clipboardData.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (rows.length === 0) return;

    const newItems: TableItem[] = rows.map((row, i) => {
      const cells = row.split('\t');
      const qty = parseFloat(cells[2]?.replace(',', '.')) || 0;
      return {
        id: crypto.randomUUID(),
        index: data.length + i + 1,
        materialName: cells[0] || '',
        unit: cells[1] || 'шт',
        quantity: qty,
        supplierName: cells[5] || '',
        article: cells[6] || '',
        note: cells[7] || ''
      };
    });

    if (newItems.length > 0) {
      // If we only have one semi-empty row, replace it
      if (data.length === 1 && !data[0].materialName) {
        setData(newItems.map((item, i) => ({ ...item, index: i + 1 })));
      } else {
        setData([...data, ...newItems].map((item, i) => ({ ...item, index: i + 1 })));
      }
      toast.success('Вставлено строк: ' + newItems.length);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!id || id === 'new' || !profile) {
      toast.error('Сначала сохраните заявку');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = isAllowedUploadFile(file);
    if (!validation.ok) {
      toast.error(validation.error);
      e.target.value = '';
      return;
    }

    const fileToBase64 = (f: File): Promise<string> => {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
    };

    const compressImage = async (f: File): Promise<string> => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = new Image();
          img.src = event.target?.result as string;
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            const MAX_DIM = 1200;
            if (width > MAX_DIM || height > MAX_DIM) {
              if (width > height) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
              } else {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
              }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(event.target?.result as string);
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.7);
            resolve(compressed);
          };
          img.onerror = () => resolve(event.target?.result as string);
        };
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
    };

    // Upload file to Firebase Storage
    try {
      const fileRef = ref(storage, `requests/${id}/${Date.now()}_${file.name}`);
      let downloadUrl = '';
      try {
        const uploadResult = await Promise.race([
          uploadBytes(fileRef, file),
          new Promise<any>((_, reject) => 
            setTimeout(() => reject(new Error('Время ожидания загрузки истекло')), 3000)
          )
        ]);
        downloadUrl = await Promise.race([
          getDownloadURL(uploadResult.ref),
          new Promise<string>((_, reject) => 
            setTimeout(() => reject(new Error('Время ожидания получения ссылки истекло')), 1500)
          )
        ]);
      } catch (uploadError) {
        console.warn('Error uploading inside RequestForm, using Base64 fallback if small:', uploadError);
        if (file.type.startsWith('image/')) {
          try {
            downloadUrl = await compressImage(file);
            if (downloadUrl.length > 950 * 1024) {
              throw new Error('Размер изображения слишком велик даже после сжатия (максимум 700 КБ).');
            }
          } catch (compressErr: any) {
            console.error('Image compression failed', compressErr);
            if (file.size < 700 * 1024) {
              downloadUrl = await fileToBase64(file);
            } else {
              throw new Error(compressErr.message || 'Размер изображения слишком велик (максимум 700 КБ).');
            }
          }
        } else {
          if (file.size < 700 * 1024) {
            downloadUrl = await fileToBase64(file);
          } else {
            throw new Error('Размер файла превышает лимит 700 КБ. Пожалуйста, сожмите или выберите файл меньшего размера.');
          }
        }
      }

      const attachment: Omit<Attachment, 'id'> = {
        name: file.name,
        url: downloadUrl,
        fileUrl: downloadUrl,
        type: file.type,
        size: file.size,
        createdAt: new Date().toISOString(),
        uploadedBy: profile.fullName,
        uploadedById: profile.uid,
      };
      const added = await addDoc(collection(db, `requests/${id}/attachments`), attachment);
      setAttachments(prev => [{ id: added.id, ...attachment }, ...prev]);
      toast.success('Файл успешно загружен и прикреплен');
    } catch (error: any) {
      console.error('Upload error in RequestForm:', error);
      toast.error(error.message || 'Ошибка загрузки файла');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadAttachment = async (att: Attachment) => {
    const targetUrl = att.url || att.fileUrl || '';
    if (!isSafeAttachmentUrl(targetUrl)) {
      toast.error('Невозможно скачать файл: небезопасная или отсутствующая ссылка');
      return;
    }
    try {
      await downloadAttachmentFile(targetUrl, att.name || 'attachment');
    } catch (err: any) {
      toast.error(err?.message || 'Ошибка при скачивании файла');
    }
  };

  const columns = useMemo(() => [
    columnHelper.accessor('index', {
      header: '№',
      cell: info => <span className="text-slate-400 text-xs font-mono">{info.getValue()}</span>,
      size: 50,
    }),
    columnHelper.accessor('materialName', {
      header: 'Наименование материала',
      cell: ({ row, getValue }) => (
        <MaterialAutocompleteCell
          value={getValue()}
          rowIndex={row.index}
          canEdit={canEdit}
          budgetCodes={budgetCodes}
          projectId={projectId}
          projects={projects}
          onValueChange={updateCellValue}
          setBudgetCodeId={setBudgetCodeId}
          setBudgetCode={setBudgetCode}
        />
      ),
      size: 400,
    }),
    columnHelper.accessor('unit', {
      header: 'Ед. изм.',
      cell: ({ row, getValue }) => (
        <select 
          value={getValue()} 
          onChange={e => updateCellValue(row.index, 'unit', e.target.value)}
          disabled={!canEdit}
          className={cn(
            "w-full bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-100 dark:focus:bg-slate-800 focus:text-slate-900 dark:focus:text-white px-2 py-1 rounded text-center disabled:cursor-not-allowed border-b-2 appearance-none cursor-pointer",
            !getValue() ? "border-red-200 focus:border-red-500" : "border-transparent focus:border-slate-400 dark:focus:border-slate-500"
          )}
        >
          <option value="шт" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">шт</option>
          <option value="поддон" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">поддон</option>
          <option value="м" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">м</option>
          <option value="м2" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">м2</option>
          <option value="м3" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">м3</option>
          <option value="кг" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">кг</option>
          <option value="т" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">т</option>
          <option value="л" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">л</option>
          <option value="пог.м" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">пог.м</option>
          <option value="упак" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">упак</option>
          <option value="рул" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">рул</option>
          <option value="компл" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">компл</option>
        </select>
      ),
      size: 90,
    }),
    columnHelper.accessor('quantity', {
      header: 'Кол-во',
      cell: ({ row, getValue }) => {
        const accepted = row.original.actualDeliveredQuantity;
        const showAccepted =
          accepted !== undefined &&
          (status === 'partial' || status === 'delivered' || accepted > 0);
        return (
          <div className="space-y-1">
            <input 
              type="number"
              min="0.001"
              step="any"
              value={getValue()} 
              onChange={e => updateCellValue(row.index, 'quantity', parseFloat(e.target.value))}
              disabled={!canEdit}
              className={cn(
                "w-full bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-100 dark:focus:bg-slate-800 focus:text-slate-900 dark:focus:text-white px-2 py-1 rounded text-right disabled:cursor-not-allowed border-b-2",
                getValue() <= 0 ? "border-red-200 focus:border-red-500" : "border-transparent focus:border-slate-400 dark:focus:border-slate-500"
              )}
            />
            {showAccepted && (
              <span
                className={cn(
                  'block text-right text-[10px] font-bold font-mono tabular-nums px-2',
                  (accepted || 0) >= (Number(getValue()) || 0)
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                )}
              >
                Принято: {accepted} / {getValue()}
              </span>
            )}
          </div>
        );
      },
      size: 115,
    }),
    columnHelper.accessor('supplierName', {
      header: 'Поставщик',
      cell: ({ row, getValue }) => (
        <input 
          value={getValue()} 
          onChange={e => updateCellValue(row.index, 'supplierName', e.target.value)}
          disabled={!canEdit}
          className="w-full bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-100 dark:focus:bg-slate-800 focus:text-slate-900 dark:focus:text-white px-2 py-1 rounded disabled:cursor-not-allowed"
          list="suppliers-list"
        />
      ),
      size: 150,
    }),
    columnHelper.accessor('article', {
      header: 'Артикул',
      cell: ({ row, getValue }) => (
        <input 
          value={getValue()} 
          onChange={e => updateCellValue(row.index, 'article', e.target.value)}
          disabled={!canEdit}
          className="w-full bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-100 dark:focus:bg-slate-800 focus:text-slate-900 dark:focus:text-white px-2 py-1 rounded text-xs disabled:cursor-not-allowed"
        />
      ),
      size: 120,
    }),
    columnHelper.accessor('note', {
      header: 'Примечание',
      cell: ({ row, getValue }) => (
        <input 
          value={getValue()} 
          onChange={e => updateCellValue(row.index, 'note', e.target.value)}
          disabled={!canEdit}
          className="w-full bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:bg-slate-100 dark:focus:bg-slate-800 focus:text-slate-900 dark:focus:text-white px-2 py-1 rounded italic text-slate-500 dark:text-slate-400 disabled:cursor-not-allowed"
        />
      ),
      size: 200,
    }),
    columnHelper.display({
      id: 'actions',
      cell: ({ row }) => (
        <div className="flex items-center gap-1 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
          {canEdit && (
            <>
              <button onClick={() => copyRow(row.index)} className="p-1 text-slate-400 hover:text-slate-900"><Copy className="w-4 h-4" /></button>
              <button onClick={() => removeRow(row.index)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
            </>
          )}
        </div>
      ),
      size: 80,
    }),
  ], [canEdit, updateCellValue, copyRow, removeRow, status]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  if (loading && (!id || id === 'new')) return (
    <div className="p-10 text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-slate-900 mx-auto mb-4"></div>
      <div>Загрузка...</div>
    </div>
  );

  if (error) return (
    <div className="p-10 text-center space-y-4">
      <div className="text-red-500 font-bold">Ошибка: {error}</div>
      <button 
        onClick={() => navigate('/requests')}
        className="px-4 py-2 bg-slate-900 text-white rounded-lg"
      >
        Вернуться к списку
      </button>
    </div>
  );

  if (!profile && !authLoading) return (
    <div className="p-10 text-center space-y-4">
      <div className="text-xl font-bold text-slate-900">Профиль не найден</div>
      <p className="text-slate-500 max-w-md mx-auto">
        Мы нашли вашу учетную запись ({user?.email}), но данные вашего профиля в базе отсутствуют. 
        Пожалуйста, обратитесь к администратору.
      </p>
      <div className="text-xs text-slate-400 p-2 bg-slate-50 rounded inline-block font-mono">
        UID: {user?.uid || 'неизвестен'}
      </div>
      <div className="flex flex-col items-center gap-3 mt-6">
        <div className="flex justify-center gap-3">
          <button 
            onClick={() => navigate('/login')}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg shadow-sm hover:bg-slate-50"
          >
            К логину
          </button>
          <button 
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            Обновить
          </button>
        </div>
        
        {user && (
          <button 
            onClick={async () => {
              try {
                const companyId = crypto.randomUUID();
                const nowIso = new Date().toISOString();
                await setDoc(doc(db, 'companies', companyId), {
                  id: companyId,
                  name: 'Моя компания',
                  ownerId: user.uid,
                  createdAt: nowIso,
                  settings: {
                    currency: 'RUB',
                    vat: 20,
                  },
                });
                await setDoc(doc(db, 'users', user.uid), {
                  email: user.email,
                  fullName: user.displayName || user.email?.split('@')[0] || 'Пользователь',
                  role: 'admin',
                  isApprover: true,
                  companyId,
                  createdAt: nowIso
                });
                toast.success('Профиль администратора компании создан!');
                window.location.reload();
              } catch (e: any) {
                toast.error('Ошибка создания: ' + e.message);
              }
            }}
            className="px-6 py-3 bg-slate-900 text-white rounded-xl shadow-lg hover:bg-slate-800 transition-all font-bold animate-pulse"
          >
            Создать профиль администратора компании
          </button>
        )}
      </div>
    </div>
  );

  const isExistingRequest = Boolean(id && id !== 'new');
  const isEligibleApprover = Boolean(
    profile?.isApprover || profile?.role === 'admin' || profile?.role === 'super_admin'
  );
  const canManageProcurement = Boolean(
    profile?.role === 'admin' ||
      profile?.role === 'super_admin' ||
      (procurementUserId && procurementUserId === profile?.uid)
  );
  const isRequestApproved = Boolean(approvedByName || pmApproved || adminApproved);
  const displayApproverName = approvedByName || pmApproverName || adminApproverName || '';

  const handleTakeInProcurement = async () => {
    if (!id || id === 'new' || !profile) return;
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'requests', id), {
        status: 'working',
        workingAt: nowIso,
        updatedAt: nowIso,
        procurementUserId: profile.uid,
        procurementUserName: profile.fullName || profile.email || 'Снабженец',
        procurementUserEmail: profile.email || '',
        workingById: profile.uid,
        workingByName: profile.fullName || profile.email || 'Снабженец',
      });

      await addDoc(collection(db, `requests/${id}/logs`), {
        userId: profile.uid,
        userName: profile.fullName || 'Снабженец',
        action: 'в снабжение',
        details: 'Заявка взята в работу снабжения',
        createdAt: nowIso,
      });

      const effCompanyId = requestCompanyId || profile.companyId || '';
      if (authorId && authorId !== profile.uid && effCompanyId) {
        await createNotification({
          userId: authorId,
          companyId: effCompanyId,
          type: 'status_change',
          title: `Заявка №${requestNumber || ''} взята в работу`,
          message: `Ответственный снабженец: ${profile.fullName || 'Сотрудник'}`,
          link: `/requests/${id}`,
        });
      }

      toast.success(`Заявка №${requestNumber || ''} взята вами в работу`);
    } catch (err: any) {
      toast.error('Ошибка при взятии в работу: ' + (err?.message || 'Неизвестная ошибка'));
    }
  };

  const handleMarkOrdered = async () => {
    if (!id || id === 'new' || !profile || !canManageProcurement) return;
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'requests', id), {
        status: 'ordered',
        updatedAt: nowIso,
      });
      await addDoc(collection(db, `requests/${id}/logs`), {
        userId: profile.uid,
        userName: profile.fullName || 'Снабженец',
        action: 'заказ',
        details: 'Заявка отмечена как Заказано',
        createdAt: nowIso,
      });
      toast.success('Заявка отмечена как Заказано');
    } catch (err: any) {
      toast.error('Ошибка: ' + (err?.message || 'Неизвестная ошибка'));
    }
  };

  return (
    <div className="space-y-6 pb-20 transition-colors">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/requests')} className="p-2 text-slate-500 hover:bg-white dark:hover:bg-slate-800 rounded-full transition-all border border-transparent hover:border-slate-200 dark:hover:border-slate-700 cursor-pointer">
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
              {isExistingRequest ? `№ ${requestNumber}` : (requestNumber ? `№ ${requestNumber}` : 'Новая заявка')}
            </h2>
            <div className="flex items-center flex-wrap gap-2 mt-1">
              {canChangeStatus ? (
                <select 
                  value={status} 
                  onChange={e => {
                    if (e.target.value === 'working') {
                      void handleTakeInProcurement();
                    } else {
                      handleSave(e.target.value);
                    }
                  }}
                  className="bg-amber-50 dark:bg-amber-900/10 text-amber-700 dark:text-amber-400 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border-none outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer transition-all"
                >
                  {Object.keys(statusLabels).map(k => (
                    <option key={k} value={k} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">{statusLabels[k]}</option>
                  ))}
                </select>
              ) : (
                <span className={cn(
                  "px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest leading-none border",
                  statusColors[status] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                )}>
                  {statusLabels[status] || status}
                </span>
              )}

              {procurementUserName && (
                <Link
                  to={`/users?search=${encodeURIComponent(procurementUserName)}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800 text-[10px] font-black uppercase tracking-wider leading-none rounded-full hover:underline hover:bg-sky-100 dark:hover:bg-sky-950/50 transition-all"
                  title={`Ответственный снабженец: ${procurementUserName} (нажмите для контактов)`}
                >
                  В работе: {procurementUserName}
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Single-Step Approval Card */}
        <div className="flex items-center justify-center p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 gap-3 shadow-sm">
          <div className="flex flex-col items-center sm:items-start gap-1">
            <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none">
              Согласование
            </span>
            <div className={cn(
               "flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all",
               isRequestApproved
                 ? "bg-emerald-50 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 shadow-sm shadow-emerald-500/10"
                 : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500"
            )}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs font-bold">
                {isRequestApproved ? (displayApproverName || 'Согласовано') : 'Ожидает согласования'}
              </span>
            </div>
          </div>
          {status === 'pending' && isEligibleApprover && (
            <div className="flex items-center gap-1.5">
              <button 
                type="button"
                onClick={() => handleSave('approved')}
                className="text-[10px] bg-emerald-600 text-white px-3 py-2 rounded-xl font-black uppercase tracking-wider hover:bg-emerald-700 shadow-md shadow-emerald-600/20 active:scale-95 transition-all flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Согласовать</span>
              </button>
              <button 
                type="button"
                onClick={() => handleSave('rejected')}
                className="p-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 rounded-xl active:scale-95 transition-all cursor-pointer"
                title="Отклонить заявку"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-1 shadow-sm">
            <button onClick={handleExcelExport} className="p-2 text-slate-500 dark:text-slate-400 hover:text-primary-600 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer" title="Экспорт в Excel">
              <Download className="w-5 h-5" />
            </button>
            <label className="p-2 text-slate-500 dark:text-slate-400 hover:text-primary-600 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer" title="Импорт из Excel">
              <Upload className="w-5 h-5" />
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelImport} className="hidden" />
            </label>
            <button 
              onClick={() => {
                setPdfAutoTrigger(true);
                setPrintModalOpen(true);
              }}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer" 
              title="Скачать PDF"
            >
              <FileText className="w-5 h-5 text-red-500 dark:text-red-400" />
            </button>
            <button 
              onClick={() => setPrintModalOpen(true)}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-primary-600 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer" 
              title="Печать"
            >
              <Printer className="w-5 h-5" />
            </button>
          </div>
          <div className="w-px h-8 bg-slate-200 dark:bg-slate-800 mx-1 hidden md:block" />
          <div className="flex items-center flex-wrap gap-2">
            {isExistingRequest && status === 'approved' && (
              <button 
                type="button"
                onClick={() => void handleTakeInProcurement()}
                className="flex items-center gap-2 px-4 py-2.5 bg-sky-600 text-white rounded-xl hover:bg-sky-700 transition-all shadow-lg shadow-sky-600/20 font-bold text-sm cursor-pointer whitespace-nowrap active:scale-95"
                title="Взять заявку в работу снабжения"
              >
                <Package2 className="w-4 h-4" />
                <span>В снабжение</span>
              </button>
            )}
            {isExistingRequest && (status === 'working' || status === 'ordered' || status === 'partial') && canManageProcurement && (
              <>
                <button
                  type="button"
                  onClick={() => setProcurementModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20 font-bold text-sm cursor-pointer whitespace-nowrap active:scale-95"
                  title="Загрузить счет или КП"
                >
                  <Receipt className="w-4 h-4" />
                  <span>Счет / КП</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReassignModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/30 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-all font-bold text-sm cursor-pointer whitespace-nowrap active:scale-95"
                  title="Переназначить ответственного"
                >
                  <UserCog className="w-4 h-4" />
                  <span className="hidden sm:inline">Переназначить</span>
                </button>
              </>
            )}
            {isExistingRequest && status === 'working' && canManageProcurement && (
              <button
                type="button"
                onClick={() => void handleMarkOrdered()}
                className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-600/20 font-bold text-sm cursor-pointer whitespace-nowrap active:scale-95"
                title="Отметить как Заказано"
              >
                <Download className="w-4 h-4 rotate-180" />
                <span>Заказать</span>
              </button>
            )}
            {isExistingRequest && (status === 'approved' || status === 'working' || status === 'ordered' || status === 'partial' || (profile?.role === 'super_admin' && status === 'pending')) && (
              <button 
                type="button"
                onClick={() => setDeliveryModalOpen(true)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2.5 text-white rounded-xl transition-all shadow-lg font-bold text-sm cursor-pointer whitespace-nowrap active:scale-95',
                  status === 'partial'
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                    : 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/20'
                )}
                title={status === 'partial' ? 'Принять довоз по УПД или закрыть принудительно' : 'Доставлено (Подтвердить получение и загрузить УПД)'}
              >
                <PackageCheck className="w-4 h-4" />
                <span>{status === 'partial' ? 'Принять довоз' : 'Доставлено'}</span>
              </button>
            )}
            {canEdit && (
              <button 
                type="button"
                onClick={() => handleSave()} 
                className="flex items-center gap-2 px-4 py-2.5 bg-primary-900 text-white rounded-xl hover:opacity-90 transition-all shadow-lg shadow-primary-900/20 font-bold text-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span className="hidden sm:inline">Сохранить</span>
              </button>
            )}
            {status === 'draft' && (
              <button 
                type="button"
                onClick={() => handleSave('pending')} 
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20 font-bold text-sm cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Отправить</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content + Right-Side Request Chat Layout */}
      <div className={cn(isExistingRequest ? 'flex flex-col xl:flex-row gap-6 items-start' : 'space-y-6')}>
        <div className="flex-1 space-y-6 min-w-0 w-full">
      {/* Header Fields Card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 bg-white dark:bg-slate-900 p-6 md:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-200/20 dark:shadow-none transition-all">
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Название заявки</label>
          <input 
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            disabled={!canEdit}
            placeholder="Напр: Арматура для фундамента"
            className="w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-250 dark:border-slate-800 focus:border-primary-900 dark:focus:border-primary-600 focus:ring-2 focus:ring-primary-950/10 dark:focus:ring-primary-650/10 rounded-2xl px-4 py-3.5 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed font-bold shadow-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Проект (Объект)</label>
          <select 
            value={projectId} 
            onChange={e => setProjectId(e.target.value)}
            disabled={!canEdit}
            className="w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-250 dark:border-slate-800 focus:border-primary-900 dark:focus:border-primary-600 focus:ring-2 focus:ring-primary-950/10 dark:focus:ring-primary-650/10 rounded-2xl px-4 py-3.5 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed font-bold appearance-none cursor-pointer shadow-sm"
          >
            <option value="">Выберите объект</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Шифр бюджета</label>
          <select 
            value={budgetCodeId} 
            onChange={e => {
              setBudgetCodeId(e.target.value);
              const bc = budgetCodes.find(c => c.id === e.target.value);
              const p = projects.find(pr => pr.id === projectId);
              if (bc) {
                const fullCode = p?.baseCode ? `${p.baseCode}-${bc.code}` : bc.code;
                setBudgetCode(fullCode);
              }
            }}
            disabled={!projectId || !canEdit}
            className="w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-250 dark:border-slate-800 focus:border-primary-900 dark:focus:border-primary-600 focus:ring-2 focus:ring-primary-950/10 dark:focus:ring-primary-650/10 rounded-2xl px-4 py-3.5 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed font-bold appearance-none cursor-pointer shadow-sm disabled:bg-slate-50/50 dark:disabled:bg-slate-900/30"
          >
            <option value="">Выберите шифр</option>
            {budgetCodes.map(c => {
              const p = projects.find(pr => pr.id === projectId);
              const displayCode = p?.baseCode ? `${p.baseCode}-${c.code}` : c.code;
              return <option key={c.id} value={c.id}>{displayCode} - {c.name}</option>;
            })}
          </select>
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Дата поставки</label>
          <input 
            type="date" 
            value={deliveryDate} 
            onChange={e => setDeliveryDate(e.target.value)}
            disabled={!canEdit}
            className="w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-250 dark:border-slate-800 focus:border-primary-900 dark:focus:border-primary-600 focus:ring-2 focus:ring-primary-950/10 dark:focus:ring-primary-650/10 rounded-2xl px-4 py-3.5 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed font-bold shadow-sm" 
          />
        </div>
      </div>

      {/* Confidential Budget & Limit Panel (visible only to budget-authorized users) */}
      {canViewBudget && (
        <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 max-w-sm space-y-1.5">
              <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 px-1">
                <Coins className="w-3.5 h-3.5 text-amber-500" />
                Сумма заявки по счёту / смете (₽)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={totalCostInput}
                  onChange={(e) => setTotalCostInput(e.target.value)}
                  disabled={!canEdit && !isExistingRequest}
                  placeholder="Напр.: 250000"
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 focus:border-primary-600 rounded-xl px-4 py-2.5 outline-none transition-all font-mono font-bold text-sm tabular-nums"
                />
                {isExistingRequest && !canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleSaveCostOnly()}
                    disabled={isSavingCost}
                    className="px-4 py-2.5 bg-primary-900 text-white rounded-xl text-xs font-bold hover:opacity-90 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {isSavingCost ? 'Сохранение...' : 'Сохранить сумму'}
                  </button>
                )}
              </div>
            </div>

            {projectId && (
              <div className="flex flex-wrap items-center gap-2.5">
                {budgetEvaluation.projectEval && budgetEvaluation.projectEval.limit !== null && (
                  <div
                    className={cn(
                      'px-3.5 py-2 rounded-2xl border text-xs flex items-center gap-2 font-mono tabular-nums',
                      budgetEvaluation.projectEval.status === 'overrun'
                        ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                        : budgetEvaluation.projectEval.status === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    )}
                  >
                    {budgetEvaluation.projectEval.status === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <div>
                      <span className="font-sans text-[10px] font-black uppercase tracking-wider block">
                        Лимит объекта ({Math.round(budgetEvaluation.projectEval.percent)}%)
                      </span>
                      <span className="font-bold">
                        {formatRub(budgetEvaluation.projectEval.spent)} / {formatRub(budgetEvaluation.projectEval.limit)}
                        {budgetEvaluation.projectEval.status === 'overrun' &&
                          ` (перерасход +${formatRub(budgetEvaluation.projectEval.overrun)})`}
                      </span>
                    </div>
                  </div>
                )}

                {budgetEvaluation.codeEval && budgetEvaluation.codeEval.limit !== null && (
                  <div
                    className={cn(
                      'px-3.5 py-2 rounded-2xl border text-xs flex items-center gap-2 font-mono tabular-nums',
                      budgetEvaluation.codeEval.status === 'overrun'
                        ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                        : budgetEvaluation.codeEval.status === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    )}
                  >
                    {budgetEvaluation.codeEval.status === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <div>
                      <span className="font-sans text-[10px] font-black uppercase tracking-wider block">
                        Шифр {budgetCode} ({Math.round(budgetEvaluation.codeEval.percent)}%)
                      </span>
                      <span className="font-bold">
                        {formatRub(budgetEvaluation.codeEval.spent)} / {formatRub(budgetEvaluation.codeEval.limit)}
                        {budgetEvaluation.codeEval.status === 'overrun' &&
                          ` (перерасход +${formatRub(budgetEvaluation.codeEval.overrun)})`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {(budgetEvaluation.projectEval?.status === 'overrun' ||
            budgetEvaluation.codeEval?.status === 'overrun') && (
            <div className="px-4 py-2.5 rounded-2xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-800 flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Внимание: сумма превышает сметный лимит. Отправка и согласование заявки не блокируются, перерасход отмечен для контроля.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Partial Delivery / Forced Closure Status Banner */}
      {isExistingRequest && (status === 'partial' || (status === 'delivered' && forceClosed)) && (
        <div
          className={cn(
            'p-4 md:p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4',
            status === 'partial'
              ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
              : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
          )}
        >
          <div className="flex items-start gap-3">
            <div
              className={cn(
                'p-2.5 rounded-2xl shrink-0',
                status === 'partial'
                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              )}
            >
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                {status === 'partial'
                  ? 'Поставка принята частично — ожидается довоз остатка'
                  : 'Заявка закрыта принудительно без довоза остатка'}
              </h4>
              {status === 'partial' ? (
                <p className="text-xs text-amber-800 dark:text-amber-200 mt-0.5 font-medium">
                  Принято полностью позиций:{' '}
                  {data.filter((d) => (d.actualDeliveredQuantity || 0) >= (Number(d.quantity) || 0)).length} из {data.length}.
                  Вы можете принять следующую партию по УПД или закрыть заявку принудительно.
                </p>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                  {deliveryType === 'forced_close' && forceCloseReason ? `Причина: ${forceCloseReason}` : 'Остаток не доставлялся.'}
                </p>
              )}
            </div>
          </div>

          {status === 'partial' && (
            <button
              type="button"
              onClick={() => setDeliveryModalOpen(true)}
              className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Принять довоз / Закрыть
            </button>
          )}
        </div>
      )}

      {/* Main Table Grid */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-none overflow-hidden min-h-[400px] transition-all" onPaste={handlePaste}>
        {isMobile ? (
          <div className="p-4 space-y-4 min-h-[420px] pb-32">
            {data.map((item, rowIndex) => (
              <div 
                key={item.id || rowIndex} 
                className="p-4 rounded-2xl border border-slate-150 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-dashed border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-mono font-bold text-slate-400">Позиция #{rowIndex + 1}</span>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <button 
                        type="button" 
                        onClick={() => copyRow(rowIndex)} 
                        className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-50 dark:hover:bg-slate-855 min-h-[40px] flex items-center justify-center shrink-0 cursor-pointer"
                        title="Копировать строку"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      {data.length > 1 && (
                        <button 
                          type="button" 
                          onClick={() => removeRow(rowIndex)} 
                          className="p-2 text-red-500 hover:text-red-655 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 min-h-[40px] flex items-center justify-center shrink-0 cursor-pointer"
                          title="Удалить строку"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Наименование */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Наименование</label>
                  <MaterialAutocompleteCell
                    value={item.materialName}
                    rowIndex={rowIndex}
                    canEdit={canEdit}
                    budgetCodes={budgetCodes}
                    projectId={projectId}
                    projects={projects}
                    onValueChange={updateCellValue}
                    setBudgetCodeId={setBudgetCodeId}
                    setBudgetCode={setBudgetCode}
                  />
                </div>

                {/* Количество и Единица в два столбца */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Количество</label>
                    <input 
                      type="number"
                      min="0.001"
                      step="any"
                      value={item.quantity} 
                      onChange={e => updateCellValue(rowIndex, 'quantity', parseFloat(e.target.value) || 0)}
                      disabled={!canEdit}
                      className={cn(
                        "w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border focus:border-primary-900 dark:focus:border-primary-600 focus:ring-2 focus:ring-primary-950/10 rounded-xl px-3 py-2.5 outline-none font-bold text-sm",
                        item.quantity <= 0 ? "border-red-200" : "border-slate-205 dark:border-slate-800"
                      )}
                    />
                    {item.actualDeliveredQuantity !== undefined &&
                      (status === 'partial' || status === 'delivered' || item.actualDeliveredQuantity > 0) && (
                        <span
                          className={cn(
                            'block text-[10px] font-bold font-mono tabular-nums px-1 pt-0.5',
                            item.actualDeliveredQuantity >= item.quantity
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          )}
                        >
                          Принято: {item.actualDeliveredQuantity} / {item.quantity}
                        </span>
                      )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Единица</label>
                    <div className="relative">
                      <select 
                        value={item.unit} 
                        onChange={e => updateCellValue(rowIndex, 'unit', e.target.value)}
                        disabled={!canEdit}
                        className={cn(
                          "w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border focus:border-primary-900 focus:ring-2 focus:ring-primary-950/10 rounded-xl px-3 py-2.5 outline-none font-bold text-sm cursor-pointer",
                          !item.unit ? "border-red-200" : "border-slate-205 dark:border-slate-800"
                        )}
                      >
                        <option value="шт">шт</option>
                        <option value="поддон">поддон</option>
                        <option value="м">м</option>
                        <option value="м2">м2</option>
                        <option value="м3">м3</option>
                        <option value="кг">кг</option>
                        <option value="т">т</option>
                        <option value="л">л</option>
                        <option value="пог.м">пог.м</option>
                        <option value="упак">упак</option>
                        <option value="рул">рул</option>
                        <option value="компл">компл</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Поставщик */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Поставщик</label>
                  <input 
                    value={item.supplierName} 
                    onChange={e => updateCellValue(rowIndex, 'supplierName', e.target.value)}
                    disabled={!canEdit}
                    className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-205 dark:border-slate-800 focus:border-primary-900 focus:ring-2 focus:ring-primary-950/10 rounded-xl px-3 py-2.5 outline-none font-bold text-sm"
                    list="suppliers-list"
                  />
                </div>

                {/* Артикул */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Артикул</label>
                  <input 
                    value={item.article} 
                    onChange={e => updateCellValue(rowIndex, 'article', e.target.value)}
                    disabled={!canEdit}
                    className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-205 dark:border-slate-800 focus:border-primary-900 focus:ring-2 focus:ring-primary-950/10 rounded-xl px-3 py-2.5 outline-none font-bold text-sm"
                  />
                </div>

                {/* Примечание */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Примечание</label>
                  <input 
                    value={item.note} 
                    onChange={e => updateCellValue(rowIndex, 'note', e.target.value)}
                    disabled={!canEdit}
                    className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-205 dark:border-slate-800 focus:border-primary-900 focus:ring-2 focus:ring-primary-950/10 rounded-xl px-3 py-2.5 outline-none font-bold text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar min-h-[420px] pb-32">
            <table className="w-full border-collapse">
              <thead className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800">
                {table.getHeaderGroups().map(headerGroup => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map(header => (
                      <th key={header.id} className="px-4 py-4 text-left text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest" style={{ width: header.getSize() }}>
                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {table.getRowModel().rows.map(row => (
                  <tr key={row.id} className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors relative hover:z-10">
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className="px-3 py-3 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="p-4 bg-slate-50/30 dark:bg-slate-800/10 border-t border-slate-50 dark:border-slate-800">
          <button 
            onClick={addNewRow}
            className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 font-bold uppercase tracking-widest text-[11px] px-6 py-3 hover:bg-white dark:hover:bg-slate-800 rounded-xl transition-all active:scale-95"
          >
            <Plus className="w-5 h-5" />
            Добавить строку
          </button>
        </div>
      </div>

      {/* Footer Info */}
      <div className="flex flex-col lg:flex-row gap-6 transition-all">
        <div className="flex-1 space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-all focus-within:shadow-md">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2 block px-1">Комментарий к заявке</label>
            <textarea 
              value={comment} 
              onChange={e => setComment(e.target.value)}
              className="w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-250 dark:border-slate-800 focus:border-primary-900 dark:focus:border-primary-600 focus:ring-2 focus:ring-primary-950/10 dark:focus:ring-primary-650/10 rounded-2xl px-4 py-3 outline-none transition-all min-h-[100px] shadow-sm font-semibold"
              placeholder="Уточнения по разгрузке, контакты..."
            />
          </div>

          {/* Attachments Section */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
            <div className="flex items-center justify-between mb-4 px-1">
              <div className="flex items-center gap-2">
                <Paperclip className="w-5 h-5 text-slate-400" />
                <h3 className="font-bold text-slate-900 dark:text-white">Вложения</h3>
              </div>
              <label className="text-[10px] font-black text-primary-600 hover:text-primary-700 dark:text-primary-500 dark:hover:text-primary-400 cursor-pointer flex items-center gap-1 transition-colors uppercase tracking-widest">
                <Plus className="w-4 h-4" /> Прикрепить файл
                <input type="file" accept={SAFE_FILE_ACCEPT} onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            
            {attachments.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-600 italic px-1">Нет прикрепленных файлов (счета, КП, фото)</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {attachments.map(att => (
                  <div key={att.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl group border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-all">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center shrink-0 shadow-sm">
                        <FileText className="w-5 h-5 text-blue-500 dark:text-blue-400" />
                      </div>
                      <div className="overflow-hidden">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">{att.name}</p>
                          {att.category === 'bill' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-[9px] font-black uppercase shrink-0">
                              Счет / КП
                            </span>
                          )}
                          {att.category === 'upd' && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[9px] font-black uppercase shrink-0 font-mono">
                              УПД {formatUpdReference(att)}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold tracking-tighter">
                          {((att.size || 0) / 1024).toFixed(1)} KB • {att.uploadedBy}
                        </p>
                        {att.comment && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {att.comment}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadAttachment(att)}
                      title="Скачать вложение"
                      className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white opacity-80 lg:opacity-0 lg:group-hover:opacity-100 transition-all cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:w-80 space-y-6">
          {/* Audit Log / History */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
            <div className="flex items-center gap-2 mb-4 px-1">
              <History className="w-5 h-5 text-slate-400" />
              <h3 className="font-bold text-slate-900 dark:text-white">История</h3>
            </div>
            <div className="space-y-4 max-h-[300px] overflow-y-auto custom-scrollbar px-1">
              {logs.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-600">История пуста</p>
              ) : (
                logs.map((log, idx) => (
                  <div key={log.id} className="relative pl-4 border-l-2 border-slate-100 dark:border-slate-800 py-1 transition-all hover:translate-x-1">
                    <div className={cn(
                      "absolute left-[-5px] top-2 w-2 h-2 rounded-full ring-4 ring-white dark:ring-slate-900 transition-all",
                      idx === 0 ? "bg-primary-500 animate-pulse" : "bg-slate-300 dark:bg-slate-700"
                    )} />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{log.userName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">{log.action}: {log.details}</p>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 uppercase font-bold mt-1 tracking-tight">{new Date(log.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
        </div>

        {/* Right-Side Real-Time Per-Request Chat Panel */}
        {isExistingRequest && id && (
          <RequestChatPanel
            requestId={id}
            requestNumber={requestNumber}
            requestTitle={title}
            companyId={requestCompanyId || profile?.companyId}
            authorId={authorId}
            assigneeId={procurementUserId}
            profile={profile}
            className="xl:sticky xl:top-4"
          />
        )}
      </div>

      {/* Suppliers Logic Datalist */}
      <datalist id="suppliers-list">
        {suppliers.map(s => <option key={s.id} value={s.name} />)}
      </datalist>

      <PrintModal
        isOpen={printModalOpen}
        onClose={() => {
          setPrintModalOpen(false);
          setPdfAutoTrigger(false);
        }}
        requestNumber={requestNumber || 'ЧЕРНОВИК'}
        title={title}
        projectName={projectName}
        budgetCode={budgetCode}
        deliveryDate={deliveryDate}
        comment={comment}
        status={status}
        pmApproved={pmApproved}
        pmApproverName={pmApproverName}
        adminApproved={adminApproved}
        adminApproverName={adminApproverName}
        authorName={authorName || profile?.fullName || 'Автосохранение'}
        items={data}
        companyName={companyName}
        createdAt={createdAt || new Date().toISOString()}
        logs={logs}
        triggerDownloadOnOpen={pdfAutoTrigger}
      />

      {isExistingRequest && id && (
        <DeliveryModal
          isOpen={deliveryModalOpen}
          onClose={() => setDeliveryModalOpen(false)}
          request={{
            id,
            status,
            number: requestNumber,
            companyId: requestCompanyId || profile?.companyId,
            authorId,
          }}
          items={data}
          profile={profile}
        />
      )}

      {isExistingRequest && id && (
        <ProcurementModal
          isOpen={procurementModalOpen}
          onClose={() => setProcurementModalOpen(false)}
          request={{
            id,
            status,
            number: requestNumber,
            title,
            authorId,
            companyId: requestCompanyId || profile?.companyId,
            workingById: procurementUserId,
            workingByName: procurementUserName,
            procurementUserId,
            procurementUserName,
            totalCost: canViewBudget ? (parseBudgetAmount(totalCostInput) ?? undefined) : undefined,
          }}
          profile={profile}
        />
      )}

      {isExistingRequest && id && (
        <ReassignProcurementModal
          isOpen={reassignModalOpen}
          onClose={() => setReassignModalOpen(false)}
          request={{
            id,
            status,
            number: requestNumber,
            title,
            authorId,
            companyId: requestCompanyId || profile?.companyId,
            workingById: procurementUserId,
            workingByName: procurementUserName,
            procurementUserId,
            procurementUserName,
          }}
          profile={profile}
        />
      )}

      <ExcelImportModal
        isOpen={excelImportModalOpen}
        onClose={() => {
          setExcelImportModalOpen(false);
          setParsedExcelSheet(null);
        }}
        sheet={parsedExcelSheet}
        hasExistingRows={filledExistingRows.length > 0}
        existingRowCount={filledExistingRows.length}
        onConfirm={applyImportedRows}
      />
    </div>
  );
}
