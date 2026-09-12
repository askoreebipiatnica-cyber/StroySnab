import React, { useEffect, useState } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { Plus, Trash2, MapPin, Hash, Briefcase, Package, Check, X, Pencil } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const PREDEFINED_CODES = [
  { code: 'СРД', name: 'Ведомость основных комплектов' },
  { code: 'ГП', name: 'Генеральный план' },
  { code: 'АР', name: 'Архитектурные решения' },
  { code: 'КЖ', name: 'Конструкции железобетонные' },
  { code: 'КМ', name: 'Конструкции металлические' },
  { code: 'ЭС', name: 'Электроснабжение' },
  { code: 'ЭН', name: 'Наружное электроосвещение' },
  { code: 'НВК', name: 'Наружные сети водоснабжения и канализации' },
  { code: 'ВК', name: 'Внутренние системы водоснабжения и канализации' },
  { code: 'ОВ', name: 'Отопление и вентиляция' },
  { code: 'ИТП', name: 'Индивидуальный тепловой пункт' },
  { code: 'УУ', name: 'Узел учета тепловой энергии' },
  { code: 'ТС', name: 'Тепломеханические решения' },
  { code: 'ГСН', name: 'Наружные газопроводы' },
  { code: 'АВК', name: 'Автоматизация систем водоснабжения' },
  { code: 'АОВ', name: 'Автоматизация систем отопления' },
  { code: 'АТМ', name: 'Автоматизация ИТП' },
  { code: 'АПТ', name: 'Автоматизация систем дымоудаления' },
  { code: 'ПС', name: 'Пожарная сигнализация' },
  { code: 'ОС', name: 'Охранная сигнализация' },
  { code: 'РТ', name: 'Система оповещения' },
  { code: 'СКУД', name: 'Система контроля доступа' },
  { code: 'СОУЭ', name: 'Система управления эвакуацией' },
  { code: 'АСУД', name: 'Система автоматизации и диспетчеризации' },
  { code: 'СОТ', name: 'Телевизионные системы' },
  { code: 'ЭЧ', name: 'Электрочасофикация' },
  { code: 'НСС', name: 'Наружные сети связи' },
  { code: 'ТХ', name: 'Технологические решения' },
  { code: 'СМ', name: 'Сметная документация' },
];

const parseCoords = (input: string) => {
  if (!input) return { lat: null, lng: null };
  const str = input.trim();
  
  // Semicolon separator, e.g. "59,971272; 31,064092"
  if (str.includes(';')) {
    const parts = str.split(';').map(p => p.trim().replace(',', '.'));
    if (parts.length >= 2) {
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      return { 
        lat: isNaN(lat) ? null : lat, 
        lng: isNaN(lng) ? null : lng 
      };
    }
  }

  // Extract floating point numbers (supports comma or dot as decimal separator)
  const matches = str.match(/[-+]?[0-9]+(?:[.,][0-9]+)?/g);
  if (matches && matches.length >= 2) {
    const lat = parseFloat(matches[0].replace(',', '.'));
    const lng = parseFloat(matches[1].replace(',', '.'));
    return { 
      lat: isNaN(lat) ? null : lat, 
      lng: isNaN(lng) ? null : lng 
    };
  }

  return { lat: null, lng: null };
};

