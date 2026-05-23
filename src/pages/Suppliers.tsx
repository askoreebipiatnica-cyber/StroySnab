import React, { useEffect, useState } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Plus, Trash2, Truck, Phone, Hash } from 'lucide-react';
import { toast } from 'react-hot-toast';

export default function Suppliers() {
  const { profile } = useAuth();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [newName, setNewName] = useState('');
  const [newContacts, setNewContacts] = useState('');
  const [newInn, setNewInn] = useState('');

  const fetchSuppliers = async () => {
    if (!profile) return;
    const q = query(collection(db, 'suppliers'), where('companyId', '==', profile.companyId));
    const snap = await getDocs(q);
    setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  };

  useEffect(() => {
    fetchSuppliers();
  }, [profile]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    try {
      await addDoc(collection(db, 'suppliers'), {
        name: newName,
        contacts: newContacts,
        inn: newInn,
        companyId: profile.companyId,
        createdAt: new Date().toISOString()
      });
      setNewName('');
      setNewContacts('');
      setNewInn('');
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
        <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Название</label>
            <input 
              placeholder="ООО МеталлПрофиль" 
              value={newName} 
              onChange={e => setNewName(e.target.value)} 
              className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-none rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-primary-900 dark:focus:ring-primary-600 transition-all shadow-inner"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">Контакты</label>
            <input 
              placeholder="+7 (999) 000-00-00" 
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
          <button type="submit" className="bg-primary-900 text-white font-bold py-3 rounded-xl hover:opacity-90 transition-all shadow-lg shadow-primary-900/10 active:scale-95">
            Добавить поставщика
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {suppliers.map(s => (
          <div key={s.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all relative group">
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
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl transition-colors">
                <Phone className="w-4 h-4 text-slate-400 dark:text-slate-600" />
                {s.contacts}
              </div>
            )}
            {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
              <button 
                onClick={async () => {
                  if (window.confirm('Удалить поставщика?')) {
                    await deleteDoc(doc(db, 'suppliers', s.id));
                    fetchSuppliers();
                  }
                }} 
                className="absolute top-4 right-4 p-2 text-slate-200 hover:text-red-500 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
