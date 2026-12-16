import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, UserCog, Search, Check, RotateCcw, User } from 'lucide-react';
import {
  db,
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  addDoc,
} from '../lib/localClient';
import { createNotification } from '../lib/notifications';
import { toast } from 'react-hot-toast';
import { cn } from '../lib/utils';

interface CompanyEmployee {
  id: string;
  fullName: string;
  email?: string;
  position?: string;
  role?: string;
}

interface ReassignProcurementModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: {
    id: string;
    number?: string;
    title?: string;
    status: string;
    companyId?: string;
    authorId?: string;
    workingById?: string;
    workingByName?: string;
    procurementUserId?: string;
    procurementUserName?: string;
  };
  profile: any;
  onSuccess?: () => void;
}

export default function ReassignProcurementModal({
  isOpen,
  onClose,
  request,
  profile,
  onSuccess,
}: ReassignProcurementModalProps) {
  const [employees, setEmployees] = useState<CompanyEmployee[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>('');

  const currentAssigneeId = request.workingById || request.procurementUserId || '';
  const currentAssigneeName = request.workingByName || request.procurementUserName || '';

  useEffect(() => {
    if (!isOpen) return;
    setSelectedUserId(currentAssigneeId);
    setSearch('');

    const loadEmployees = async () => {
      setLoadingList(true);
      try {
        const companyId = request.companyId || profile?.companyId;
        const usersQuery = companyId
          ? query(collection(db, 'users'), where('companyId', '==', companyId))
          : collection(db, 'users');
        const snap = await getDocs(usersQuery);
        const list: CompanyEmployee[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              fullName: data.fullName || data.email || 'Сотрудник',
              email: data.email || '',
              position: data.position || '',
              role: data.role || 'employee',
            };
          })
          .sort((a, b) => a.fullName.localeCompare(b.fullName, 'ru'));
        setEmployees(list);
      } catch (err) {
        console.error('Failed to load employees for reassignment:', err);
        toast.error('Не удалось загрузить список сотрудников');
      } finally {
        setLoadingList(false);
      }
    };

    loadEmployees();
  }, [isOpen, request.companyId, profile?.companyId, currentAssigneeId]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        (e.position || '').toLowerCase().includes(q) ||
        (e.email || '').toLowerCase().includes(q)
    );
  }, [employees, search]);

  const handleReassign = async () => {
    const target = employees.find((e) => e.id === selectedUserId);
    if (!target) {
      toast.error('Выберите нового ответственного сотрудника');
      return;
    }
    if (target.id === currentAssigneeId) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'requests', request.id), {
        updatedAt: nowIso,
        workingById: target.id,
        workingByName: target.fullName,
        procurementUserId: target.id,
        procurementUserName: target.fullName,
        procurementUserEmail: target.email || '',
      });

      await addDoc(collection(db, `requests/${request.id}/logs`), {
        userId: profile?.uid || 'unknown',
        userName: profile?.fullName || 'Сотрудник',
        action: 'переназначение',
        details: `Ответственный снабженец изменён: ${currentAssigneeName || 'не назначен'} → ${target.fullName}`,
        createdAt: nowIso,
      });

      const companyId = request.companyId || profile?.companyId || '';
      if (companyId) {
        if (target.id !== profile?.uid) {
          await createNotification({
            userId: target.id,
            companyId,
            type: 'status_change',
            title: `Вам передана заявка №${request.number || ''}`,
            message: `${profile?.fullName || 'Коллега'} назначил(а) вас ответственным по заявке «${request.title || 'Без названия'}»`,
            link: `/requests/${request.id}`,
          });
        }
        if (request.authorId && request.authorId !== profile?.uid && request.authorId !== target.id) {
          await createNotification({
            userId: request.authorId,
            companyId,
            type: 'info',
            title: `Сменён ответственный по заявке №${request.number || ''}`,
            message: `Заявкой теперь занимается: ${target.fullName}`,
            link: `/requests/${request.id}`,
          });
        }
      }

      toast.success(`Ответственный изменён на: ${target.fullName}`);
      if (onSuccess) onSuccess();
      onClose();
    } catch (error: any) {
      console.error(error);
      toast.error('Не удалось переназначить заявку: ' + (error?.message || 'Ошибка'));
    } finally {
      setSaving(false);
    }
  };

  const handleRelease = async () => {
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'requests', request.id), {
        status: 'approved',
        updatedAt: nowIso,
        workingAt: '',
        workingById: '',
        workingByName: '',
        procurementUserId: '',
        procurementUserName: '',
        procurementUserEmail: '',
      });

      await addDoc(collection(db, `requests/${request.id}/logs`), {
        userId: profile?.uid || 'unknown',
        userName: profile?.fullName || 'Сотрудник',
        action: 'возврат в очередь',
        details: `Заявка снята с ответственного (${currentAssigneeName || '—'}) и возвращена в статус «Согласовано»`,
        createdAt: nowIso,
      });

      toast.success('Заявка возвращена в общую очередь («Согласовано»)');
      if (onSuccess) onSuccess();
      onClose();
    } catch (error: any) {
      console.error(error);
      toast.error('Ошибка при возврате заявки: ' + (error?.message || 'Ошибка'));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-900/45 backdrop-blur-sm dark:bg-slate-950/65"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          className="relative bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        >
          {/* Header */}
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center shrink-0">
                <UserCog className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-black text-slate-900 dark:text-white leading-tight truncate">
                  Переназначить ответственного
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 truncate">
                  Заявка {request.number ? `№ ${request.number}` : ''} • Текущий: {currentAssigneeName || 'не назначен'}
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

          {/* Search & List */}
          <div className="p-5 space-y-3 flex-1 overflow-hidden flex flex-col">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск сотрудника по имени или должности..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-indigo-500 transition-colors"
              />
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1.5 max-h-64 pr-1">
              {loadingList ? (
                <div className="py-8 text-center text-xs font-bold text-slate-400">
                  Загрузка сотрудников...
                </div>
              ) : filteredEmployees.length === 0 ? (
                <div className="py-8 text-center text-xs font-bold text-slate-400">
                  Сотрудники не найдены
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = emp.id === selectedUserId;
                  const isCurrent = emp.id === currentAssigneeId;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => setSelectedUserId(emp.id)}
                      className={cn(
                        'w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer',
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400 dark:border-indigo-600'
                          : 'bg-slate-50/50 dark:bg-slate-800/30 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={cn(
                          'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                        )}>
                          <User className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {emp.fullName}
                            </span>
                            {isCurrent && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 shrink-0">
                                Текущий
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                            {emp.position || (emp.role === 'admin' || emp.role === 'super_admin' ? 'Администратор' : 'Сотрудник')}
                          </span>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/30">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="flex-1 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs uppercase tracking-wider rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleReassign}
                disabled={saving || !selectedUserId || selectedUserId === currentAssigneeId}
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-md shadow-indigo-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Назначить</span>
              </button>
            </div>

            {request.status === 'working' && (
              <button
                type="button"
                onClick={handleRelease}
                disabled={saving}
                className="w-full py-2 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Снять ответственного и вернуть в «Согласовано»</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
