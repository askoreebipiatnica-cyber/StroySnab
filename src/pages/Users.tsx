import React, { useEffect, useState, useMemo } from 'react';
import { collection, query, where, getDocs, updateDoc, doc, setDoc, orderBy, limit } from 'firebase/firestore';
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { db } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Users as UsersIcon, Shield, User, Mail, Building2, Plus, X, Eye, EyeOff, Key, Phone, Briefcase, Pencil, Search } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { cn } from '../lib/utils';
import firebaseConfig from '../../firebase-applet-config.json';

export default function Users() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserPersonalEmail, setNewUserPersonalEmail] = useState('');
  const [newUserPosition, setNewUserPosition] = useState('');
  const [newUserRole, setNewUserRole] = useState('employee');
  const [newUserIsApprover, setNewUserIsApprover] = useState(false);
  const [newUserAssignedProjects, setNewUserAssignedProjects] = useState<string[]>([]);
  const [generatedId, setGeneratedId] = useState('');
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [loading, setLoading] = useState(false);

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

  const fetchUsers = async () => {
    if (!profile) return;
    const q = query(
      collection(db, 'users'), 
      where('companyId', '==', profile.companyId)
    );
    const snap = await getDocs(q);
    const usersList = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
    // Sort locally by customId if available
    usersList.sort((a, b) => (a.customId || '').localeCompare(b.customId || ''));
    setUsers(usersList);

    // Fetch projects
    const projQ = query(
      collection(db, 'projects'),
      where('companyId', '==', profile.companyId)
    );
    const projSnap = await getDocs(projQ);
    setProjectsList(projSnap.docs.map(d => ({ id: d.id, ...d.data() })));
  };

  useEffect(() => {
    fetchUsers();
  }, [profile]);

  const generateCredentials = async () => {
    if (!profile) return;
    
    // Fetch all users to find max ID without needing complex indices
    const q = query(
      collection(db, 'users'), 
      where('companyId', '==', profile.companyId)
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
    
    // 2. Generate 6-digit Password
    const nextPass = Math.floor(100000 + Math.random() * 900000).toString();
    
    setGeneratedId(nextId);
    setGeneratedPassword(nextPass);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !newUserName || !generatedId || !generatedPassword) return;

    if (newUserPersonalEmail.trim()) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(newUserPersonalEmail.trim())) {
        toast.error('Неверный формат Email в форме добавления. Пример: employee@company.com');
        return;
      }
    }

    setLoading(true);
    try {
      // Use secondary firebase app to create user without signing out admin
      const secondaryApp = getApps().find(a => a.name === 'Secondary') || initializeApp(firebaseConfig, 'Secondary');
      const secondaryAuth = getAuth(secondaryApp);
      
      // Use full companyId to ensure uniqueness across the entire system
      const email = `${generatedId}@${profile.companyId}.local`;
      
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
        companyId: profile.companyId,
        customId: generatedId,
        tempPassword: generatedPassword, // Store temporarily for display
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
      setNewUserPhone('');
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
        // Increment generatedId to help user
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

  const startEditing = (user: any) => {
    setEditingUser(user);
    setEditUserName(user.fullName || '');
    setEditUserPhone(user.phone || '');
    setEditUserPersonalEmail(user.personalEmail || '');
    setEditUserPosition(user.position || '');
    setEditUserRole(user.role || 'employee');
    setEditUserIsApprover(user.isApprover || false);
    setEditUserAssignedProjects(user.assignedProjectIds || []);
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

  return (
    <div className="space-y-8 transition-colors">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Управление сотрудниками</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Настройка ролей и доступов в системе.</p>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={() => {
              setShowAddModal(true);
              generateCredentials();
            }}
            className="flex items-center gap-2 bg-primary-900 text-white px-6 py-3 rounded-2xl font-black uppercase text-xs tracking-widest shadow-lg hover:shadow-primary-900/20 transition-all active:scale-95"
          >
            <Plus className="w-5 h-5" />
            Добавить
          </button>
          <UsersIcon className="w-8 h-8 text-slate-400 dark:text-slate-600" />
        </div>
      </div>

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
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 border dark:border-slate-800">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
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

            <form onSubmit={handleUpdateUser} className="p-8 space-y-6">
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
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 border dark:border-slate-800">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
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

            <form onSubmit={handleAddUser} className="p-8 space-y-6">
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
                    onChange={e => setNewUserPhone(e.target.value)}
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
                  <button 
                    onClick={() => startEditing(u)}
                    className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-all shrink-0"
                    title="Редактировать"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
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
  );
}