export default function Projects() {
  const { profile, selectedCompanyId } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  
  const [projectName, setProjectName] = useState('');
  const [projectAddress, setProjectAddress] = useState('');
  const [projectCoords, setProjectCoords] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [baseCode, setBaseCode] = useState('');
  const [projectManagerId, setProjectManagerId] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [selectedPredefinedCodes, setSelectedPredefinedCodes] = useState<any[]>([]);
  
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customCode, setCustomCode] = useState('');
  const [customName, setCustomName] = useState('');

  // Deletion Modal State
  const [deleteConfOpen, setDeleteConfOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<any>(null);
  const [deletingProjectCodes, setDeletingProjectCodes] = useState<any[]>([]);
  const [isDeletingProject, setIsDeletingProject] = useState(false);

  const handleOpenDelete = async (project: any) => {
    setProjectToDelete(project);
    setDeleteConfOpen(true);
    setDeletingProjectCodes([]);
    
    // Fetch budget codes for this project
    try {
      if (!profile) return;
      const q = query(
        collection(db, 'budget_codes'), 
        where('companyId', '==', project.companyId),
        where('projectId', '==', project.id)
      );
      const snap = await getDocs(q);
      const codes = snap.docs.map(d => ({ code: d.get('code'), name: d.get('name') }));
      setDeletingProjectCodes(codes);
    } catch (e) {
      console.error("Error fetching project codes for info:", e);
    }
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setIsDeletingProject(true);
    const loadingToast = toast.loading('Удаление объекта и его разделов...');
    
    try {
      // 1. Delete all budget codes of this project
      if (!profile) return;
      const q = query(
        collection(db, 'budget_codes'), 
        where('companyId', '==', projectToDelete.companyId),
        where('projectId', '==', projectToDelete.id)
      );
      const snap = await getDocs(q);
      const batch = writeBatch(db);
      snap.docs.forEach(d => {
        batch.delete(d.ref);
      });
      await batch.commit();

      // 2. Delete the project document
      await deleteDoc(doc(db, 'projects', projectToDelete.id));
      
      toast.dismiss(loadingToast);
      toast.success(`Объект "${projectToDelete.name}" успешно удален со всеми его шифрами!`);
      
      setDeleteConfOpen(false);
      setProjectToDelete(null);
      fetchProjects();
    } catch (error: any) {
      toast.dismiss(loadingToast);
      toast.error('Ошибка удаления: ' + error.message);
    } finally {
      setIsDeletingProject(false);
    }
  };

  const fetchProjects = async () => {
    if (!profile) return;

    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
    const projectCacheKey = `projects_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}`;
    const usersCacheKey = `users_${isSuperWithAll ? 'all' : targetCompId}`;

    // Load from cache first
    const cachedProjects = localStorage.getItem(projectCacheKey);
    if (cachedProjects) {
      try {
        setProjects(JSON.parse(cachedProjects));
      } catch (e) {
        console.warn("Error parsing cached projects:", e);
      }
    }

    const cachedUsers = localStorage.getItem(usersCacheKey);
    if (cachedUsers) {
      try {
        setUsers(JSON.parse(cachedUsers));
      } catch (e) {
        console.warn("Error parsing cached users:", e);
      }
    }

    try {
      const q = isSuperWithAll
        ? query(collection(db, 'projects'))
        : query(collection(db, 'projects'), where('companyId', '==', targetCompId));
      const snap = await getDocs(q);
      let allProjects = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (profile.role === 'employee') {
        const allowedIds = profile.assignedProjectIds || [];
        allProjects = allProjects.filter(p => allowedIds.includes(p.id));
      }
      setProjects(allProjects);
      localStorage.setItem(projectCacheKey, JSON.stringify(allProjects));

      // Fetch users for PM selection
      const usersQ = isSuperWithAll
        ? query(collection(db, 'users'))
        : query(collection(db, 'users'), where('companyId', '==', targetCompId));
      const usersSnap = await getDocs(usersQ);
      const allUsers = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setUsers(allUsers);
      localStorage.setItem(usersCacheKey, JSON.stringify(allUsers));
    } catch (err) {
      console.error("Error fetching projects or users:", err);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [profile, selectedCompanyId]);

  const startCreating = () => {
    if (profile.role === 'super_admin' && !selectedCompanyId) {
      toast.error('Пожалуйста, выберите конкретную компанию в верхнем меню перед созданием объекта.');
      return;
    }
    setSelectedProject(null);
    setProjectName('');
    setProjectAddress('');
    setProjectCoords('');
    setBaseCode('');
    setProjectManagerId('');
    setSelectedPredefinedCodes([]);
    setIsEditing(true);
  };

  const startEditing = async (project: any) => {
    setSelectedProject(project);
    setProjectName(project.name);
    setProjectAddress(project.address || '');
    const lat = project.latitude !== undefined && project.latitude !== null ? Number(project.latitude) : null;
    const lng = project.longitude !== undefined && project.longitude !== null ? Number(project.longitude) : null;
    setProjectCoords(lat !== null && lng !== null ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : '');
    setBaseCode(project.baseCode || '');
    setProjectManagerId(project.projectManagerId || '');
    setIsEditing(true);
    
    // Fetch current codes for this project
    if (!profile) return;
    const q = query(
      collection(db, 'budget_codes'), 
      where('companyId', '==', project.companyId),
      where('projectId', '==', project.id)
    );
    const snap = await getDocs(q);
    setSelectedPredefinedCodes(snap.docs.map(d => ({ code: d.get('code'), name: d.get('name') })));
  };

  const handleGeocode = async () => {
    if (!projectAddress.trim()) {
      toast.error('Введите адрес для автоматического определения координат');
      return;
    }
    setIsGeocoding(true);
    try {
      const ymaps = (window as any).ymaps;
      if (ymaps && ymaps.geocode) {
        const res = await ymaps.geocode(projectAddress);
        const firstGeoObject = res.geoObjects.get(0);
        if (firstGeoObject) {
          const coords = firstGeoObject.geometry.getCoordinates();
          if (coords && coords.length === 2) {
            const lat = parseFloat(coords[0]);
            const lng = parseFloat(coords[1]);
            setProjectCoords(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
            toast.success(`Координаты определены через Яндекс: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
            setIsGeocoding(false);
            return;
          }
        }
      }

      // Fallback to OSM Nominatim
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(projectAddress)}&limit=1`, {
        headers: {
          'Accept-Language': 'ru'
        }
      });
      const data = await res.json();
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        setProjectCoords(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
        toast.success(`Координаты определены: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      } else {
        toast.error('Адрес не найден. Введите координаты вручную.');
      }
    } catch (err: any) {
      console.error("Yandex geocoding failed, trying OSM Nominatim fallback:", err);
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(projectAddress)}&limit=1`, {
          headers: {
            'Accept-Language': 'ru'
          }
        });
        const data = await res.json();
        if (data && data.length > 0) {
          const lat = parseFloat(data[0].lat);
          const lng = parseFloat(data[0].lon);
          setProjectCoords(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
          toast.success(`Координаты определены: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
        } else {
          toast.error('Адрес не найден. Введите координаты вручную.');
        }
      } catch (err2) {
        toast.error('Ошибка геокодирования. Введите координаты вручную.');
      }
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleSave = async () => {
    if (!profile) return;
    if (selectedPredefinedCodes.length === 0) {
      toast.error('Выберите хотя бы один шифр');
      return;
    }

    const { lat, lng } = parseCoords(projectCoords);
    if (projectCoords.trim() && (lat === null || lng === null)) {
      toast.error('Неверный формат координат. Используйте формат: Широта, Долгота (например: 59.971272, 31.064092)');
      return;
    }

    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;

    try {
      if (selectedProject) {
        // Update existing
        await updateDoc(doc(db, 'projects', selectedProject.id), {
          name: projectName,
          address: projectAddress,
          latitude: lat,
          longitude: lng,
          baseCode: baseCode,
          projectManagerId: projectManagerId
        });

        // Sync codes
        const q = query(
          collection(db, 'budget_codes'), 
          where('companyId', '==', targetCompId),
          where('projectId', '==', selectedProject.id)
        );
        const snap = await getDocs(q);
        const batch = writeBatch(db);
        snap.docs.forEach(d => batch.delete(d.ref));
        
        selectedPredefinedCodes.forEach(c => {
          const newCodeRef = doc(collection(db, 'budget_codes'));
          batch.set(newCodeRef, {
            ...c,
            projectId: selectedProject.id,
            companyId: targetCompId
          });
        });
        await batch.commit();
        toast.success('Объект обновлен');
      } else {
        // Create new
        const projectRef = await addDoc(collection(db, 'projects'), {
          name: projectName,
          address: projectAddress,
          latitude: lat,
          longitude: lng,
          baseCode: baseCode,
          projectManagerId: projectManagerId,
          companyId: targetCompId,
          createdAt: new Date().toISOString()
        });

        const batch = writeBatch(db);
        selectedPredefinedCodes.forEach(c => {
          const newCodeRef = doc(collection(db, 'budget_codes'));
          batch.set(newCodeRef, {
            ...c,
            projectId: projectRef.id,
            companyId: targetCompId
          });
        });
        await batch.commit();
        toast.success('Объект создан');
      }

      setIsEditing(false);
      fetchProjects();
    } catch (error: any) {
      console.error(error);
      toast.error('Ошибка: ' + error.message);
    }
  };

  const togglePredefinedCode = (item: any) => {
    setSelectedPredefinedCodes(prev => 
      prev.some(c => c.code === item.code) 
        ? prev.filter(c => c.code !== item.code) 
        : [...prev, item]
    );
  };

  const addCustomCode = () => {
    if (!customCode) return;
    const newItem = { code: customCode.toUpperCase(), name: customName || 'Прочее' };
    setSelectedPredefinedCodes(prev => [...prev, newItem]);
    setCustomCode('');
    setCustomName('');
    setShowAddCustom(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 transition-colors">
      {/* Left Column: Objects */}
      <div className="lg:col-span-5 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Объекты</h2>
          {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
            <button 
              onClick={startCreating}
              className="flex items-center gap-2 bg-primary-900 text-white px-4 py-2 rounded-xl font-bold hover:opacity-90 transition-all text-sm shadow-lg shadow-primary-900/20"
            >
              <Plus className="w-4 h-4" /> Новый объект
            </button>
          )}
        </div>

        {isEditing && (
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border-2 border-slate-900 dark:border-primary-600 shadow-xl space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">
                {selectedProject ? 'Редактирование' : 'Новый объект'}
              </span>
              <button onClick={() => setIsEditing(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input 
                placeholder="Название объекта" 
                value={projectName} 
                onChange={e => setProjectName(e.target.value)} 
                className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 outline-none transition-all font-bold shadow-inner"
              />
              <div className="relative flex items-center">
                <input 
                  placeholder="Адрес" 
                  value={projectAddress} 
                  onChange={e => setProjectAddress(e.target.value)} 
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 pr-36 outline-none transition-all text-sm shadow-inner"
                />
                <button
                  type="button"
                  onClick={handleGeocode}
                  disabled={isGeocoding}
                  className="absolute right-2 top-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs px-2.5 py-1.5 rounded-lg transition-all"
                >
                  {isGeocoding ? 'Поиск...' : 'Определить'}
                </button>
              </div>
              <input 
                placeholder="Координаты (широта, долгота: 59.971272, 31.064092)" 
                value={projectCoords} 
                onChange={e => setProjectCoords(e.target.value)} 
                className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 outline-none transition-all text-sm shadow-inner font-mono font-medium"
              />
              <input 
                placeholder="Базовый шифр (опционально)" 
                value={baseCode} 
                onChange={e => setBaseCode(e.target.value)} 
                className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 outline-none transition-all font-mono text-sm uppercase shadow-inner"
              />
              <select
                value={projectManagerId}
                onChange={e => setProjectManagerId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 outline-none transition-all text-sm appearance-none cursor-pointer shadow-inner font-bold"
              >
                <option value="" className="dark:bg-slate-900">Выберите руководителя проекта</option>
                {users.map(u => (
                  <option key={u.id} value={u.id} className="dark:bg-slate-900">{u.fullName} ({u.position || 'Без должности'})</option>
                ))}
              </select>
            </div>
            <button 
              onClick={handleSave}
              className="w-full bg-primary-900 text-white py-4 rounded-xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all shadow-lg shadow-primary-900/30"
            >
              {selectedProject ? 'Сохранить изменения' : 'Создать объект'}
            </button>
          </div>
        )}

        <div className="space-y-3 max-h-[calc(100vh-350px)] overflow-y-auto pr-2 custom-scrollbar">
          {projects.map(p => (
            <div 
              key={p.id} 
              className={cn(
                "p-5 rounded-2xl border border-slate-100 dark:border-slate-800 transition-all flex items-center justify-between group bg-white dark:bg-slate-900 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md dark:shadow-none"
              )}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center transition-colors">
                  <MapPin className="w-6 h-6 text-slate-400 dark:text-slate-600" />
                </div>
                <div>
                  <p className="font-bold text-lg text-slate-900 dark:text-white leading-tight">{p.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">{p.address || 'Адрес не указан'}</p>
                  {p.latitude !== undefined && p.latitude !== null && p.longitude !== undefined && p.longitude !== null && (
                    <span className="inline-block mt-1 text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded font-mono select-all">
                      {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
                    </span>
                  )}
                  {p.projectManagerId && (
                    <p className="text-[10px] text-primary-600 dark:text-primary-500 mt-2 font-black uppercase tracking-widest">
                      РП: {users.find(u => u.id === p.projectManagerId)?.fullName || 'Удален'}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 opacity-100 transition-all">
                {(profile?.role === 'admin' || profile?.role === 'super_admin') && (
                  <>
                    <button 
                      onClick={() => startEditing(p)}
                      className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all"
                      title="Редактировать"
                    >
                      <Pencil className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenDelete(p);
                      }}
                      className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-all cursor-pointer"
                      title="Удалить"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {projects.length === 0 && (
            <div className="py-12 text-center text-slate-400 dark:text-slate-600 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-3xl">
              <Package className="w-10 h-10 mx-auto mb-2 opacity-20" />
              <p className="text-sm font-bold uppercase tracking-widest">Нет активных объектов</p>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Code Selection */}
      <div className="lg:col-span-7 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Разделы бюджета</h2>
            {!isEditing && (
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-[9px] font-black rounded-lg uppercase tracking-widest border border-slate-200 dark:border-slate-700">
                Просмотр
              </span>
            )}
          </div>
          <Hash className="w-6 h-6 text-slate-400 dark:text-slate-600" />
        </div>

        <div className={cn(
          "bg-white dark:bg-slate-900 p-6 md:p-10 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-none relative transition-all duration-500 flex flex-col h-[calc(100vh-220px)] min-h-[500px]",
          !isEditing && "opacity-80 grayscale-[0.5] select-none pointer-events-none"
        )}>
          {!isEditing && (
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              <div className="bg-white/40 dark:bg-slate-900/40 backdrop-blur-[2px] w-full h-full rounded-[2.5rem] flex items-center justify-center">
                <div className="p-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-[2rem] text-center max-w-xs animate-in zoom-in-95 transition-all">
                  <div className="w-12 h-12 bg-primary-100 dark:bg-primary-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Plus className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                  </div>
                  <p className="text-slate-900 dark:text-white font-black uppercase tracking-widest text-xs">Режим выбора</p>
                  <p className="text-slate-500 dark:text-slate-400 text-xs mt-2 font-medium">Для управления шифрами создайте новый объект или отредактируйте существующий</p>
                </div>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 pb-4">
              {PREDEFINED_CODES.map(c => {
                const isSelected = selectedPredefinedCodes.some(sc => sc.code === c.code);
                return (
                  <button
                    key={c.code}
                    onClick={() => isEditing && togglePredefinedCode(c)}
                    disabled={!isEditing}
                    className={cn(
                      "flex flex-col items-start p-5 rounded-2xl border-2 transition-all text-left group relative",
                      isSelected 
                        ? "bg-primary-900 border-primary-900 text-white shadow-xl shadow-primary-900/20 scale-[1.02]" 
                        : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 hover:border-primary-500 dark:hover:border-primary-500 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50",
                      !isEditing && "cursor-default"
                    )}
                  >
                    <span className={cn(
                      "text-xs font-black mb-1.5 font-mono tracking-tighter transition-colors",
                      isSelected ? "text-white/60" : "text-slate-400 dark:text-slate-500"
                    )}>{c.code}</span>
                    <span className="text-[11px] font-black leading-snug line-clamp-2 uppercase tracking-tight">{c.name}</span>
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-5 h-5 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center shadow-sm">
                        <Check className="w-3 h-3 text-primary-900 dark:text-primary-400" />
                      </div>
                    )}
                  </button>
                );
              })}
              
              {selectedPredefinedCodes
                .filter(sc => !PREDEFINED_CODES.some(pc => pc.code === sc.code))
                .map(sc => (
                  <button
                    key={sc.code}
                    onClick={() => isEditing && togglePredefinedCode(sc)}
                    disabled={!isEditing}
                    className="flex flex-col items-start p-5 rounded-2xl border-2 bg-primary-900 border-primary-900 text-white shadow-xl shadow-primary-900/20 scale-[1.02] text-left group relative"
                  >
                    <span className="text-xs font-black mb-1.5 font-mono tracking-tighter text-white/60">{sc.code}</span>
                    <span className="text-[11px] font-black leading-snug line-clamp-2 uppercase tracking-tight">{sc.name}</span>
                    <div className="absolute top-2 right-2 w-5 h-5 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3 text-primary-900 dark:text-primary-400" />
                    </div>
                  </button>
                ))
              }

              {isEditing && (
                <>
                  {!showAddCustom ? (
                    <button 
                      onClick={() => setShowAddCustom(true)}
                      className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-600 hover:border-primary-500 hover:text-primary-600 dark:hover:text-primary-400 transition-all group active:scale-95"
                    >
                      <Plus className="w-6 h-6 mb-2 group-hover:scale-110 transition-transform" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-center">Добавить свой</span>
                    </button>
                  ) : (
                    <div className="col-span-full p-6 bg-slate-50 dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 animate-in zoom-in-95 transition-all">
                      <div className="flex items-center justify-between mb-4 px-2">
                         <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Произвольный шифр</span>
                         <button onClick={() => setShowAddCustom(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"><X className="w-4 h-4" /></button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input 
                          placeholder="Код (напр. СС)" 
                          value={customCode} 
                          onChange={e => setCustomCode(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-2.5 text-xs font-mono font-black outline-none transition-all shadow-inner" 
                        />
                        <input 
                          placeholder="Название раздела" 
                          value={customName} 
                          onChange={e => setCustomName(e.target.value)}
                          className="md:col-span-2 w-full bg-white dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-2.5 text-xs font-bold outline-none transition-all shadow-inner" 
                        />
                      </div>
                      <button 
                        onClick={addCustomCode}
                        className="w-full mt-4 bg-primary-900 text-white py-3 rounded-xl text-xs font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-lg shadow-primary-900/20 active:scale-95"
                      >
                        Применить
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* Deletion Confirmation Modal */}
      <AnimatePresence>
        {deleteConfOpen && projectToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isDeletingProject) {
                  setDeleteConfOpen(false);
                  setProjectToDelete(null);
                }
              }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm shadow-2xl"
            />
            
            {/* Modal Box */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 overflow-hidden z-10"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 rounded-2xl shrink-0">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-wider mb-2">
                    Удаление объекта
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                    Вы уверены, что хотите навсегда удалить строительный объект <strong className="font-extrabold text-red-600 dark:text-red-400">"{projectToDelete.name}"</strong> и все связанные с ним разделы бюджета (шифры)? Данное действие необратимо!
                  </p>
                  
                  {/* List of sections being deleted */}
                  {deletingProjectCodes.length > 0 ? (
                    <div className="mb-6">
                      <p className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-2">Связанные разделы ({deletingProjectCodes.length}):</p>
                      <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-3 max-h-40 overflow-y-auto flex flex-col gap-2 border border-slate-100 dark:border-slate-800/60">
                        {deletingProjectCodes.map((codeItem, index) => (
                          <div key={index} className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                            <span className="font-mono text-primary-600 dark:text-primary-400">[{codeItem.code}]</span>
                            <span className="truncate max-w-[70%] font-medium text-slate-500 dark:text-slate-400">{codeItem.name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-3 text-center mb-6 text-xs text-slate-400 border border-slate-100 dark:border-slate-800/60 font-medium">
                      Нет сохраненных разделов для этого объекта
                    </div>
                  )}

                  <div className="flex gap-3 justify-end">
                    <button
                      type="button"
                      disabled={isDeletingProject}
                      onClick={() => {
                        setDeleteConfOpen(false);
                        setProjectToDelete(null);
                      }}
                      className="px-4 py-2.5 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold uppercase tracking-wider rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Нет
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingProject}
                      onClick={handleConfirmDelete}
                      className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {isDeletingProject ? 'Удаление...' : 'Да'}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
