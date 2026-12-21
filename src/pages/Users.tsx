import React, { useEffect, useState, useMemo } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  doc,
  setDoc,
  orderBy,
  limit,
  deleteDoc,
  db,
  auth,
  createEmployeeAccount,
} from '../lib/localClient';
import { useAuth } from '../hooks/useAuth';
import { Users as UsersIcon, Shield, User, Mail, Building2, Plus, X, Key, Phone, Briefcase, Pencil, Search, Trash2, Copy, Check, Coins } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { cn, generateSecurePassword } from '../lib/utils';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';

export default function Users() {
  const { profile, selectedCompanyId, setSelectedCompanyId, companies } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('+7');
  const [newUserPersonalEmail, setNewUserPersonalEmail] = useState('');
  const [newUserPosition, setNewUserPosition] = useState('');
  const [newUserRole, setNewUserRole] = useState('employee');
  const [newUserIsApprover, setNewUserIsApprover] = useState(false);
  const [newUserCanViewBudget, setNewUserCanViewBudget] = useState(false);
  const [newUserAssignedProjects, setNewUserAssignedProjects] = useState<string[]>([]);
  const [generatedId, setGeneratedId] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [createdCredentials, setCreatedCredentials] = useState<{ fullName: string; id: string; password: string } | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | null>(null);
  const [loading, setLoading] = useState(false);

  // Super Admin specific state
  const [activeTab, setActiveTab] = useState<'users' | 'companies'>('users');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<any>(null);
  const [newCompanyName, setNewCompanyName] = useState('');

  // Search parameters support
  const [searchParams, setSearchParams] = useSearchParams();
  const searchParamQuery = searchParams.get('search') || '';
  const [searchQuery, setSearchQuery] = useState(searchParamQuery);

  // Keep state in sync with URL changes
  useEffect(() => {
    setSearchQuery(searchParamQuery);
  }, [searchParamQuery]);

  // Edit State
  const [editingUser, setEditingUser] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editUserName, setEditUserName] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserPersonalEmail, setEditUserPersonalEmail] = useState('');
  const [editUserPosition, setEditUserPosition] = useState('');
  const [editUserRole, setEditUserRole] = useState('');
  const [editUserIsApprover, setEditUserIsApprover] = useState(false);
  const [editUserCanViewBudget, setEditUserCanViewBudget] = useState(false);
  const [editUserAssignedProjects, setEditUserAssignedProjects] = useState<string[]>([]);

  const [projectsList, setProjectsList] = useState<any[]>([]);

  const fetchCompanies = async () => {
    // Reactive updates handled globally by AuthProvider real-time listener
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompanyName.trim()) return;
    setLoading(true);
    try {
      const companyId = crypto.randomUUID();
      await setDoc(doc(db, 'companies', companyId), {
        id: companyId,
        name: newCompanyName.trim(),
        ownerId: profile?.uid || '',
        createdAt: new Date().toISOString(),
        settings: {
          currency: 'RUB',
          vat: 20
        }
      });
      toast.success(`Компания "${newCompanyName}" успешно создана!`);
      setNewCompanyName('');
      await fetchCompanies();
    } catch (err: any) {
      toast.error('Ошибка создания: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCompany = async (companyId: string, companyName: string) => {
    if (profile?.role !== 'super_admin') {
      toast.error('Недостаточно прав для удаления компании.');
      return;
    }
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'companies', companyId));
      toast.success(`Компания "${companyName}" успешно удалена.`);
      await fetchCompanies();
    } catch (err: any) {
      toast.error('Ошибка удаления: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (user: any) => {
    if (!user) return;
    if (user.id === profile?.uid) {
      toast.error('Нельзя удалить собственную учётную запись.');
      return;
    }
    if (user.role === 'super_admin' && profile?.role !== 'super_admin') {
      toast.error('Недостаточно прав для удаления супер-администратора.');
      return;
    }
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'users', user.id));
      if (user.customId) {
        await deleteDoc(doc(db, 'public_id_map', user.customId));
      }
      toast.success(`Сотрудник "${user.fullName}" успешно удален.`);
      setDeleteModalOpen(false);
      setUserToDelete(null);
      fetchUsers();
    } catch (err: any) {
      toast.error('Ошибка удаления сотрудника: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    if (!profile) return;
    const isSuper = profile.role === 'super_admin';
    const targetCompanyId = isSuper ? selectedCompanyId : profile.companyId;

    try {
      let q;
      if (isSuper && !selectedCompanyId) {
        // Load all users initially if no company is selected yet
        q = query(collection(db, 'users'));
      } else {
        q = query(
          collection(db, 'users'), 
          where('companyId', '==', targetCompanyId)
        );
      }
      const snap = await getDocs(q);
      const usersList = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      usersList.sort((a, b) => (a.customId || '').localeCompare(b.customId || ''));
      setUsers(usersList);

      // Fetch projects
      if (isSuper && !selectedCompanyId) {
        const projSnap = await getDocs(query(collection(db, 'projects')));
        setProjectsList(projSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      } else if (targetCompanyId) {
        const projQ = query(
          collection(db, 'projects'),
          where('companyId', '==', targetCompanyId)
        );
        const projSnap = await getDocs(projQ);
        setProjectsList(projSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      } else {
        setProjectsList([]);
      }
    } catch (e) {
      console.error("fetchUsers error:", e);
    }
  };

  useEffect(() => {
    if (profile?.role === 'super_admin') {
      fetchCompanies();
    }
  }, [profile]);

  useEffect(() => {
    fetchUsers();
  }, [profile, selectedCompanyId]);

  useEffect(() => {
    if (showAddModal) {
      generateCredentials();
    }
  }, [showAddModal, selectedCompanyId]);

  const generateCredentials = async () => {
    if (!profile) return;
    const targetCompanyId = profile.role === 'super_admin' ? selectedCompanyId : profile.companyId;
    if (!targetCompanyId) {
      toast.error('Пожалуйста, выберите или создайте компанию перед добавлением сотрудника');
      return;
    }
    
    try {
      const q = query(
        collection(db, 'users'), 
        where('companyId', '==', targetCompanyId)
      );
      const snap = await getDocs(q);
      let nextIdNum = 1;
      
      if (!snap.empty) {
        const ids = snap.docs
          .map(d => parseInt(d.data().customId))
          .filter(id => !isNaN(id));
        
        if (ids.length > 0) {
          nextIdNum = Math.max(...ids) + 1;
        }
      }
      const nextId = nextIdNum.toString().padStart(4, '0');
      const nextPass = generateSecurePassword(10);
      
      setGeneratedId(nextId);
      setGeneratedPassword(nextPass);
    } catch (e: any) {
      toast.error('Ошибка генерации ID: ' + e.message);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCompanyId = profile?.role === 'super_admin' ? selectedCompanyId : profile?.companyId;

    if (!profile || !newUserName || !generatedId || !generatedPassword || !targetCompanyId) {
      toast.error('Заполните обязательные поля и выберите компанию!');
      return;
    }

    if (newUserPersonalEmail.trim()) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(newUserPersonalEmail.trim())) {
        toast.error('Неверный формат Email в форме добавления. Пример: employee@company.com');
        return;
      }
    }

    const safeRole = newUserRole === 'admin' ? 'admin' : 'employee';

    setLoading(true);
    try {
      const email = `${generatedId}@${targetCompanyId}.local`;
      const nowIso = new Date().toISOString();

      // Create employee credentials directly on the local server without switching admin session
      const createdAccount = await createEmployeeAccount({
        email,
        password: generatedPassword,
        role: safeRole,
        companyId: targetCompanyId,
        customId: generatedId,
      });
      const uid = createdAccount.uid;

      // Create profile in local SQLite WITHOUT storing plaintext password
      await setDoc(doc(db, 'users', uid), {
        email,
        fullName: newUserName.trim(),
        phone: newUserPhone,
        personalEmail: newUserPersonalEmail.trim(),
        position: newUserPosition.trim(),
        role: safeRole,
        isApprover: newUserIsApprover,
        canViewBudget: safeRole === 'admin' ? true : newUserCanViewBudget,
        companyId: targetCompanyId,
        customId: generatedId,
        createdAt: nowIso,
        assignedProjectIds: newUserAssignedProjects
      });

      // Create public ID mapping for login resolution scoped to company
      await setDoc(doc(db, 'public_id_map', generatedId), {
        email: email,
        companyId: targetCompanyId,
        updatedAt: nowIso
      });
      
      const oneTimeCreds = {
        fullName: newUserName.trim(),
        id: generatedId,
        password: generatedPassword,
      };
      setCreatedCredentials(oneTimeCreds);
      toast.success(`Пользователь ${generatedId} создан! Сохраните пароль сейчас.`);
      setShowAddModal(false);
      setNewUserName('');
      setNewUserPhone('+7');
      setNewUserPersonalEmail('');
      setNewUserPosition('');
      setNewUserIsApprover(false);
      setNewUserCanViewBudget(false);
      setNewUserAssignedProjects([]);
      setGeneratedId('');
      setGeneratedPassword('');
      fetchUsers();
    } catch (error: any) {
      console.error(error);
      if (error.code === 'auth/email-already-in-use') {
        toast.error(`ID ${generatedId} уже используется в системе. Пожалуйста, измените ID и попробуйте снова.`);
        const nextId = (parseInt(generatedId) + 1).toString().padStart(4, '0');
        setGeneratedId(nextId);
      } else {
        toast.error('Ошибка: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCredential = async (value: string, field: 'id' | 'pass') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
      toast.success('Скопировано в буфер обмена');
    } catch {
      toast.error('Не удалось скопировать. Выделите значение вручную.');
    }
  };

  const handleRoleChange = async (targetUser: any, newRole: string) => {
    if (targetUser.role === 'super_admin' && profile?.role !== 'super_admin') {
      toast.error('Недостаточно прав для изменения роли супер-администратора');
      return;
    }
    if (newRole === 'super_admin' && profile?.role !== 'super_admin') {
      toast.error('Нельзя назначить роль супер-администратора');
      return;
    }
    try {
      await updateDoc(doc(db, 'users', targetUser.id), { role: newRole, updatedAt: new Date().toISOString() });
      fetchUsers();
      toast.success('Роль обновлена');
    } catch (e) {
      toast.error('Ошибка доступа');
    }
  };

  const startEditing = async (user: any) => {
    setEditingUser(user);
    setEditUserName(user.fullName || '');
    setEditUserPhone(user.phone || '');
    setEditUserPersonalEmail(user.personalEmail || '');
    setEditUserPosition(user.position || '');
    setEditUserRole(user.role || 'employee');
    setEditUserIsApprover(user.isApprover || false);
    setEditUserCanViewBudget(Boolean(user.canViewBudget));
    setEditUserAssignedProjects(user.assignedProjectIds || []);
    
    // Fetch projects for the user's actual company
    if (user.companyId) {
      try {
        const projQ = query(
          collection(db, 'projects'),
          where('companyId', '==', user.companyId)
        );
        const projSnap = await getDocs(projQ);
        setProjectsList(projSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (e) {
        console.error("Error fetching user projects on edit:", e);
      }
    }
    
    setShowEditModal(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !editingUser) return;

    if (editUserPersonalEmail.trim()) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(editUserPersonalEmail.trim())) {
        toast.error('Неверный формат Email. Пример: employee@company.com');
        return;
      }
    }

    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', editingUser.id), {
        fullName: editUserName,
        phone: editUserPhone,
        personalEmail: editUserPersonalEmail,
        position: editUserPosition,
        role: editUserRole,
        isApprover: editUserIsApprover,
        canViewBudget: editUserRole === 'admin' || editUserRole === 'super_admin' ? true : editUserCanViewBudget,
        assignedProjectIds: editUserAssignedProjects,
        updatedAt: new Date().toISOString()
      });

      toast.success('Данные пользователя обновлены');
      setShowEditModal(false);
      setEditingUser(null);
      fetchUsers();
    } catch (error: any) {
      console.error(error);
      toast.error('Ошибка при обновлении: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users;
    const term = searchQuery.toLowerCase().trim();
    return users.filter(u => 
      (u.fullName || '').toLowerCase().includes(term) ||
      (u.phone || '').toLowerCase().includes(term) ||
      (u.personalEmail || '').toLowerCase().includes(term) ||
      (u.position || '').toLowerCase().includes(term) ||
      (u.customId || '').toLowerCase().includes(term)
    );
  }, [users, searchQuery]);

  if (profile?.role !== 'admin' && profile?.role !== 'super_admin') {
    return <div className="p-10 text-center text-slate-500 font-bold uppercase tracking-widest">Доступ запрещен. Только для администраторов.</div>;
  }

  const isSuperAdmin = profile?.role === 'super_admin';

  return (
    <div className="space-y-8 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Панель управления доступом</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Настройка компаний, ролей и индивидуальных доступов сотрудников.</p>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={() => {
              setNewUserName('');
              setNewUserPhone('+7');
              setNewUserPersonalEmail('');
              setNewUserPosition('');
              setNewUserIsApprover(false);
              setNewUserCanViewBudget(false);
              setNewUserAssignedProjects([]);
              setGeneratedId('');
              setGeneratedPassword('');
              setShowAddModal(true);
            }}
            className="flex items-center gap-2 bg-primary-900 text-white px-6 py-3 rounded-2xl font-black uppercase text-xs tracking-widest shadow-lg hover:shadow-primary-900/20 transition-all active:scale-95"
          >
            <Plus className="w-5 h-5" />
            Добавить сотрудника
          </button>
          <UsersIcon className="w-8 h-8 text-slate-400 dark:text-slate-600 hidden sm:block" />
        </div>
      </div>

      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Company Information & Invite link block */}
          {isSuperAdmin && selectedCompanyId && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in duration-200">
              <div className="space-y-1 leading-normal">
                <span className="text-[10px] font-black text-emerald-500 dark:text-emerald-400 uppercase tracking-widest block">● Полная автономия активна</span>
                <h4 className="font-extrabold text-slate-900 dark:text-white uppercase tracking-tight text-sm">
                  Управление сотрудниками: {companies[0]?.name || 'Ваша Компания'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Сотрудники регистрируются в рамках вашей изолированной компании.</p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border dark:border-slate-850 flex flex-col gap-2 max-w-md w-full relative">
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Ссылка быстрого входа для сотрудников:</span>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="font-mono select-all break-all text-[10px] text-primary-900 dark:text-primary-450 font-bold overflow-hidden whitespace-nowrap text-ellipsis max-w-[240px]">
                    {`${window.location.origin}/login?company=${selectedCompanyId}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/login?company=${selectedCompanyId}`);
                      toast.success('Ссылка входа сотрудников скопирована!');
                    }}
                    className="p-1 px-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 rounded-lg text-[9px] uppercase font-black tracking-widest transition-all cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    Скопировать
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Search Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1">
          <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-slate-400" />
          </span>
          <input
            type="text"
            value={searchQuery || ''}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchParams(e.target.value ? { search: e.target.value } : {});
            }}
            placeholder="Поиск сотрудников по имени, телефону, email, должности или ID..."
            className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white pl-11 pr-10 py-3.5 rounded-xl outline-none focus:ring-2 focus:ring-primary-900 border-none font-semibold transition-all text-sm"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSearchParams({});
              }}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Edit User Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-6">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 border dark:border-slate-800 flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary-900 text-white rounded-xl flex items-center justify-center shadow-lg shadow-primary-900/20">
                  <Pencil className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-widest text-xs">Редактирование</h3>
                  <p className="text-[10px] text-slate-500 font-mono">ID: {editingUser?.customId}</p>
                </div>
              </div>
              <button 
                onClick={() => setShowEditModal(false)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                id="close-edit-modal"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="p-8 space-y-6 overflow-y-auto flex-1">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">ФИО Сотрудника</label>
                <input 
                  type="text"
                  required
                  value={editUserName}
                  onChange={e => setEditUserName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Телефон</label>
                  <input 
                    type="tel"
                    value={editUserPhone}
                    onChange={e => setEditUserPhone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Email</label>
                  <input 
                    type="email"
                    value={editUserPersonalEmail}
                    onChange={e => setEditUserPersonalEmail(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Должность</label>
                <input 
                  type="text"
                  value={editUserPosition}
                  onChange={e => setEditUserPosition(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Роль доступа</label>
                <select 
                  value={editUserRole}
                  onChange={e => setEditUserRole(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-700 dark:text-slate-300 appearance-none shadow-inner"
                >
                  <option value="employee">Сотрудник</option>
                  <option value="admin">Администратор</option>
                </select>
              </div>

              {editUserRole === 'employee' && (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1 block">Доступ к объектам (Scope Binding)</label>
                  <div className="bg-slate-50 dark:bg-slate-950 border-2 border-dashed border-slate-200 dark:border-slate-800/80 rounded-2xl p-4.5 max-h-[160px] overflow-y-auto space-y-2.5 shadow-inner">
                    {projectsList.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Нет созданных объектов</p>
                    ) : (
                      projectsList.map((p) => {
                        const isChecked = editUserAssignedProjects.includes(p.id);
                        return (
                          <label key={p.id} className="flex items-center gap-3 cursor-pointer text-xs font-extrabold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors">
                            <input 
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setEditUserAssignedProjects(prev => [...prev, p.id]);
                                } else {
                                  setEditUserAssignedProjects(prev => prev.filter(id => id !== p.id));
                                }
                              }}
                              className="w-4.5 h-4.5 rounded text-primary-900 border-slate-300 dark:border-slate-700 focus:ring-primary-900 cursor-pointer"
                            />
                            <span>{p.name}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="text-[9px] text-slate-400 dark:text-slate-500 italic px-1">Пользователь сможет создавать и просматривать заявки только по выбранным объектам.</p>
                </div>
              )}

              <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border dark:border-slate-800 transition-colors">
                <input 
                  type="checkbox"
                  id="editIsApprover"
                  checked={editUserIsApprover}
                  onChange={e => setEditUserIsApprover(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 dark:border-slate-700 text-primary-900 focus:ring-primary-900"
                />
                <label htmlFor="editIsApprover" className="text-sm font-black text-slate-700 dark:text-slate-300 cursor-pointer uppercase tracking-tight">
                  Право согласования
                </label>
              </div>

              <div className="flex items-start gap-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border dark:border-slate-800 transition-colors">
                <input 
                  type="checkbox"
                  id="editCanViewBudget"
                  checked={editUserRole === 'admin' || editUserRole === 'super_admin' ? true : editUserCanViewBudget}
                  disabled={editUserRole === 'admin' || editUserRole === 'super_admin'}
                  onChange={e => setEditUserCanViewBudget(e.target.checked)}
                  className="w-5 h-5 mt-0.5 rounded border-slate-300 dark:border-slate-700 text-primary-900 focus:ring-primary-900 disabled:opacity-60 cursor-pointer"
                />
                <label htmlFor="editCanViewBudget" className="flex-1 cursor-pointer">
                  <span className="text-sm font-black text-slate-700 dark:text-slate-300 uppercase tracking-tight block">
                    Видит сметные бюджеты и лимиты
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block mt-0.5 leading-snug">
                    Для бухгалтеров, экономистов, руководства снабжения и директоров. Сотрудники на площадке без этой галочки суммы не видят.
                  </span>
                </label>
              </div>

              <div className="pt-4">
                <button 
                  type="submit"
                  disabled={loading || !editUserName}
                  className="w-full bg-primary-900 text-white font-black py-5 rounded-2xl shadow-xl shadow-primary-900/20 hover:opacity-90 transition-all disabled:opacity-50 uppercase tracking-widest text-xs"
                >
                  {loading ? 'Обновление...' : 'ОБНОВИТЬ ДАННЫЕ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-6">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 border dark:border-slate-800 flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary-900 text-white rounded-xl flex items-center justify-center shadow-lg shadow-primary-900/20">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-widest text-xs">Добавление</h3>
                  <p className="text-[10px] text-slate-500 font-mono">Автогенерация пароля</p>
                </div>
              </div>
              <button 
                onClick={() => setShowAddModal(false)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                id="close-add-modal"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleAddUser} className="p-8 space-y-6 overflow-y-auto flex-1">
              {isSuperAdmin && (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Компания-Привязка</label>
                  <select 
                    value={selectedCompanyId}
                    onChange={(e) => {
                      setSelectedCompanyId(e.target.value);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-700 dark:text-slate-300 appearance-none shadow-inner animate-pulse"
                  >
                    <option value="">-- Выберите компанию --</option>
                    {companies.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">ФИО Сотрудника</label>
                <input 
                  type="text"
                  required
                  placeholder="Иванов Иван Иванович"
                  value={newUserName}
                  onChange={e => setNewUserName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Телефон</label>
                  <input 
                    type="tel"
                    placeholder="+7 (999) 000-00-00"
                    value={newUserPhone}
                    onChange={e => {
                      let val = e.target.value;
                      if (!val.startsWith('+7')) {
                        val = '+7' + val.replace(/^\+?7?/, '');
                      }
                      setNewUserPhone(val);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Email</label>
                  <input 
                    type="email"
                    placeholder="example@mail.ru"
                    value={newUserPersonalEmail}
                    onChange={e => setNewUserPersonalEmail(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Должность</label>
                <input 
                  type="text"
                  placeholder="Например: Главный инженер"
                  value={newUserPosition}
                  onChange={e => setNewUserPosition(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-900 dark:text-white shadow-inner"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">ID (Логин)</label>
                  <div className="bg-slate-100/50 dark:bg-slate-800/50 rounded-2xl px-4 py-4 font-mono font-black text-primary-900 dark:text-primary-400 border-2 border-dashed border-slate-200 dark:border-slate-800 text-center transition-colors shadow-inner">
                    {generatedId || '....'}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Пароль</label>
                  <div className="bg-slate-100/50 dark:bg-slate-800/50 rounded-2xl px-4 py-4 font-mono font-black text-primary-900 dark:text-primary-400 border-2 border-dashed border-slate-200 dark:border-slate-800 text-center flex items-center justify-center gap-2 transition-colors shadow-inner">
                    <Key className="w-3 h-3 opacity-50" />
                    {generatedPassword || '......'}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Роль доступа</label>
                <select 
                  value={newUserRole}
                  onChange={e => setNewUserRole(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-3.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-bold text-slate-700 dark:text-slate-300 appearance-none shadow-inner"
                >
                  <option value="employee">Сотрудник</option>
                  <option value="admin">Администратор</option>
                </select>
              </div>

              {newUserRole === 'employee' && (
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1 block">Доступ к объектам (Scope Binding)</label>
                  <div className="bg-slate-50 dark:bg-slate-950 border-2 border-dashed border-slate-200 dark:border-slate-800/80 rounded-2xl p-4.5 max-h-[160px] overflow-y-auto space-y-2.5 shadow-inner">
                    {projectsList.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Нет созданных объектов</p>
                    ) : (
                      projectsList.map((p) => {
                        const isChecked = newUserAssignedProjects.includes(p.id);
                        return (
                          <label key={p.id} className="flex items-center gap-3 cursor-pointer text-xs font-extrabold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors">
                            <input 
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setNewUserAssignedProjects(prev => [...prev, p.id]);
                                } else {
                                  setNewUserAssignedProjects(prev => prev.filter(id => id !== p.id));
                                }
                              }}
                              className="w-4.5 h-4.5 rounded text-primary-900 border-slate-300 dark:border-slate-700 focus:ring-primary-900 cursor-pointer"
                            />
                            <span>{p.name}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="text-[9px] text-slate-400 dark:text-slate-500 italic px-1">Пользователь сможет создавать и просматривать заявки только по выбранным объектам.</p>
                </div>
              )}

              <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border dark:border-slate-800 transition-colors">
                <input 
                  type="checkbox"
                  id="newIsApprover"
                  checked={newUserIsApprover}
                  onChange={e => setNewUserIsApprover(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 dark:border-slate-700 text-primary-900 focus:ring-primary-900"
                />
                <label htmlFor="newIsApprover" className="text-sm font-black text-slate-700 dark:text-slate-300 cursor-pointer uppercase tracking-tight">
                  Право согласования
                </label>
              </div>

              <div className="flex items-start gap-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border dark:border-slate-800 transition-colors">
                <input 
                  type="checkbox"
                  id="newCanViewBudget"
                  checked={newUserRole === 'admin' ? true : newUserCanViewBudget}
                  disabled={newUserRole === 'admin'}
                  onChange={e => setNewUserCanViewBudget(e.target.checked)}
                  className="w-5 h-5 mt-0.5 rounded border-slate-300 dark:border-slate-700 text-primary-900 focus:ring-primary-900 disabled:opacity-60 cursor-pointer"
                />
                <label htmlFor="newCanViewBudget" className="flex-1 cursor-pointer">
                  <span className="text-sm font-black text-slate-700 dark:text-slate-300 uppercase tracking-tight block">
                    Видит сметные бюджеты и лимиты
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block mt-0.5 leading-snug">
                    Для бухгалтеров, экономистов, руководства снабжения и директоров. Сотрудники на площадке без этой галочки суммы не видят.
                  </span>
                </label>
              </div>

              <div className="pt-4 flex flex-col gap-3 text-center">
                <button 
                  type="submit"
                  disabled={loading || !newUserName}
                  className="w-full bg-primary-900 text-white font-black py-5 rounded-2xl shadow-xl shadow-primary-900/20 hover:opacity-90 transition-all disabled:opacity-50 disabled:shadow-none relative uppercase tracking-widest text-xs"
                >
                  {loading ? 'Создание...' : 'СОЗДАТЬ АККАУНТ'}
                </button>
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                  Сохраните ID и пароль для сотрудника
                </p>
              </div>
            </form>
          </div>
        </div>
      )}

      {filteredUsers.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <p className="text-slate-500 font-bold uppercase tracking-widest text-sm">Сотрудники не найдены</p>
          <p className="text-xs text-slate-400 mt-1">Попробуйте изменить поисковый запрос.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-10">
          {filteredUsers.map(u => {
            const isHighlighted = searchQuery.trim() && (u.fullName || '').toLowerCase().includes(searchQuery.toLowerCase().trim());
            return (
              <div 
                key={u.id} 
                className={cn(
                  "bg-white dark:bg-slate-900 p-4.5 rounded-2xl border shadow-sm hover:shadow-lg dark:hover:shadow-none hover:border-primary-500/30 dark:hover:border-primary-500/30 transition-all relative overflow-hidden group",
                  isHighlighted 
                    ? "ring-4 ring-sky-500/50 border-sky-400 dark:ring-sky-450 dark:border-sky-850 bg-sky-50/10 dark:bg-sky-950/15 shadow-xl shadow-sky-500/20 animate-pulse" 
                    : "border-slate-200 dark:border-slate-800"
                )}
              >
            <div className="flex items-start gap-3 mb-3">
              <div className="w-11 h-11 bg-slate-50 dark:bg-slate-800 rounded-xl flex items-center justify-center border border-slate-100 dark:border-slate-700 group-hover:bg-primary-900 group-hover:text-white transition-all overflow-hidden relative shrink-0">
                <User className="w-5 h-5" />
                {u.customId && (
                  <div className="absolute bottom-0 inset-x-0 bg-primary-900 text-white text-[8px] font-black px-0.5 leading-none py-0.5 text-center uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-all">
                    {u.customId}
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <h3 className="font-extrabold text-[14px] text-slate-900 dark:text-white truncate uppercase tracking-tight leading-snug" title={u.fullName}>
                    {u.fullName}
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(isSuperAdmin || u.role !== 'super_admin') && (
                      <button 
                        onClick={() => startEditing(u)}
                        className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-all"
                        title="Редактировать"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(profile?.role === 'admin' || profile?.role === 'super_admin') &&
                      u.id !== profile?.uid &&
                      (isSuperAdmin || u.role !== 'super_admin') && (
                      <button 
                        onClick={() => {
                          setUserToDelete(u);
                          setDeleteModalOpen(true);
                        }}
                        className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all cursor-pointer"
                        title="Удалить сотрудника"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-0.5 mt-0.5">
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1 font-mono font-bold leading-none">
                    <Building2 className="w-2.5 h-2.5" /> ID: {u.customId || 'External'}
                  </p>
                  {u.position && (
                    <p className="text-[9px] text-primary-600 dark:text-primary-400 font-bold flex items-center gap-1 uppercase tracking-widest mt-0.5" title={u.position}>
                      <Briefcase className="w-2.5 h-2.5" /> {u.position}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-col gap-1 p-2 bg-slate-50/50 dark:bg-slate-800/30 rounded-xl transition-colors text-[10px]">
                {u.phone && (
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-400 font-medium">
                    <Phone className="w-2.5 h-2.5 text-primary-600 opacity-60 shrink-0" /> {u.phone}
                  </div>
                )}
                {u.personalEmail && (
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-400 font-medium truncate" title={u.personalEmail}>
                    <Mail className="w-2.5 h-2.5 text-primary-600 opacity-60 shrink-0" /> {u.personalEmail}
                  </div>
                )}
                {!u.phone && !u.personalEmail && (
                  <div className="text-[9px] text-slate-400 italic">Контакты не указаны</div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-400 dark:text-slate-600 uppercase tracking-widest px-1">
                  <Shield className="w-2.5 h-2.5" /> Уровень доступа
                </div>
                <select 
                  value={u.role} 
                  disabled={!isSuperAdmin && u.role === 'super_admin'}
                  onChange={(e) => handleRoleChange(u, e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-black uppercase text-[9px] tracking-wider text-slate-700 dark:text-slate-300 appearance-none shadow-inner cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <option value="employee">Сотрудник</option>
                  <option value="admin">Администратор</option>
                  {u.role === 'super_admin' && <option value="super_admin">Супер Админ</option>}
                </select>
              </div>

              {u.role === 'employee' ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">
                    🔒 Ограничение доступа (Scope)
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-100 dark:border-slate-850/60 max-h-[100px] overflow-y-auto space-y-1 custom-scrollbar text-[10px] font-bold text-slate-600 dark:text-slate-400">
                    {!u.assignedProjectIds || u.assignedProjectIds.length === 0 ? (
                      <span className="text-red-500 dark:text-red-400 text-[9px] font-black uppercase tracking-wider block">Нет доступа к объектам</span>
                    ) : (
                      u.assignedProjectIds.map((pId: string) => {
                        const proj = projectsList.find(p => p.id === pId);
                        return (
                          <div key={pId} className="flex items-center gap-1.5 truncate text-[10px] leading-snug">
                            <span className="text-xs text-primary-600 dark:text-primary-400">•</span>
                            <span className="truncate uppercase tracking-tight">{proj ? proj.name : 'Неизвестный'}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/60 rounded-xl text-primary-700 dark:text-primary-400 font-extrabold text-[10px] uppercase tracking-wide">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Полный доступ ко всем объектам</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {u.isApprover && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-700 dark:text-emerald-400 rounded-lg border border-emerald-100 dark:border-emerald-900/30">
                    <Shield className="w-3 h-3" />
                    <span className="text-[9px] font-black uppercase tracking-widest leading-none">Согласователь</span>
                  </div>
                )}
                {(u.canViewBudget || u.role === 'admin' || u.role === 'super_admin') && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 rounded-lg border border-amber-200/70 dark:border-amber-800/40">
                    <Coins className="w-3 h-3" />
                    <span className="text-[9px] font-black uppercase tracking-widest leading-none">Смета и бюджеты</span>
                  </div>
                )}
              </div>
            </div>
          </div>
          );
        })}
      </div>
      )}
        </div>
      )}

      {/* One-Time Created User Credentials Modal */}
      {createdCredentials && (
        <div className="fixed inset-0 bg-slate-900/70 dark:bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-6">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-7 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-sm uppercase tracking-wider">Учётные данные сотрудника</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{createdCredentials.fullName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Пароль отображается <strong>только один раз</strong> и не сохраняется в базе данных. Скопируйте его и передайте сотруднику по защищённому каналу.
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">ID для входа</div>
                  <div className="font-mono text-base font-black text-slate-900 dark:text-white">{createdCredentials.id}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCredential(createdCredentials.id, 'id')}
                  className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  title="Копировать ID"
                >
                  {copiedField === 'id' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Одноразовый пароль</div>
                  <div className="font-mono text-base font-black text-slate-900 dark:text-white">{createdCredentials.password}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCredential(createdCredentials.password, 'pass')}
                  className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  title="Копировать пароль"
                >
                  {copiedField === 'pass' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="w-full bg-primary-900 text-white font-black py-3.5 rounded-xl hover:opacity-90 transition-all uppercase tracking-widest text-xs"
            >
              Я сохранил пароль, закрыть
            </button>
          </div>
        </div>
      )}

      <DeleteConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setUserToDelete(null);
        }}
        onConfirm={() => handleDeleteUser(userToDelete)}
        title="Удаление сотрудника"
        entityName={userToDelete?.fullName || ''}
        entityTypeLabel="сотрудника"
      />
    </div>
  );
}
