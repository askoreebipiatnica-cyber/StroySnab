import React, { useEffect, useState } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Plus, Trash2, Truck, Phone, Hash, User } from 'lucide-react';
import { toast } from 'react-hot-toast';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';

export default function Suppliers() {
  const { profile, selectedCompanyId } = useAuth();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [newName, setNewName] = useState('');
  const [newContacts, setNewContacts] = useState('');
  const [newInn, setNewInn] = useState('');
  const [newManagerName, setNewManagerName] = useState('');
  const [newManagerPhone, setNewManagerPhone] = useState('+7');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [supplierToDelete, setSupplierToDelete] = useState<any>(null);

  const fetchSuppliers = async () => {
    if (!profile) return;
    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
    const q = isSuperWithAll
      ? query(collection(db, 'suppliers'))
      : query(collection(db, 'suppliers'), where('companyId', '==', targetCompId));
    const snap = await getDocs(q);
    setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  };

  useEffect(() => {
    fetchSuppliers();
  }, [profile, selectedCompanyId]);

  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteSupplier = async (supplier: any) => {
    if (!supplier) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, 'suppliers', supplier.id));
      toast.success(`Поставщик "${supplier.name}" успешно удален.`);
      setDeleteModalOpen(false);
      setSupplierToDelete(null);
      fetchSuppliers();
    } catch (err: any) {
      toast.error('Ошибка удаления поставщика: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (profile.role === 'super_admin' && !selectedCompanyId) {
      toast.error('Пожалуйста, выберите конкретную компанию в верхнем меню перед созданием поставщика.');
      return;
    }
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
    try {
      await addDoc(collection(db, 'suppliers'), {
        name: newName,
        contacts: newContacts,
        inn: newInn,
        managerName: newManagerName,
        managerPhone: newManagerPhone,
        companyId: targetCompId,
        createdAt: new Date().toISOString()
      });
      setNewName('');
      setNewContacts('');
      setNewInn('');
      setNewManagerName('');
      setNewManagerPhone('+7');
      fetchSuppliers();
      toast.success('Поставщик добавлен');
    } catch (error: any) { 
      console.error(error);
      toast.error('Ошибка: ' + error.message); 
    }
  };

  return (
    <div className="space-y-8 transition-colors">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Поставщики</h2>
        <Truck className="w-6 h-6 text-slate-400 dark:text-slate-600" />
      </div>

      {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
        <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Название *</label>
            <input 
              placeholder="ООО МеталлПрофиль" 
              value={newName} 
              onChange={e => setNewName(e.target.value)} 
              className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-none rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all shadow-inner"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">ФИО менеджера</label>
            <input 
              placeholder="Иванов Иван Иванович" 
              value={newManagerName} 
              onChange={e => setNewManagerName(e.target.value)} 
              className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-none rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all shadow-inner"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Телефон менеджера</label>
            <input 
              placeholder="+7 (900) 123-45-67" 
              value={newManagerPhone} 
              onChange={e => {
                let val = e.target.value;
                if (!val.startsWith('+7')) {
                  val = '+7' + val.replace(/^\+?7?/, '');
                }
                setNewManagerPhone(val);
              }} 
              className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-none rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all shadow-inner"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Контакты офиса</label>
            <input 
              placeholder="+7 (812) 000-00-00" 
              value={newContacts} 
              onChange={e => setNewContacts(e.target.value)} 
              className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-none rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all shadow-inner"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">ИНН</label>
            <input 
              placeholder="7700000000" 
              value={newInn} 
              onChange={e => setNewInn(e.target.value)} 
              className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-none rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all shadow-inner"
            />
          </div>
          <button type="submit" className="bg-primary-900 text-white font-bold py-3 rounded-xl hover:opacity-90 transition-all shadow-lg shadow-primary-900/10 active:scale-95 cursor-pointer">
            Добавить
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {suppliers.map(s => (
          <div key={s.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all relative group flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center">
                  <Truck className="w-6 h-6 text-slate-400 dark:text-slate-600" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white leading-tight">{s.name}</h3>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1 mt-1 font-black uppercase tracking-widest">
                    <Hash className="w-3 h-3" /> ИНН: {s.inn || '—'}
                  </p>
                </div>
              </div>

              {s.contacts && (
                <div className="flex items-center gap-2 text-xs text-slate-605 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/20 px-3 py-2 rounded-xl transition-colors mb-3">
                  <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                  <span>Офис: {s.contacts}</span>
                </div>
              )}

              {/* Assigned Manager details if available */}
              {(s.managerName || s.managerPhone) && (
                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="text-[10px] font-black text-slate-405 dark:text-slate-500 uppercase tracking-widest">Закрепленный менеджер:</div>
                  {s.managerName && (
                    <div className="flex items-center gap-2 font-semibold">
                      <User className="w-4 h-4 text-primary-900 dark:text-primary-400 shrink-0" />
                      <span>{s.managerName}</span>
                    </div>
                  )}
                  {s.managerPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-primary-400 dark:text-primary-50 shrink-0" />
                      <span className="font-medium">{s.managerPhone}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  setSupplierToDelete(s);
                  setDeleteModalOpen(true);
                }} 
                className="absolute top-3 right-3 p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 bg-slate-50 hover:bg-red-50 dark:bg-slate-850 dark:hover:bg-red-950/25 border border-slate-100 dark:border-slate-755 rounded-lg transition-all cursor-pointer shadow-sm"
                title="Удалить поставщика"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      <DeleteConfirmationModal
        isOpen={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setSupplierToDelete(null);
        }}
        onConfirm={() => handleDeleteSupplier(supplierToDelete)}
        title="Удаление поставщика"
        entityName={supplierToDelete?.name || ''}
        entityTypeLabel="поставщика"
      />
    </div>
  );
}
