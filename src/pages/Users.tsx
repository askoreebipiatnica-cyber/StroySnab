import React, { useEffect, useState, useMemo } from 'react';
import { collection, query, where, getDocs, updateDoc, doc, setDoc, orderBy, limit, deleteDoc } from 'firebase/firestore';
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { db, auth } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Users as UsersIcon, Shield, User, Mail, Building2, Plus, X, Eye, EyeOff, Key, Phone, Briefcase, Pencil, Search, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { cn } from '../lib/utils';
import firebaseConfig from '../../firebase-applet-config.json';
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
  const [newUserAssignedProjects, setNewUserAssignedProjects] = useState<string[]>([]);
  const [generatedId, setGeneratedId] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState('');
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
        name: newCompanyName.trim(),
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
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'users', user.id));
      if (user.customId) {
        await deleteDoc(doc(db, 'public_id_map', user.customId));
      }
      toast.success(`Сотрудник "${user.fullName}" успешно удален.`);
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
      const nextPass = Math.floor(100000 + Math.random() * 900000).toString();
      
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

    setLoading(true);
    try {
      const secondaryApp = getApps().find(a => a.name === 'Secondary') || initializeApp(firebaseConfig, 'Secondary');
      const secondaryAuth = getAuth(secondaryApp);
      
      const email = `${generatedId}@${targetCompanyId}.local`;
      
      // Create user in Auth
      const userCred = await createUserWithEmailAndPassword(secondaryAuth, email, generatedPassword);
      const uid = userCred.user.uid;

      // Create profile in Firestore
      await setDoc(doc(db, 'users', uid), {
        email,
        fullName: newUserName,
        phone: newUserPhone,
        personalEmail: newUserPersonalEmail,
        position: newUserPosition,
        role: newUserRole,
        isApprover: newUserIsApprover,
        companyId: targetCompanyId,
        customId: generatedId,
        tempPassword: generatedPassword, 
        createdAt: new Date().toISOString(),
        assignedProjectIds: newUserAssignedProjects
      });

      // Create public ID mapping for login resolution
      await setDoc(doc(db, 'public_id_map', generatedId), {
        email: email,
        updatedAt: new Date().toISOString()
      });

      // Sign out of secondary app
      await signOut(secondaryAuth);
      
      toast.success(`Пользователь ${generatedId} создан!`);
      setShowAddModal(false);
      setNewUserName('');
      setNewUserPhone('+7');
      setNewUserPersonalEmail('');
      setNewUserPosition('');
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

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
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

      {/* Tabs navigation for Super Admin */}
      {isSuperAdmin && (
        <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
          <button
            onClick={() => setActiveTab('users')}
            className={cn(
              "pb-4 font-black uppercase text-xs tracking-widest border-b-2 transition-all relative cursor-pointer",
              activeTab === 'users' ? "border-primary-900 text-slate-900 dark:text-white" : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            )}
          >
            📇 Список сотрудников
          </button>
          <button
            onClick={() => setActiveTab('companies')}
            className={cn(
              "pb-4 font-black uppercase text-xs tracking-widest border-b-2 transition-all relative cursor-pointer",
              activeTab === 'companies' ? "border-primary-900 text-slate-900 dark:text-white" : "border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            )}
          >
            🏢 Компании и ссылки входа
          </button>
        </div>
      )}

      {activeTab === 'companies' && isSuperAdmin && (
        <div className="space-y-6">
          {/* Create Company card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm animate-in fade-in duration-200">
            <h3 className="font-extrabold text-lg text-slate-900 dark:text-white mb-2 uppercase tracking-tight flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary-900" />
              Создание новой компании
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 font-medium">Каждая созданная вами компания получит изолированную среду и уникальную защищенную ссылку для входа сотрудников.</p>

            <form onSubmit={handleCreateCompany} className="flex flex-col sm:flex-row gap-4">
              <input 
                type="text"
                required
                placeholder="Введите название компании (например, ООО СтройРесурс)"
                value={newCompanyName}
                onChange={e => setNewCompanyName(e.target.value)}
                className="flex-1 bg-slate-50 dark:bg-slate-950 border-none rounded-2xl px-5 py-4 outline-none focus:ring-2 focus:ring-primary-900 font-bold text-slate-900 dark:text-white shadow-inner text-sm"
              />
              <button
                type="submit"
                disabled={loading || !newCompanyName.trim()}
                className="bg-primary-900 hover:opacity-90 disabled:opacity-50 text-white font-black px-8 py-4 rounded-2xl uppercase tracking-widest text-xs transition-all cursor-pointer active:scale-95"
              >
                {loading ? 'Создание...' : 'СОЗДАТЬ КОМПАНИЮ'}
              </button>
            </form>
          </div>

          {/* Companies List and links generator table */}
          {companies.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500 font-bold uppercase tracking-widest text-sm">Компаний пока нет</p>
              <p className="text-xs text-slate-400 mt-1">Добавьте первую компанию, используя форму выше.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in duration-300">
              {companies.map((company) => {
                const inviteUrl = `${window.location.origin}/login?company=${company.id}`;
                return (
                  <div key={company.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between group">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-primary-900/10 dark:bg-primary-900/20 text-primary-900 dark:text-primary-400 rounded-2xl flex items-center justify-center">
                            <Building2 className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="font-extrabold text-slate-900 dark:text-white uppercase tracking-tight leading-snug">{company.name}</h4>
                            <p className="text-[10px] text-slate-400 font-mono">ID: {company.id}</p>
                          </div>
                        </div>
                        
                        <button
                          onClick={() => handleDeleteCompany(company.id, company.name)}
                          className="text-red-500 hover:text-red-750 dark:text-red-400 dark:hover:text-red-300 p-2 rounded-xl hover:bg-red-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
                          title="Удалить компанию"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      </div>

                      <div className="space-y-1.5 p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border dark:border-slate-850">
                        <div className="flex items-center justify-between text-[9px] font-black text-slate-400 uppercase tracking-widest">
                          <span>Ссылка для быстрого входа сотрудников:</span>
                        </div>
                        <input 
                          type="text" 
                          readOnly 
                          value={inviteUrl}
                          className="w-full bg-transparent text-xs font-mono text-primary-900 dark:text-primary-450 border-none outline-none select-all font-bold"
                        />
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">
                        Создана: {company.createdAt ? new Date(company.createdAt).toLocaleDateString() : '—'}
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(inviteUrl);
                          toast.success(`Ссылка для входа в "${company.name}" скопирована!`);
                        }}
                        className="bg-primary-900 hover:bg-primary-950 text-white font-black text-[10px] uppercase tracking-widest px-4 py-2.5 rounded-xl transition-all cursor-pointer active:scale-95"
                      >
                        📋 СКОПИРОВАТЬ ССЫЛКУ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Company filter dropdown for Super Admin */}
          {isSuperAdmin && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in duration-200">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">Показать сотрудников компании:</label>
                <select
                  value={selectedCompanyId}
                  onChange={(e) => setSelectedCompanyId(e.target.value)}
                  className="w-full sm:w-80 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-primary-900 font-black text-slate-700 dark:text-slate-300 appearance-none shadow-inner cursor-pointer font-bold animate-pulse"
                >
                  <option value="">-- Все компании --</option>
                  {companies.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              {selectedCompanyId && (
                <div className="p-4 bg-sky-500/10 rounded-2xl border border-sky-500/20 text-xs text-sky-600 dark:text-sky-400 font-extrabold max-w-sm">
                  📢 Ссылка входа для этой компании:
                  <div className="font-mono mt-1 select-all break-all text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {`${window.location.origin}/login?company=${selectedCompanyId}`}
                  </div>
                </div>
              )}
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
                    <button 
                      onClick={() => startEditing(u)}
                      className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-all"
                      title="Редактировать"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
                      <button 
                        onClick={() => handleDeleteUser(u)}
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
                  onChange={(e) => handleRoleChange(u.id, e.target.value)}
                  className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all font-black uppercase text-[9px] tracking-wider text-slate-700 dark:text-slate-300 appearance-none shadow-inner cursor-pointer"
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

              {u.isApprover && (
                <div className="flex items-center gap-1.5 mt-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-600 dark:text-emerald-400 rounded-lg border border-emerald-100/50 dark:border-emerald-900/20 shadow-xs transition-colors">
                  <Shield className="w-3 h-3" />
                  <span className="text-[9px] font-black uppercase tracking-widest leading-none">Согласователь</span>
                </div>
              )}
            </div>

            {u.tempPassword && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                 <span className="text-[8px] font-black text-slate-300 dark:text-slate-600 uppercase tracking-widest shrink-0">Пароль</span>
                <div className="flex items-center gap-1.5 bg-primary-50 dark:bg-primary-900/10 px-2 py-1 rounded-md border border-primary-100 dark:border-primary-900/20 shadow-inner">
                  <Key className="w-2.5 h-2.5 text-primary-600 dark:text-primary-400 opacity-60" />
                  <span className="text-[10px] font-mono font-black text-primary-900 dark:text-primary-400">{u.tempPassword}</span>
                </div>
              </div>
            )}
          </div>
          );
        })}
      </div>
      )}
        </div>
      )}


    </div>
  );
}
