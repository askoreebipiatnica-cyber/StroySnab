import React, { useEffect, useState } from 'react';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  addDoc, 
  deleteDoc, 
  doc, 
  updateDoc 
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { useCompanies } from '../hooks/useCompanies';
import { 
  Plus, 
  Trash2, 
  Pencil, 
  Building2, 
  Phone, 
  Mail, 
  FileSpreadsheet, 
  Search, 
  Users, 
  Briefcase, 
  X, 
  Check, 
  PlusCircle, 
  Send, 
  Paperclip, 
  Globe, 
  MapPin, 
  Settings,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import * as XLSX from 'xlsx';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';
import { isAllowedUploadFile, isSafeAttachmentUrl, SAFE_FILE_ACCEPT, sanitizeSpreadsheetCell } from '../lib/utils';


export default function Companies() {
  const { profile, selectedCompanyId } = useAuth();
  const {
    internalCompanies,
    contractors,
    projects,
    allBudgetCodes,
    companiesLoading,
    loadAllData,
  } = useCompanies();
  
  // Tab states
  const [activeTab, setActiveTab] = useState<'internal' | 'contractor'>('internal');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals visibility
  const [isInternalModalOpen, setIsInternalModalOpen] = useState(false);
  const [isContractorModalOpen, setIsContractorModalOpen] = useState(false);
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [isMailModalOpen, setIsMailModalOpen] = useState(false);

  // Form states: Internal Company
  const [editingInternalId, setEditingInternalId] = useState<string | null>(null);
  const [internalName, setInternalName] = useState('');
  const [internalActivity, setInternalActivity] = useState('Генподряд');
  const [internalRoles, setInternalRoles] = useState<string[]>(['Генподрядчик']);
  const [internalRequisites, setInternalRequisites] = useState<{ name: string; size: number; base64: string } | null>(null);

  const handleRequisitesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    try {
      let base64Data = '';
      if (file.type.startsWith('image/')) {
        base64Data = await compressImage(file);
        if (base64Data.length > 950 * 1024) {
          throw new Error('Размер изображения слишком велик даже после сжатия (максимум 700 КБ).');
        }
      } else {
        if (file.size < 700 * 1024) {
          base64Data = await fileToBase64(file);
        } else {
          throw new Error('Размер файла превышает лимит 700 КБ. Пожалуйста, сожмите или выберите файл меньшего размера.');
        }
      }

      setInternalRequisites({
        name: file.name,
        size: file.size,
        base64: base64Data
      });
      toast.success(`Файл карточки "${file.name}" загружен.`);
    } catch (err: any) {
      toast.error(err.message || 'Не удалось прочитать файл');
    }
  };

  const downloadRequisites = (requisites?: { name: string; base64: string } | null) => {
    if (!requisites || !requisites.base64) {
      toast.error('Файл реквизитов отсутствует');
      return;
    }
    if (!isSafeAttachmentUrl(requisites.base64)) {
      toast.error('Небезопасный формат файла реквизитов');
      return;
    }
    try {
      const link = document.createElement('a');
      link.href = requisites.base64;
      link.download = requisites.name || 'requisites';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Загрузка карточки предприятия начата');
    } catch (err) {
      toast.error('Не удалось скачать файл');
    }
  };

  // Form states: Contractor
  const [editingContractorId, setEditingContractorId] = useState<string | null>(null);
  const [contractorName, setContractorName] = useState('');
  const [contractorContacts, setContractorContacts] = useState('');
  const [contractorProjects, setContractorProjects] = useState<string[]>([]);
  const [contractorBudgetCodes, setContractorBudgetCodes] = useState<string[]>([]);
  const [showSystemsDropdown, setShowSystemsDropdown] = useState(false);

  // Form states: Employee
  const [selectedContractorForEmp, setSelectedContractorForEmp] = useState<any>(null);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [empName, setEmpName] = useState('');
  const [empPosition, setEmpPosition] = useState('');
  const [empPhone, setEmpPhone] = useState('+7');
  const [empEmails, setEmpEmails] = useState<string[]>(['']);

  // Mail states (Gmail simulator)
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [mailAttachments, setMailAttachments] = useState<File[]>([]);
  const [sendingMail, setSendingMail] = useState(false);

  // UI state
  const [expandedContractorCard, setExpandedContractorCard] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [contractorToDelete, setContractorToDelete] = useState<any>(null);

  useEffect(() => {
    if (profile) {
      if (profile.role !== 'admin' && profile.role !== 'super_admin') {
        setActiveTab('contractor');
      }
    }
  }, [profile]);

  // --- Internal Company Actions ---
  const saveInternalCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    
    if (!internalName.trim()) {
      toast.error('Введите название компании');
      return;
    }

    try {
      const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
      const payload = {
        name: internalName.trim(),
        activityType: 'Карточка предприятия',
        projectRoles: [],
        requisites: internalRequisites || null,
        companyId: targetCompId,
        updatedAt: new Date().toISOString()
      };

      if (editingInternalId) {
        await updateDoc(doc(db, 'internal_companies', editingInternalId), payload);
        toast.success('Компания обновлена');
      } else {
        await addDoc(collection(db, 'internal_companies'), {
          ...payload,
          createdAt: new Date().toISOString()
        });
        toast.success('Внутренняя компания добавлена');
      }
      setIsInternalModalOpen(false);
      resetInternalForm();
      loadAllData();
    } catch (err) {
      handleFirestoreError(err, editingInternalId ? OperationType.UPDATE : OperationType.CREATE, 'internal_companies');
    }
  };

  const deleteInternalCompany = async (id: string, name: string) => {
    try {
      await deleteDoc(doc(db, 'internal_companies', id));
      toast.success('Организация удалена');
      loadAllData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `internal_companies/${id}`);
    }
  };

  const resetInternalForm = () => {
    setEditingInternalId(null);
    setInternalName('');
    setInternalActivity('Карточка предприятия');
    setInternalRoles([]);
    setInternalRequisites(null);
  };

  const handleEditInternalClick = (company: any) => {
    setEditingInternalId(company.id);
    setInternalName(company.name);
    setInternalActivity(company.activityType || 'Карточка предприятия');
    setInternalRoles(company.projectRoles || []);
    setInternalRequisites(company.requisites || null);
    setIsInternalModalOpen(true);
  };

  const toggleInternalRole = (role: string) => {
    if (internalRoles.includes(role)) {
      setInternalRoles(internalRoles.filter(r => r !== role));
    } else {
      setInternalRoles([...internalRoles, role]);
    }
  };


  // --- Contractor Actions ---
  const saveContractor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    if (!contractorName.trim()) {
      toast.error('Укажите наименование подрядчика');
      return;
    }
    if (contractorProjects.length === 0) {
      toast.error('Привяжите подрядчика хотя бы к одному строительному объекту');
      return;
    }

    try {
      const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
      const payload: any = {
        name: contractorName.trim(),
        contacts: contractorContacts.trim(),
        projectIds: contractorProjects,
        budgetCodeIds: contractorBudgetCodes,
        companyId: targetCompId,
        updatedAt: new Date().toISOString()
      };

      if (editingContractorId) {
        await updateDoc(doc(db, 'contractors', editingContractorId), payload);
        toast.success('Подрядчик обновлен');
      } else {
        payload.employees = []; // initialize empty array
        payload.createdAt = new Date().toISOString();
        await addDoc(collection(db, 'contractors'), payload);
        toast.success('Подрядчик успешно добавлен');
      }

      setIsContractorModalOpen(false);
      resetContractorForm();
      loadAllData();
    } catch (err) {
      handleFirestoreError(err, editingContractorId ? OperationType.UPDATE : OperationType.CREATE, 'contractors');
    }
  };

  const [isDeletingContractor, setIsDeletingContractor] = useState(false);

  const deleteContractor = async (id: string, _name: string) => {
    setIsDeletingContractor(true);
    try {
      await deleteDoc(doc(db, 'contractors', id));
      toast.success('Подрядчик удален');
      setDeleteModalOpen(false);
      setContractorToDelete(null);
      loadAllData();
    } catch (err: any) {
      toast.error('Ошибка удаления: ' + err.message);
    } finally {
      setIsDeletingContractor(false);
    }
  };

  const resetContractorForm = () => {
    setEditingContractorId(null);
    setContractorName('');
    setContractorContacts('');
    setContractorProjects([]);
    setContractorBudgetCodes([]);
    setShowSystemsDropdown(false);
  };

  const handleEditContractorClick = (contractor: any) => {
    setEditingContractorId(contractor.id);
    setContractorName(contractor.name);
    setContractorContacts(contractor.contacts || '');
    setContractorProjects(contractor.projectIds || []);
    setContractorBudgetCodes(contractor.budgetCodeIds || []);
    setShowSystemsDropdown(false);
    setIsContractorModalOpen(true);
  };

  const toggleContractorProject = (projectId: string) => {
    if (contractorProjects.includes(projectId)) {
      setContractorProjects(contractorProjects.filter(p => p !== projectId));
      // Also remove any budget code associated with this project from selected budget codes
      const codesOfProject = allBudgetCodes.filter(bc => bc.projectId === projectId).map(bc => bc.id);
      setContractorBudgetCodes(prev => prev.filter(id => !codesOfProject.includes(id)));
    } else {
      setContractorProjects([...contractorProjects, projectId]);
    }
  };

  const toggleContractorBudgetCode = (codeId: string) => {
    if (contractorBudgetCodes.includes(codeId)) {
      setContractorBudgetCodes(contractorBudgetCodes.filter(id => id !== codeId));
    } else {
      setContractorBudgetCodes([...contractorBudgetCodes, codeId]);
    }
  };


  // --- Contractor Employees Actions ---
  const saveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContractorForEmp) return;

    if (!empName.trim()) {
      toast.error('Введите ФИО сотрудника');
      return;
    }

    // Clean up empty emails (no longer mandatory)
    const validEmails = empEmails.map(m => m.trim()).filter(m => m !== '');

    try {
      const currentEmployees = selectedContractorForEmp.employees || [];
      let updatedEmployees = [...currentEmployees];

      const empPayload = {
        id: editingEmployeeId || Date.now().toString(),
        fullName: empName.trim(),
        position: empPosition.trim(),
        phone: empPhone.trim(),
        emails: validEmails,
        createdAt: new Date().toISOString()
      };

      if (editingEmployeeId) {
        updatedEmployees = updatedEmployees.map(emp => 
          emp.id === editingEmployeeId ? empPayload : emp
        );
      } else {
        updatedEmployees.push(empPayload);
      }

      await updateDoc(doc(db, 'contractors', selectedContractorForEmp.id), {
        employees: updatedEmployees,
        updatedAt: new Date().toISOString()
      });

      toast.success(editingEmployeeId ? 'Данные сотрудника обновлены' : 'Сотрудник успешно добавлен');
      setIsEmployeeModalOpen(false);
      resetEmployeeForm();
      loadAllData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `contractors/${selectedContractorForEmp.id}`);
    }
  };

  const deleteEmployee = async (contractor: any, empId: string, empName: string) => {
    try {
      const currentEmployees = contractor.employees || [];
      const updatedEmployees = currentEmployees.filter((emp: any) => emp.id !== empId);

      await updateDoc(doc(db, 'contractors', contractor.id), {
        employees: updatedEmployees,
        updatedAt: new Date().toISOString()
      });

      toast.success('Сотрудник удален');
      loadAllData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `contractors/${contractor.id}`);
    }
  };

  const resetEmployeeForm = () => {
    setEditingEmployeeId(null);
    setEmpName('');
    setEmpPosition('');
    setEmpPhone('+7');
    setEmpEmails(['']);
  };

  const handleAddEmployeeClick = (contractor: any) => {
    setSelectedContractorForEmp(contractor);
    resetEmployeeForm();
    setIsEmployeeModalOpen(true);
  };

  const handleEditEmployeeClick = (contractor: any, employee: any) => {
    setSelectedContractorForEmp(contractor);
    setEditingEmployeeId(employee.id);
    setEmpName(employee.fullName);
    setEmpPosition(employee.position || '');
    setEmpPhone(employee.phone || '+7');
    setEmpEmails(employee.emails && employee.emails.length > 0 ? employee.emails : ['']);
    setIsEmployeeModalOpen(true);
  };

  const addEmailField = () => {
    setEmpEmails([...empEmails, '']);
  };

  const removeEmailField = (index: number) => {
    if (empEmails.length <= 1) {
      toast.error('Должен оставаться хотя бы один email получателя');
      return;
    }
    const filtered = empEmails.filter((_, i) => i !== index);
    setEmpEmails(filtered);
  };

  const handleEmailChange = (index: number, val: string) => {
    const updated = [...empEmails];
    updated[index] = val;
    setEmpEmails(updated);
  };


  // --- Integrated Simulated mail flow ---
  const openMailComposer = (email: string) => {
    setMailTo(email);
    setMailSubject('Официальный запрос по проекту');
    setMailBody(`Здравствуйте!\n\nПросим Вас предоставить информацию по нашей заявке на объекте.\n\nС уважением,\n${profile?.fullName || 'Снаб-Эксперт'}`);
    setMailAttachments([]);
    setIsMailModalOpen(true);
  };

  const sendSimulatedEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailTo) {
      toast.error('Укажите Email получателя');
      return;
    }
    if (!mailBody.trim()) {
      toast.error('Напишите тело письма');
      return;
    }

    setSendingMail(true);
    // Mimic real network encryption delay
    setTimeout(() => {
      setSendingMail(false);
      setIsMailModalOpen(false);
      toast.success(`Письмо успешно передано на сервер отправки! В очереди получению: ${mailTo}`, {
        duration: 5000,
        icon: '📨'
      });
    }, 2000);
  };

  const handleMailFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      const validFiles: File[] = [];
      for (const f of filesArray) {
        const check = isAllowedUploadFile(f);
        if (!check.ok) {
          toast.error(`${f.name}: ${check.error}`);
        } else {
          validFiles.push(f);
        }
      }
      if (validFiles.length > 0) {
        setMailAttachments([...mailAttachments, ...validFiles]);
      }
      e.target.value = '';
    }
  };

  const removeMailAttachment = (idx: number) => {
    setMailAttachments(mailAttachments.filter((_, i) => i !== idx));
  };


  // --- EXCEL REPORT CREATOR ---
  const handleExportDirectory = () => {
    toast.loading('Подготовка реестра...', { id: 'export-direct' });

    try {
      const rows: any[] = [];

      // 1. Process Contractors (excluding Own Companies as requested)
      contractors.forEach(comp => {
        const employees = comp.employees || [];

        if (employees.length === 0) {
          rows.push({
            'Наименование организации': sanitizeSpreadsheetCell(comp.name || '—'),
            'ФИО сотрудника': '—',
            'Должность': '—',
            'Номер телефона': sanitizeSpreadsheetCell(comp.contacts || '—'),
            'Email': '—'
          });
        } else {
          employees.forEach((emp: any) => {
            rows.push({
              'Наименование организации': sanitizeSpreadsheetCell(comp.name || '—'),
              'ФИО сотрудника': sanitizeSpreadsheetCell(emp.fullName || '—'),
              'Должность': sanitizeSpreadsheetCell(emp.position || '—'),
              'Номер телефона': sanitizeSpreadsheetCell(emp.phone || '—'),
              'Email': sanitizeSpreadsheetCell((emp.emails || []).join(', ') || '—')
            });
          });
        }
      });

      // Export workbook
      const ws = XLSX.utils.json_to_sheet(rows);
      
      // Auto size column widths
      const colWidths = [
        { wch: 35 }, // Наименование организации
        { wch: 30 }, // ФИО сотрудника
        { wch: 25 }, // Должность
        { wch: 22 }, // Номер телефона
        { wch: 30 }, // Email
      ];
      ws['!cols'] = colWidths;

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Справочник организаций");
      XLSX.writeFile(wb, `Справочник_организаций_${new Date().toISOString().split('T')[0]}.xlsx`);

      toast.success('Справочник выгружен в Excel!', { id: 'export-direct' });

    } catch (err) {
      console.error(err);
      toast.error('Не удалось сгенерировать реестр.', { id: 'export-direct' });
    }
  };


  // --- Search computation ---
  const getFilteredInternal = () => {
    if (!searchQuery) return internalCompanies;
    const q = searchQuery.toLowerCase();
    return internalCompanies.filter(comp => 
      comp.name?.toLowerCase().includes(q) || 
      comp.activityType?.toLowerCase().includes(q) ||
      comp.projectRoles?.some((r: string) => r.toLowerCase().includes(q))
    );
  };

  const getFilteredContractors = () => {
    if (!searchQuery) return contractors;
    const q = searchQuery.toLowerCase();
    return contractors.filter(comp => {
      // 1. Matches contractor name or contacts
      if (comp.name?.toLowerCase().includes(q) || comp.contacts?.toLowerCase().includes(q)) {
        return true;
      }
      // 2. Matches any project name bound
      const hasMatchedProject = comp.projectIds?.some((pid: string) => {
        const p = projects.find(item => item.id === pid);
        return p?.name?.toLowerCase().includes(q);
      });
      if (hasMatchedProject) return true;

      // 3. Matches any employee/representative fullName (ФИО контактного лица)
      const hasMatchedEmployee = comp.employees?.some((emp: any) => 
        emp.fullName?.toLowerCase().includes(q) ||
        emp.position?.toLowerCase().includes(q) ||
        emp.phone?.toLowerCase().includes(q) ||
        emp.emails?.some((e: string) => e.toLowerCase().includes(q))
      );
      if (hasMatchedEmployee) return true;

      // 4. Matches any budget/performed system code or name
      const hasMatchedCode = comp.budgetCodeIds?.some((id: string) => {
        const code = allBudgetCodes.find(bc => bc.id === id);
        return code?.code?.toLowerCase().includes(q) || code?.name?.toLowerCase().includes(q);
      });
      return hasMatchedCode;
    });
  };

  const filteredInternal = getFilteredInternal();
  const filteredContractors = getFilteredContractors();

  return (
    <div className="space-y-6 md:space-y-8 transition-colors">
      
      {/* Top Banner and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
            <Building2 className="w-8 h-8 text-primary-900 dark:text-primary-500" />
            Компании и подрядчики
          </h2>
          <p className="text-xs md:text-sm text-slate-500 mt-1">Организационный справочник строительных объектов и представителей</p>
        </div>

        <button 
          onClick={handleExportDirectory}
          className="flex items-center justify-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-xs md:text-sm tracking-wide shadow-lg shadow-emerald-500/10 active:scale-95 transition-all cursor-pointer"
        >
          <FileSpreadsheet className="w-5 h-5" />
          Выгрузить справочник Excel
        </button>
      </div>

      {/* Modern Search block */}
      <div className="relative w-full">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input 
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={activeTab === 'contractor' 
            ? "Быстрый поиск по названию компании, привязанным объектам и ФИО контактного лица..."
            : "Поиск по названию компании, должности, сотруднику, ФИО, телефону или почте..."
          }
          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl pl-12 pr-4 py-3.5 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 shadow-sm font-medium transition-all"
        />
      </div>

      {/* Tabs navigation */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 gap-8">
        {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
          <button 
            onClick={() => setActiveTab('internal')}
            className={`pb-4 text-sm font-black tracking-widest uppercase transition-all flex items-center gap-2.5 relative cursor-pointer ${
              activeTab === 'internal' 
                ? 'text-primary-900 dark:text-primary-400' 
                : 'text-slate-400 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400'
            }`}
          >
            <span>Наши компании</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
              activeTab === 'internal' ? 'bg-primary-100 dark:bg-primary-950/40 text-primary-900 dark:text-primary-400' : 'bg-slate-100 dark:bg-slate-900 text-slate-500'
            }`}>
              {internalCompanies.length}
            </span>
            {activeTab === 'internal' && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-900 dark:bg-primary-500" />
            )}
          </button>
        )}

        <button 
          onClick={() => setActiveTab('contractor')}
          className={`pb-4 text-sm font-black tracking-widest uppercase transition-all flex items-center gap-2.5 relative cursor-pointer ${
            activeTab === 'contractor' 
              ? 'text-primary-900 dark:text-primary-400' 
              : 'text-slate-400 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400'
          }`}
        >
          <span>Подрядчики</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
            activeTab === 'contractor' ? 'bg-primary-100 dark:bg-primary-950/40 text-primary-900 dark:text-primary-400' : 'bg-slate-100 dark:bg-slate-900 text-slate-500'
          }`}>
            {contractors.length}
          </span>
          {activeTab === 'contractor' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-900 dark:bg-primary-500" />
          )}
        </button>
      </div>

      {/* TAB CONTENT CARDS */}
      {companiesLoading ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-64 animate-pulse" />
            <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-xl w-36 animate-pulse" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div 
                key={n} 
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between relative space-y-5 animate-pulse"
              >
                <div>
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-xl" />
                    <div className="flex gap-2">
                      <div className="w-6 h-6 bg-slate-100 dark:bg-slate-800 rounded-full" />
                      <div className="w-6 h-6 bg-slate-100 dark:bg-slate-800 rounded-full" />
                    </div>
                  </div>
                  <div className="h-5 bg-slate-250 dark:bg-slate-800 rounded-md w-3/4 mb-3" />
                  <div className="h-3 bg-slate-150 dark:bg-slate-800/80 rounded-md w-1/2" />
                </div>
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="h-3 bg-slate-100 dark:bg-slate-800/45 rounded-md w-1/3" />
                  <div className="h-12 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (activeTab === 'internal' && (profile?.role === 'admin' || profile?.role === 'super_admin')) ? (
        
        // --- OUR COMPANIES ---
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              Собственные дочерние и партнерские организации
            </h3>
            <button 
              onClick={() => { resetInternalForm(); setIsInternalModalOpen(true); }}
              className="px-4 py-2 bg-primary-900 dark:bg-primary-700 text-white font-bold rounded-xl text-xs flex items-center gap-2 hover:opacity-95 shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Добавить компанию
            </button>
          </div>

          {filteredInternal.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800">
              <Building2 className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <p className="text-sm text-slate-500">Организаций не найдено</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredInternal.map(comp => (
                <div 
                  key={comp.id} 
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group relative"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="w-10 h-10 bg-slate-50 dark:bg-slate-800/80 rounded-xl flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-slate-500" />
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => handleEditInternalClick(comp)}
                          className="p-1.5 text-slate-400 hover:text-primary-900 dark:hover:text-primary-400 transition-colors"
                          title="Редактировать"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
                          <button 
                            onClick={() => deleteInternalCompany(comp.id, comp.name)}
                            className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                            title="Удалить"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h4 className="text-base font-black text-slate-900 dark:text-white leading-snug group-hover:text-primary-900 dark:group-hover:text-primary-400 transition-colors">
                      {comp.name}
                    </h4>

                    {/* Requisites Card Attachment */}
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                      {comp.requisites ? (
                        <div className="space-y-2">
                          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.1em] block">
                            Карточка предприятия:
                          </span>
                          <button 
                            type="button"
                            onClick={() => downloadRequisites(comp.requisites)}
                            className="w-full flex items-center justify-between p-3.5 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-2xl border border-dashed border-emerald-200 dark:border-emerald-800/80 transition-all text-left group/btn cursor-pointer"
                            title="Скачать карточку предприятия"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 bg-emerald-100/50 dark:bg-emerald-900/40 rounded-xl flex items-center justify-center shrink-0">
                                <FileSpreadsheet className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-black text-slate-800 dark:text-slate-100 truncate group-hover/btn:text-emerald-700 dark:group-hover/btn:text-emerald-400 transition-colors">
                                  {comp.requisites.name}
                                </p>
                                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                                  {(comp.requisites.size / 1024).toFixed(1)} KB • Скачать
                                </p>
                               </div>
                            </div>
                          </button>
                        </div>
                      ) : (
                        <div className="py-4 px-3 bg-slate-50 dark:bg-slate-800/20 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Реквизиты не добавлены</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (

        // --- CONTRACTORS ---
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest leading-none">
                Реестр внешних подрядчиков
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                Показаны подрядные организации компании с привязкой к строительным объектам
              </p>
            </div>
            <button 
              onClick={() => { resetContractorForm(); setIsContractorModalOpen(true); }}
              className="px-4 py-2.5 bg-primary-900 dark:bg-primary-700 hover:bg-primary-950 dark:hover:bg-primary-600 text-white font-bold rounded-2xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-primary-900/10 active:scale-95 transition-all cursor-pointer whitespace-nowrap self-stretch sm:self-auto"
            >
              <Plus className="w-4 h-4" /> Добавить подрядчика
            </button>
          </div>

                     {/* Dedicated Contractor Quick Search Input Bar */}
          <div className="relative w-full bg-slate-50 dark:bg-slate-900/40 p-4 rounded-3xl border border-slate-150 dark:border-slate-800/80 flex flex-col md:flex-row gap-4 items-center">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Быстрый поиск подрядчика по названию компании, объекту привязки (ЖК...) или ФИО представителя..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-10 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-450 dark:placeholder-slate-500 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 shadow-sm font-medium transition-all"
              />
              {searchQuery && (
                <button 
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white p-1 cursor-pointer"
                  title="Очистить"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest whitespace-nowrap shrink-0 flex items-center gap-1.5 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200/60 dark:border-slate-800/60 shadow-xs self-stretch md:self-auto justify-center">
              Результаты: <span className="text-primary-900 dark:text-primary-400 font-black">{filteredContractors.length}</span> из {contractors.length}
            </div>
          </div>

          {filteredContractors.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800">
              <Users className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <p className="text-sm text-slate-500">Подрядчиков не найдено</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredContractors.map(comp => {
                const isExpanded = expandedContractorCard === comp.id;
                const activeEmployees = comp.employees || [];

                // Gather all emails belonging to this contractor:
                const contractorEmailsList: string[] = [];
                activeEmployees.forEach((emp: any) => {
                  if (emp.emails && Array.isArray(emp.emails)) {
                    emp.emails.forEach((email: string) => {
                      const trimmed = email.trim();
                      if (trimmed && !contractorEmailsList.includes(trimmed)) {
                        contractorEmailsList.push(trimmed);
                      }
                    });
                  }
                });
                const allContractorEmailsJoined = contractorEmailsList.join(', ');

                return (
                  <div 
                    key={comp.id} 
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm transition-all"
                  >
                    
                    {/* Contractor Header Line */}
                    <div 
                      onClick={() => setExpandedContractorCard(isExpanded ? null : comp.id)}
                      className="p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-all select-none"
                    >
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 bg-indigo-5:50 dark:bg-indigo-950/45 rounded-2xl flex flex-shrink-0 items-center justify-center text-primary-900 dark:text-primary-400">
                          <Briefcase className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-base md:text-lg font-black text-slate-900 dark:text-white leading-tight">
                            {comp.name}
                          </h4>
                          
                          {comp.contacts && (
                            <p className="text-xs text-slate-505 dark:text-slate-400 font-medium">
                              Контакты: <span className="font-bold text-slate-705 dark:text-slate-300">{comp.contacts}</span>
                            </p>
                          )}

                          {/* Binding Projects */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" /> Объекты:
                            </span>
                            {comp.projectIds && comp.projectIds.length > 0 ? (
                              comp.projectIds.map((pid: string) => {
                                const p = projects.find(item => item.id === pid);
                                return (
                                  <span 
                                    key={pid}
                                    className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wide border border-slate-200/40 dark:border-slate-700/40"
                                  >
                                    {p ? p.name : pid}
                                  </span>
                                );
                              })
                            ) : (
                              <span className="text-[10px] text-red-500 font-bold">Обязательная привязка отсутствует!</span>
                            )}
                          </div>

                          {/* Executed Systems */}
                          {comp.budgetCodeIds && comp.budgetCodeIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-2">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5 text-indigo-550 dark:text-indigo-400" /> Выполняемые системы:
                              </span>
                              {comp.budgetCodeIds.map((id: string) => {
                                const code = allBudgetCodes.find(bc => bc.id === id);
                                if (!code) return null;
                                return (
                                  <span 
                                    key={id}
                                    title={code.name}
                                    className="text-[10px] bg-indigo-5/50 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wide border border-indigo-250/30 dark:border-indigo-800/20"
                                  >
                                    {code.code}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Header Actions */}
                      <div 
                        onClick={(e) => e.stopPropagation()}
                        className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-end border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100 dark:border-slate-800"
                      >
                        
                        <button 
                          onClick={() => handleAddEmployeeClick(comp)}
                          className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm active:scale-95 transition-all text-center cursor-pointer min-h-[40px]"
                        >
                          <PlusCircle className="w-3.5 h-3.5" /> + Представитель
                        </button>

                        <button 
                          onClick={() => handleEditContractorClick(comp)}
                          className="p-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 transition-all cursor-pointer min-h-[40px] flex items-center justify-center"
                          title="Редактировать подрядчика"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
                          <button 
                            onClick={() => {
                              setContractorToDelete(comp);
                              setDeleteModalOpen(true);
                            }}
                            className="p-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-rose-50 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 transition-all cursor-pointer min-h-[40px] flex items-center justify-center"
                            title="Удалить подрядчика"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}

                        <button 
                          onClick={() => setExpandedContractorCard(isExpanded ? null : comp.id)}
                          className="p-2 text-slate-500 hover:text-primary-900 dark:hover:text-primary-400 flex items-center gap-1 cursor-pointer font-bold text-xs min-h-[40px]"
                        >
                          {isExpanded ? (
                            <>Скрыть <ChevronUp className="w-4 h-4" /></>
                          ) : (
                            <>Сотрудники ({activeEmployees.length}) <ChevronDown className="w-4 h-4" /></>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expandable Employee Section */}
                    {isExpanded && (
                      <div className="bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <h5 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
                            <Users className="w-4 h-4 text-slate-400" /> Официальные представители подрядчика
                          </h5>
                        </div>

                        {activeEmployees.length === 0 ? (
                          <div className="text-center py-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                            <p className="text-xs text-slate-400 font-bold">Для данного подрядчика пока не указано сотрудников.</p>
                            <button 
                              onClick={() => handleAddEmployeeClick(comp)}
                              className="text-[10px] font-black text-primary-900 hover:text-primary-700 uppercase tracking-widest mt-2 block mx-auto underline"
                            >
                              Добавить первого сотрудника
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {activeEmployees.map((emp: any) => (
                              <div 
                                key={emp.id} 
                                className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800/70 p-4 rounded-2xl flex flex-col justify-between shadow-sm relative group/emp"
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-900 dark:text-white truncate">
                                        {emp.fullName}
                                      </p>
                                      {emp.position && (
                                        <p className="text-[10px] bg-indigo-50/40 text-indigo-600 dark:bg-indigo-950/10 dark:text-indigo-400 px-2 py-0.5 rounded font-black uppercase tracking-wider mt-1 inline-block">
                                          {emp.position}
                                        </p>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-1 opacity-80 lg:opacity-0 lg:group-hover/emp:opacity-100 transition-all">
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleEditEmployeeClick(comp, emp);
                                        }}
                                        className="p-1 px-1.5 bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md transition-all border border-slate-100 dark:border-slate-700 shadow-sm cursor-pointer"
                                        title="Редактировать сотрудника"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            deleteEmployee(comp, emp.id, emp.fullName);
                                          }}
                                          className="p-1 px-1.5 bg-slate-50 dark:bg-slate-800 text-slate-400 hover:text-red-500 rounded-md transition-all border border-slate-100 dark:border-slate-700 shadow-sm cursor-pointer"
                                          title="Удалить сотрудника"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="space-y-2 mt-3.5 pt-3.5 border-t border-slate-50 dark:border-slate-800">
                                    {emp.phone && (
                                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                                        <span>Тел: <strong className="text-slate-700 dark:text-slate-300">{emp.phone}</strong></span>
                                      </div>
                                    )}

                                    {/* Emails collection */}
                                    {emp.emails && emp.emails.map((email: string, idx: number) => (
                                      <div key={idx} className="flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-950/20 px-3 py-1.5 rounded-xl border border-slate-100 dark:border-slate-800/40">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                          <span className="text-xs text-slate-600 dark:text-slate-300 truncate font-semibold select-all">
                                            {email}
                                          </span>
                                        </div>
                                        
                                        <button 
                                          onClick={() => openMailComposer(allContractorEmailsJoined || email)}
                                          className="px-2 py-1 bg-white hover:bg-indigo-600 hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg text-[9px] font-black uppercase tracking-widest text-[#6366f1] transition-all flex items-center gap-1 shrink-0"
                                        >
                                          <Send className="w-2.5 h-2.5" /> Написать письмо
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}


      {/* --- FORM MODAL: OUR COMPANY --- */}
      {isInternalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setIsInternalModalOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 md:p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg md:text-xl font-black text-slate-900 dark:text-white leading-tight">
                {editingInternalId ? 'Редактировать компанию' : 'Новое внутреннее юрлицо'}
              </h3>
              <button onClick={() => setIsInternalModalOpen(false)} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveInternalCompany} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Название юрлица</label>
                <input 
                  type="text"
                  required
                  placeholder="Например: ООО Дочерняя Компания Профиль"
                  value={internalName}
                  onChange={(e) => setInternalName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                />
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-450 uppercase tracking-widest px-1 block">
                  Карточка предприятия (реквизиты)
                </label>
                
                {internalRequisites ? (
                  <div className="flex items-center justify-between p-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/60 rounded-2xl">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 bg-emerald-100/50 dark:bg-emerald-900/40 rounded-xl flex items-center justify-center shrink-0">
                        <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {internalRequisites.name}
                        </p>
                        <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-505">
                          {(internalRequisites.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>
                    
                    <button 
                      type="button"
                      onClick={() => setInternalRequisites(null)}
                      className="p-1 px-1.5 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-500 rounded-lg transition-colors border border-slate-200 dark:border-slate-700 font-bold text-[10px] flex items-center gap-1 cursor-pointer uppercase shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Удалить
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-primary-900 dark:hover:border-primary-600 bg-slate-50 dark:bg-slate-950/40 hover:bg-primary-50/10 rounded-2xl cursor-pointer transition-all group">
                    <div className="flex flex-col items-center justify-center space-y-1.5 text-center">
                      <div className="w-10 h-10 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm rounded-xl flex items-center justify-center text-slate-400 group-hover:text-primary-900 dark:group-hover:text-primary-400 transition-colors">
                        <Paperclip className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-black text-slate-700 dark:text-slate-200 tracking-wide">
                        Добавить карточку предприятия
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                        PDF, DOCX, XLSX или изображение (до 1 МБ)
                      </span>
                    </div>
                    <input 
                      type="file" 
                      onChange={handleRequisitesUpload} 
                      className="hidden" 
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                    />
                  </label>
                )}
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button 
                  type="button"
                  onClick={() => setIsInternalModalOpen(false)}
                  className="flex-1 py-3 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all text-center"
                >
                  Отмена
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-3 bg-primary-900 dark:bg-primary-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all text-center"
                >
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* --- FORM MODAL: CONTRACTOR --- */}
      {isContractorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setIsContractorModalOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 md:p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg md:text-xl font-black text-slate-900 dark:text-white leading-tight">
                {editingContractorId ? 'Редактировать подрядчика' : 'Новая подрядная организация'}
              </h3>
              <button onClick={() => setIsContractorModalOpen(false)} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveContractor} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Наименование компании</label>
                <input 
                  type="text"
                  required
                  placeholder="Например: ООО СпецМонтажКабель"
                  value={contractorName}
                  onChange={(e) => setContractorName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Общие контакты / Адрес офиса</label>
                <input 
                  type="text"
                  placeholder="Телефон приемной, email или адрес"
                  value={contractorContacts}
                  onChange={(e) => setContractorContacts(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                />
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-slate-500 uppercase px-1">Привязка к объектам строительства (обязательно)</label>
                  <span className="text-[9px] text-rose-500 font-bold uppercase tracking-widest">выберите от 1 проекта</span>
                </div>
                
                {projects.length === 0 ? (
                  <p className="text-xs text-red-500 font-bold bg-red-50 dark:bg-red-950/20 p-3 rounded-lg text-center">
                    Внимание: у вас нет зарегистрированных проектов в системе. Сначала добавьте проекты в меню!
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto flex flex-col gap-2 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    {projects.map(proj => {
                      const isChecked = contractorProjects.includes(proj.id);
                      return (
                        <button
                          type="button"
                          key={proj.id}
                          onClick={() => toggleContractorProject(proj.id)}
                          className={`flex items-center justify-between p-2.5 rounded-lg border text-xs font-bold transition-all text-left ${
                            isChecked 
                              ? 'bg-primary-950/50 dark:bg-primary-900 border-primary-900 text-slate-900 dark:text-white' 
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-slate-400" />
                            <span>{proj.name}</span>
                          </div>
                          {isChecked ? <Check className="w-4 h-4 text-primary-900 dark:text-primary-400" /> : <div className="w-4 h-4 rounded-md border border-slate-300" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Выполняемые системы (Шифры проекта / бюджета) */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowSystemsDropdown(!showSystemsDropdown)}
                  className="w-full h-11 flex items-center justify-between px-4 bg-slate-100/50 dark:bg-slate-950/40 hover:bg-slate-100 dark:hover:bg-slate-950 text-slate-700 dark:text-slate-300 font-bold rounded-2xl text-xs border border-slate-200/50 dark:border-slate-800 transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-primary-900 dark:text-primary-400" />
                    Выполняемые системы ({contractorBudgetCodes.length})
                  </span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-all ${showSystemsDropdown ? 'rotate-180' : ''}`} />
                </button>

                {showSystemsDropdown && (
                  <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-150 dark:border-slate-850 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">Шифры проекта (бюджета)</span>
                      {contractorProjects.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const applicableIds = allBudgetCodes.filter(bc => contractorProjects.includes(bc.projectId)).map(bc => bc.id);
                            if (contractorBudgetCodes.length === applicableIds.length) {
                              setContractorBudgetCodes([]);
                            } else {
                              setContractorBudgetCodes(applicableIds);
                            }
                          }}
                          className="text-[9px] font-bold text-primary-900 dark:text-primary-400 hover:opacity-80 uppercase cursor-pointer"
                        >
                          {contractorBudgetCodes.length === allBudgetCodes.filter(bc => contractorProjects.includes(bc.projectId)).length ? 'Снять все' : 'Выбрать все'}
                        </button>
                      )}
                    </div>

                    {contractorProjects.length === 0 ? (
                      <p className="text-[11px] text-amber-600 dark:text-amber-500 font-semibold italic text-center py-2 bg-amber-50/30 dark:bg-amber-950/20 rounded-xl">
                        Пожалуйста, выберите хотя бы один объект строительства выше, чтобы наполнить список систем
                      </p>
                    ) : (
                      (() => {
                        const filteredCodes = allBudgetCodes.filter(bc => contractorProjects.includes(bc.projectId));
                        if (filteredCodes.length === 0) {
                          return (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 italic text-center py-2">
                              Для выбранных объектов не найдено зарегистрированных шифров бюджета в системе
                            </p>
                          );
                        }
                        return (
                          <div className="max-h-52 overflow-y-auto scrollbar-thin border border-slate-100 dark:border-slate-850 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-slate-100/70 dark:bg-slate-900 border-b border-slate-150 dark:border-slate-850">
                                  <th className="py-2.5 px-3 text-[9px] font-black uppercase text-slate-400 dark:text-slate-505 w-12 text-center">Выбор</th>
                                  <th className="py-2.5 px-3 text-[9px] font-black uppercase text-slate-400 dark:text-slate-505 w-20">Шифр</th>
                                  <th className="py-2.5 px-3 text-[9px] font-black uppercase text-slate-400 dark:text-slate-505 max-w-[120px] truncate">Система</th>
                                  <th className="py-2.5 px-3 text-[9px] font-black uppercase text-slate-400 dark:text-slate-505">Объект</th>
                                </tr>
                              </thead>
                              <tbody>
                                {filteredCodes.map(bc => {
                                  const isSelected = contractorBudgetCodes.includes(bc.id);
                                  const projName = projects.find(p => p.id === bc.projectId)?.name || 'Объект';
                                  return (
                                    <tr 
                                      key={bc.id}
                                      onClick={() => toggleContractorBudgetCode(bc.id)}
                                      className={`border-b border-slate-100 dark:border-slate-850/60 hover:bg-slate-50/50 dark:hover:bg-slate-850/30 transition-colors cursor-pointer ${
                                        isSelected ? 'bg-primary-50/10 dark:bg-primary-950/10' : ''
                                      }`}
                                    >
                                      <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                                        <button
                                          type="button"
                                          onClick={() => toggleContractorBudgetCode(bc.id)}
                                          className="w-4 h-4 inline-flex items-center justify-center rounded-sm border border-slate-300 dark:border-slate-700 hover:border-primary-900 dark:hover:border-primary-400 cursor-pointer align-middle"
                                        >
                                          {isSelected && <Check className="w-3.5 h-3.5 text-primary-900 dark:text-primary-400 font-bold" />}
                                        </button>
                                      </td>
                                      <td className="py-2 px-3 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                                        {bc.code}
                                      </td>
                                      <td className="py-2 px-3 font-semibold text-slate-600 dark:text-slate-300">
                                        {bc.name}
                                      </td>
                                      <td className="py-2 px-3 text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase truncate max-w-[100px]">
                                        {projName}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      })()
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button 
                  type="button"
                  onClick={() => setIsContractorModalOpen(false)}
                  className="flex-1 py-3 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all text-center"
                >
                  Отмена
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-3 bg-primary-900 dark:bg-primary-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all text-center"
                >
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* --- FORM MODAL: CONTRACTOR REPRESENTATIVE --- */}
      {isEmployeeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setIsEmployeeModalOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 md:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto scrollbar-hide">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-lg md:text-xl font-black text-slate-900 dark:text-white leading-tight">
                  {editingEmployeeId ? 'Правка представителя' : 'Новое уполномоченное лицо'}
                </h3>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-1">
                  Подрядчик: {selectedContractorForEmp?.name}
                </p>
              </div>
              <button onClick={() => setIsEmployeeModalOpen(false)} className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveEmployee} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">ФИО представителя</label>
                <input 
                  type="text"
                  required
                  placeholder="Иванов Александр Леонидович"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Должность</label>
                  <input 
                    type="text"
                    placeholder="Например: Прораб / ГИП"
                    value={empPosition}
                    onChange={(e) => setEmpPosition(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Телефон</label>
                  <input 
                    type="text"
                    placeholder="+7 (995) 123-45-67"
                    value={empPhone}
                    onChange={(e) => {
                      let val = e.target.value;
                      if (!val.startsWith('+7')) {
                        val = '+7' + val.replace(/^\+?7?/, '');
                      }
                      setEmpPhone(val);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                  />
                </div>
              </div>

              {/* Emails block with limitless expansion support */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between px-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Контактные Email (для отправки)</label>
                  <button 
                    type="button" 
                    onClick={addEmailField}
                    className="text-[10px] font-bold text-primary-900 hover:text-primary-700 uppercase tracking-widest flex items-center gap-1 cursor-pointer"
                  >
                    + Добавить Email
                  </button>
                </div>

                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {empEmails.map((email, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="email"
                          value={email}
                          onChange={(e) => handleEmailChange(idx, e.target.value)}
                          placeholder="representative@work.ru"
                          className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white rounded-xl pl-10 pr-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-semibold"
                        />
                      </div>
                      
                      {empEmails.length > 1 && (
                        <button 
                          type="button"
                          onClick={() => removeEmailField(idx)}
                          className="p-2 text-slate-400 hover:text-red-500 rounded-lg cursor-pointer transition-colors shrink-0"
                          title="Удалить email"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button 
                  type="button"
                  onClick={() => setIsEmployeeModalOpen(false)}
                  className="flex-1 py-3 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all text-center"
                >
                  Отмена
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-3 bg-primary-900 dark:bg-primary-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all text-center"
                >
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* --- SIMULATED MAIL MODAL: GMAIL INTERFACE --- */}
      {isMailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setIsMailModalOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-[2rem] border border-slate-200 dark:border-slate-800 p-0 shadow-2xl overflow-hidden flex flex-col">
            
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <span className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                <Mail className="w-4 h-4 text-primary-400" /> Новое сообщение (Gmail исх.)
              </span>
              <button onClick={() => setIsMailModalOpen(false)} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-all">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={sendSimulatedEmail} className="p-6 md:p-8 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3 flex-1">
                
                {/* To Recipient */}
                <div className="flex items-center border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <span className="text-xs font-black text-slate-400 uppercase w-12 tracking-wider">Кому:</span>
                  <input 
                    type="text"
                    required
                    value={mailTo}
                    onChange={(e) => setMailTo(e.target.value)}
                    className="flex-1 bg-transparent border-none text-slate-900 dark:text-white outline-none font-bold text-xs"
                  />
                </div>

                {/* Subject */}
                <div className="flex items-center border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <span className="text-xs font-black text-slate-400 uppercase w-12 tracking-wider">Тема:</span>
                  <input 
                    type="text"
                    required
                    value={mailSubject}
                    onChange={(e) => setMailSubject(e.target.value)}
                    placeholder="Укажите тему письма"
                    className="flex-1 bg-transparent border-none text-slate-900 dark:text-white outline-none font-bold text-xs"
                  />
                </div>

                {/* Body Content */}
                <div className="py-2.5 min-h-[150px] flex flex-col">
                  <textarea 
                    value={mailBody}
                    onChange={(e) => setMailBody(e.target.value)}
                    rows={8}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-950/40 text-xs text-slate-900 dark:text-white rounded-xl p-4 outline-none border-none resize-none font-mono"
                  />
                </div>

                {/* Real-time file attachments selection */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Прикрепленные документы</span>
                    
                    <label className="text-[10px] font-bold text-[#6366f1] hover:text-indigo-700 dark:text-indigo-400 uppercase tracking-widest flex items-center gap-1.5 cursor-pointer select-none">
                      <Paperclip className="w-3.5 h-3.5" />
                      Выбрать файл
                      <input 
                        type="file" 
                        multiple 
                        accept={SAFE_FILE_ACCEPT}
                        className="hidden" 
                        onChange={handleMailFileSelect} 
                      />
                    </label>
                  </div>

                  {mailAttachments.length > 0 ? (
                    <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                      {mailAttachments.map((f, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full text-[10px] font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          <span className="truncate max-w-[150px]">{f.name}</span>
                          <span className="text-slate-400 font-mono">({(f.size / 1024).toFixed(1)} KB)</span>
                          <button 
                            type="button" 
                            onClick={() => removeMailAttachment(idx)} 
                            className="p-0.5 text-slate-400 hover:text-red-500"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 font-medium">Нет вложений. Вы можете прикрепить чертежи, ведомости или счета.</p>
                  )}
                </div>
              </div>

              {/* Sender Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 mt-4">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Шифрование связи: TLS Включено
                </span>

                <div className="flex items-center gap-3">
                  <button 
                    type="button"
                    onClick={() => setIsMailModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs uppercase tracking-wider"
                  >
                    Отмена
                  </button>
                  <button 
                    type="submit"
                    disabled={sendingMail}
                    className="px-5 py-2.5 bg-[#4f46e5] text-white font-bold rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-indigo-600/20 active:scale-95 transition-all"
                  >
                    {sendingMail ? (
                      <>
                        <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white"></div>
                        Отправка...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" /> Отправить напрямую
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setContractorToDelete(null);
        }}
        onConfirm={() => contractorToDelete && deleteContractor(contractorToDelete.id, contractorToDelete.name)}
        title="Удаление подрядчика"
        entityName={contractorToDelete?.name || ''}
        entityTypeLabel="подрядчика"
      />
    </div>
  );
}
