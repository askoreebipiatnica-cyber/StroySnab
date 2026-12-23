import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  deleteDoc,
  doc,
  updateDoc,
  writeBatch,
  db,
} from '../lib/localClient';
import { useAuth } from '../hooks/useAuth';
import {
  Plus,
  Trash2,
  MapPin,
  Hash,
  Package,
  Check,
  X,
  Pencil,
  Coins,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LocateFixed,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { cn, getAuthHeaders } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import {
  canProfileViewBudget,
  parseBudgetAmount,
  formatRub,
  evaluateBudget,
  calculateProjectSpend,
  normalizeBudgetCodeKey,
} from '../lib/budget';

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
        lng: isNaN(lng) ? null : lng,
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
      lng: isNaN(lng) ? null : lng,
    };
  }

  return { lat: null, lng: null };
};

type GeocodePrecision = 'exact' | 'street' | 'locality' | 'region';

interface GeocodeCandidate {
  lat: number;
  lng: number;
  displayName: string;
  shortAddress: string;
  precision: GeocodePrecision;
  approximate: boolean;
  provider: 'nominatim' | 'photon';
}

const isLikelyCoords = (input: string): boolean => {
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (/[а-яА-ЯёЁa-df-mo-rt-vx-zA-DF-MO-RT-VX-Z]/.test(trimmed)) return false;
  const { lat, lng } = parseCoords(trimmed);
  return (
    lat !== null &&
    lng !== null &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
};

const PRECISION_META: Record<GeocodePrecision, { label: string; badgeClass: string }> = {
  exact: {
    label: 'Точный адрес',
    badgeClass:
      'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  street: {
    label: 'Улица',
    badgeClass:
      'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  },
  locality: {
    label: 'Населённый пункт',
    badgeClass:
      'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  region: {
    label: 'Регион',
    badgeClass:
      'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

export default function Projects() {
  const { profile, selectedCompanyId } = useAuth();
  const canViewBudget = canProfileViewBudget(profile);
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<any>(null);
  const [inspectedProjectId, setInspectedProjectId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const [projectName, setProjectName] = useState('');
  const [projectAddress, setProjectAddress] = useState('');
  const [projectCoords, setProjectCoords] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState<GeocodeCandidate[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestionsHint, setSuggestionsHint] = useState<string | null>(null);
  const skipNextSuggestRef = useRef(false);
  const addressBoxRef = useRef<HTMLDivElement>(null);
  const [baseCode, setBaseCode] = useState('');
  const [projectManagerId, setProjectManagerId] = useState('');
  const [projectBudgetLimit, setProjectBudgetLimit] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [selectedPredefinedCodes, setSelectedPredefinedCodes] = useState<any[]>([]);

  // Confidential budget inspection data (loaded strictly when canViewBudget is true)
  const [companyBudgetCodes, setCompanyBudgetCodes] = useState<any[]>([]);
  const [companyRequests, setCompanyRequests] = useState<any[]>([]);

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
      console.error('Error fetching project codes for info:', e);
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
      if (inspectedProjectId === projectToDelete.id) {
        setInspectedProjectId(null);
      }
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
    const targetCompId = profile.role === 'super_admin' && selectedCompanyId ? selectedCompanyId : profile.companyId;
    const projectCacheKey = `projects_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}_${canViewBudget ? 'b1' : 'b0'}`;
    const usersCacheKey = `users_${isSuperWithAll ? 'all' : targetCompId}`;

    // Load from cache first
    const cachedProjects = localStorage.getItem(projectCacheKey);
    if (cachedProjects) {
      try {
        setProjects(JSON.parse(cachedProjects));
      } catch (e) {
        console.warn('Error parsing cached projects:', e);
      }
    }

    const cachedUsers = localStorage.getItem(usersCacheKey);
    if (cachedUsers) {
      try {
        setUsers(JSON.parse(cachedUsers));
      } catch (e) {
        console.warn('Error parsing cached users:', e);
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

      if (!inspectedProjectId && allProjects.length > 0) {
        setInspectedProjectId(allProjects[0].id);
      }

      // Fetch users for PM selection
      const usersQ = isSuperWithAll
        ? query(collection(db, 'users'))
        : query(collection(db, 'users'), where('companyId', '==', targetCompId));
      const usersSnap = await getDocs(usersQ);
      const allUsers = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setUsers(allUsers);
      localStorage.setItem(usersCacheKey, JSON.stringify(allUsers));

      // Fetch confidential budget codes & request spend ONLY if user can view budgets
      if (canViewBudget) {
        const codesQ = isSuperWithAll
          ? query(collection(db, 'budget_codes'))
          : query(collection(db, 'budget_codes'), where('companyId', '==', targetCompId));
        const codesSnap = await getDocs(codesQ);
        setCompanyBudgetCodes(codesSnap.docs.map(d => ({ id: d.id, ...d.data() })));

        const reqsQ = isSuperWithAll
          ? query(collection(db, 'requests'))
          : query(collection(db, 'requests'), where('companyId', '==', targetCompId));
        const reqsSnap = await getDocs(reqsQ);
        let reqList: any[] = reqsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        if (profile.role === 'employee') {
          const allowedIds = profile.assignedProjectIds || [];
          reqList = reqList.filter(r => allowedIds.includes(r.projectId || ''));
        }
        setCompanyRequests(reqList);
      } else {
        setCompanyBudgetCodes([]);
        setCompanyRequests([]);
      }
    } catch (err) {
      console.error('Error fetching projects or users:', err);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [profile, selectedCompanyId, canViewBudget]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (addressBoxRef.current && !addressBoxRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!isEditing) {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      setSuggestionsHint(null);
      setIsSuggesting(false);
      return;
    }

    if (skipNextSuggestRef.current) {
      skipNextSuggestRef.current = false;
      return;
    }

    const trimmed = projectAddress.trim();
    if (trimmed.length < 3 || isLikelyCoords(trimmed)) {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      setSuggestionsHint(null);
      setIsSuggesting(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSuggesting(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}&limit=5`, {
          headers,
          credentials: 'include',
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const results: GeocodeCandidate[] = Array.isArray(data?.results) ? data.results : [];
        setAddressSuggestions(results);
        setSuggestionsHint(
          data?.isApproximate && results.length > 0
            ? 'Точный дом не найден — выберите ближайшее совпадение'
            : null
        );
        setShowSuggestions(results.length > 0);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          // Silent on background autocomplete errors
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSuggesting(false);
        }
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isEditing, projectAddress]);

  const startCreating = () => {
    if (profile?.role === 'super_admin' && !selectedCompanyId) {
      toast.error('Пожалуйста, выберите конкретную компанию в верхнем меню перед созданием объекта.');
      return;
    }
    skipNextSuggestRef.current = true;
    setSelectedProject(null);
    setProjectName('');
    setProjectAddress('');
    setProjectCoords('');
    setAddressSuggestions([]);
    setShowSuggestions(false);
    setSuggestionsHint(null);
    setBaseCode('');
    setProjectManagerId('');
    setProjectBudgetLimit('');
    setSelectedPredefinedCodes([]);
    setIsEditing(true);
  };

  const startEditing = async (project: any) => {
    skipNextSuggestRef.current = true;
    setSelectedProject(project);
    setInspectedProjectId(project.id);
    setProjectName(project.name);
    setProjectAddress(project.address || '');
    setAddressSuggestions([]);
    setShowSuggestions(false);
    setSuggestionsHint(null);
    const lat = project.latitude !== undefined && project.latitude !== null ? Number(project.latitude) : null;
    const lng = project.longitude !== undefined && project.longitude !== null ? Number(project.longitude) : null;
    setProjectCoords(lat !== null && lng !== null ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : '');
    setBaseCode(project.baseCode || '');
    setProjectManagerId(project.projectManagerId || '');
    setProjectBudgetLimit(
      canViewBudget && project.budgetLimit !== null && project.budgetLimit !== undefined
        ? String(project.budgetLimit)
        : ''
    );
    setIsEditing(true);

    // Fetch current codes for this project
    if (!profile) return;
    const q = query(
      collection(db, 'budget_codes'),
      where('companyId', '==', project.companyId),
      where('projectId', '==', project.id)
    );
    const snap = await getDocs(q);
    setSelectedPredefinedCodes(
      snap.docs.map(d => ({
        id: d.id,
        code: d.get('code'),
        name: d.get('name'),
        budgetLimit: canViewBudget ? (d.get('budgetLimit') ?? null) : null,
      }))
    );
  };

  const handleSelectSuggestion = (item: GeocodeCandidate) => {
    skipNextSuggestRef.current = true;
    setProjectAddress(item.shortAddress || item.displayName);
    setProjectCoords(`${item.lat.toFixed(6)}, ${item.lng.toFixed(6)}`);
    setShowSuggestions(false);
    setSuggestionsHint(null);
    if (item.approximate) {
      toast.success('Выбрано ближайшее совпадение. При необходимости уточните координаты.');
    } else {
      toast.success(`Координаты установлены: ${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`);
    }
  };

  const handleReverseGeocode = async (latOverride?: number, lngOverride?: number) => {
    const parsed =
      latOverride !== undefined && lngOverride !== undefined
        ? { lat: latOverride, lng: lngOverride }
        : parseCoords(projectCoords);

    if (
      parsed.lat === null ||
      parsed.lng === null ||
      parsed.lat < -90 ||
      parsed.lat > 90 ||
      parsed.lng < -180 ||
      parsed.lng > 180
    ) {
      toast.error('Введите корректные координаты (например: 59.9369, 30.3127)');
      return;
    }

    setIsReverseGeocoding(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/geocode/reverse?lat=${encodeURIComponent(String(parsed.lat))}&lon=${encodeURIComponent(String(parsed.lng))}`,
        {
          headers,
          credentials: 'include',
        }
      );
      if (!res.ok) {
        toast.error('Не удалось определить адрес по координатам');
        return;
      }
      const data = await res.json();
      const resolvedAddress = data?.address || data?.displayName;
      if (resolvedAddress) {
        skipNextSuggestRef.current = true;
        setProjectAddress(resolvedAddress);
        setProjectCoords(`${parsed.lat.toFixed(6)}, ${parsed.lng.toFixed(6)}`);
        setShowSuggestions(false);
        setSuggestionsHint(null);
        toast.success('Адрес определён по координатам');
      } else {
        toast.error('Для указанных координат адрес не найден');
      }
    } catch {
      toast.error('Ошибка определения адреса по координатам');
    } finally {
      setIsReverseGeocoding(false);
    }
  };

  const handleGeocode = async () => {
    const trimmed = projectAddress.trim();

    if (!trimmed) {
      if (isLikelyCoords(projectCoords)) {
        await handleReverseGeocode();
        return;
      }
      toast.error('Введите адрес или координаты объекта');
      return;
    }

    if (isLikelyCoords(trimmed)) {
      const { lat, lng } = parseCoords(trimmed);
      if (lat !== null && lng !== null) {
        setProjectCoords(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
        await handleReverseGeocode(lat, lng);
        return;
      }
    }

    setIsGeocoding(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}&limit=5`, {
        headers,
        credentials: 'include',
      });

      if (!res.ok) {
        toast.error('Сервис определения адреса временно недоступен. Попробуйте позже или введите координаты вручную.');
        return;
      }

      const data = await res.json();
      const results: GeocodeCandidate[] = Array.isArray(data?.results) ? data.results : [];

      if (results.length === 0) {
        setAddressSuggestions([]);
        setShowSuggestions(false);
        setSuggestionsHint(null);
        toast.error('Адрес не найден. Укажите город и улицу или введите координаты вручную.');
        return;
      }

      if (!data.isApproximate && results.length === 1) {
        const match = results[0];
        setProjectCoords(`${match.lat.toFixed(6)}, ${match.lng.toFixed(6)}`);
        setAddressSuggestions(results);
        setShowSuggestions(false);
        setSuggestionsHint(null);
        toast.success(`Координаты определены: ${match.lat.toFixed(4)}, ${match.lng.toFixed(4)}`);
        return;
      }

      setAddressSuggestions(results);
      setSuggestionsHint(
        data.isApproximate
          ? 'Точный дом или участок не найден — выберите ближайшее совпадение:'
          : 'Найдено несколько вариантов — выберите нужный адрес:'
      );
      setShowSuggestions(true);
      if (data.isApproximate) {
        toast('Точный дом не найден — выберите ближайший вариант из списка');
      } else {
        toast('Выберите подходящий адрес из списка');
      }
    } catch {
      toast.error('Ошибка определения адреса. Введите координаты вручную.');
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

    const targetCompId = profile.role === 'super_admin' && selectedCompanyId ? selectedCompanyId : profile.companyId;
    const parsedProjectLimit = canViewBudget ? parseBudgetAmount(projectBudgetLimit) : undefined;

    try {
      if (selectedProject) {
        // Update existing
        const updatePayload: any = {
          name: projectName,
          address: projectAddress,
          latitude: lat,
          longitude: lng,
          baseCode: baseCode,
          projectManagerId: projectManagerId,
        };
        if (canViewBudget) {
          updatePayload.budgetLimit = parsedProjectLimit;
        }

        await updateDoc(doc(db, 'projects', selectedProject.id), updatePayload);

        // Sync codes while preserving existing doc IDs so request budgetCodeId references stay valid
        const q = query(
          collection(db, 'budget_codes'),
          where('companyId', '==', targetCompId),
          where('projectId', '==', selectedProject.id)
        );
        const snap = await getDocs(q);
        const desiredIds = new Set(selectedPredefinedCodes.map(c => c.id).filter(Boolean));
        const batch = writeBatch(db);

        snap.docs.forEach(d => {
          if (!desiredIds.has(d.id)) {
            batch.delete(d.ref);
          }
        });

        selectedPredefinedCodes.forEach(c => {
          const codeRef = c.id ? doc(db, 'budget_codes', c.id) : doc(collection(db, 'budget_codes'));
          const codePayload: any = {
            code: c.code,
            name: c.name,
            projectId: selectedProject.id,
            companyId: targetCompId,
          };
          if (canViewBudget) {
            codePayload.budgetLimit = parseBudgetAmount(c.budgetLimit);
          }
          batch.set(codeRef, codePayload);
        });
        await batch.commit();
        toast.success('Объект обновлен');
      } else {
        // Create new
        const createPayload: any = {
          name: projectName,
          address: projectAddress,
          latitude: lat,
          longitude: lng,
          baseCode: baseCode,
          projectManagerId: projectManagerId,
          companyId: targetCompId,
          createdAt: new Date().toISOString(),
        };
        if (canViewBudget) {
          createPayload.budgetLimit = parsedProjectLimit;
        }

        const projectRef = await addDoc(collection(db, 'projects'), createPayload);

        const batch = writeBatch(db);
        selectedPredefinedCodes.forEach(c => {
          const newCodeRef = doc(collection(db, 'budget_codes'));
          const codePayload: any = {
            code: c.code,
            name: c.name,
            projectId: projectRef.id,
            companyId: targetCompId,
          };
          if (canViewBudget) {
            codePayload.budgetLimit = parseBudgetAmount(c.budgetLimit);
          }
          batch.set(newCodeRef, codePayload);
        });
        await batch.commit();
        setInspectedProjectId(projectRef.id);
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
        : [...prev, { ...item, budgetLimit: null }]
    );
  };

  const updateSelectedCodeLimit = (code: string, rawVal: string) => {
    setSelectedPredefinedCodes(prev =>
      prev.map(c => (c.code === code ? { ...c, budgetLimit: rawVal === '' ? null : rawVal } : c))
    );
  };

  const addCustomCode = () => {
    if (!customCode) return;
    const upper = customCode.toUpperCase().trim();
    if (selectedPredefinedCodes.some(c => c.code === upper)) {
      toast.error(`Шифр ${upper} уже выбран`);
      return;
    }
    const newItem = { code: upper, name: customName || 'Прочее', budgetLimit: null };
    setSelectedPredefinedCodes(prev => [...prev, newItem]);
    setCustomCode('');
    setCustomName('');
    setShowAddCustom(false);
  };

  // Precompute spend breakdowns when canViewBudget is true
  const spendByProject = useMemo(() => {
    const map: Record<string, ReturnType<typeof calculateProjectSpend>> = {};
    if (!canViewBudget) return map;
    projects.forEach(p => {
      map[p.id] = calculateProjectSpend(companyRequests, p.id, p.baseCode);
    });
    return map;
  }, [canViewBudget, projects, companyRequests]);

  const inspectedProject = useMemo(() => {
    if (!projects.length) return null;
    return projects.find(p => p.id === inspectedProjectId) || projects[0];
  }, [projects, inspectedProjectId]);

  const inspectedProjectCodes = useMemo(() => {
    if (!inspectedProject) return [];
    return companyBudgetCodes
      .filter(c => c.projectId === inspectedProject.id)
      .sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
  }, [companyBudgetCodes, inspectedProject]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 transition-colors">
      {/* Left Column: Objects */}
      <div className="lg:col-span-5 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Объекты</h2>
          {isAdmin && (
            <button
              onClick={startCreating}
              className="flex items-center gap-2 bg-primary-900 text-white px-4 py-2 rounded-xl font-bold hover:opacity-90 transition-all text-sm shadow-lg shadow-primary-900/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Новый объект
            </button>
          )}
        </div>

        {isEditing && (
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-300 dark:border-primary-600 shadow-xl space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-1">
                {selectedProject ? 'Редактирование' : 'Новый объект'}
              </span>
              <button onClick={() => setIsEditing(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer">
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
              <div ref={addressBoxRef} className="relative">
                <div className="relative flex items-center">
                  <input
                    placeholder="Адрес (напр.: СПб, Невский пр., д. 10)"
                    value={projectAddress}
                    onChange={e => setProjectAddress(e.target.value)}
                    onFocus={() => {
                      if (addressSuggestions.length > 0) setShowSuggestions(true);
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Escape') {
                        setShowSuggestions(false);
                      } else if (e.key === 'Enter' && !showSuggestions) {
                        e.preventDefault();
                        handleGeocode();
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 pr-36 outline-none transition-all text-sm shadow-inner"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {isSuggesting && !isGeocoding && (
                      <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin" />
                    )}
                    <button
                      type="button"
                      onClick={handleGeocode}
                      disabled={isGeocoding}
                      className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-300 font-bold text-xs px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1"
                    >
                      {isGeocoding ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" /> Поиск...
                        </>
                      ) : (
                        'Определить'
                      )}
                    </button>
                  </div>
                </div>

                {showSuggestions && addressSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
                    {suggestionsHint && (
                      <div className="px-3.5 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-100 dark:border-amber-900/50 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        {suggestionsHint}
                      </div>
                    )}
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {addressSuggestions.map((item, idx) => {
                        const meta = PRECISION_META[item.precision] || PRECISION_META.locality;
                        return (
                          <button
                            key={`${item.lat}_${item.lng}_${idx}`}
                            type="button"
                            onClick={() => handleSelectSuggestion(item)}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex flex-col gap-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                {item.shortAddress || item.displayName}
                              </span>
                              <span
                                className={cn(
                                  'shrink-0 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border',
                                  meta.badgeClass
                                )}
                              >
                                {meta.label}
                              </span>
                            </div>
                            {item.displayName && item.displayName !== item.shortAddress && (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {item.displayName}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                              {item.lat.toFixed(5)}, {item.lng.toFixed(5)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative flex items-center">
                <input
                  placeholder="Координаты (широта, долгота: 59.971272, 31.064092)"
                  value={projectCoords}
                  onChange={e => setProjectCoords(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-2 border-transparent focus:border-primary-500 rounded-xl px-4 py-3 pr-28 outline-none transition-all text-sm shadow-inner font-mono font-medium"
                />
                <button
                  type="button"
                  onClick={() => handleReverseGeocode()}
                  disabled={isReverseGeocoding || !projectCoords.trim()}
                  title="Определить адрес по введённым координатам"
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-300 font-bold text-xs px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1"
                >
                  {isReverseGeocoding ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3 h-3" />
                  )}
                  Адрес
                </button>
              </div>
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

              {canViewBudget && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    Сметный лимит объекта (₽)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    placeholder="Напр: 15000000 (необязательно)"
                    value={projectBudgetLimit}
                    onChange={e => setProjectBudgetLimit(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:border-primary-500 rounded-xl px-3.5 py-2.5 outline-none transition-all font-mono font-bold text-sm tabular-nums"
                  />
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-snug">
                    Видно только сотрудникам с доступом к смете. Лимиты по шифрам задаются справа.
                  </p>
                </div>
              )}
            </div>
            <button
              onClick={handleSave}
              className="w-full bg-primary-900 text-white py-4 rounded-xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all shadow-lg shadow-primary-900/30 cursor-pointer"
            >
              {selectedProject ? 'Сохранить изменения' : 'Создать объект'}
            </button>
          </div>
        )}

        <div className="space-y-3 max-h-[calc(100vh-350px)] overflow-y-auto pr-2 custom-scrollbar">
          {projects.map(p => {
            const spendInfo = spendByProject[p.id];
            const budgetEval = canViewBudget ? evaluateBudget(spendInfo?.projectSpent ?? 0, p.budgetLimit) : null;
            const isInspected = !isEditing && canViewBudget && inspectedProject?.id === p.id;

            return (
              <div
                key={p.id}
                onClick={() => {
                  if (!isEditing && canViewBudget) {
                    setInspectedProjectId(p.id);
                  }
                }}
                className={cn(
                  'p-5 rounded-2xl border transition-all bg-white dark:bg-slate-900 shadow-sm hover:shadow-md dark:shadow-none',
                  !isEditing && canViewBudget && 'cursor-pointer',
                  isInspected
                    ? 'border-primary-500 dark:border-primary-500 ring-1 ring-primary-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center transition-colors shrink-0">
                      <MapPin className="w-6 h-6 text-slate-400 dark:text-slate-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-lg text-slate-900 dark:text-white leading-tight truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">{p.address || 'Адрес не указан'}</p>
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
                  <div className="flex items-center gap-1.5 opacity-100 transition-all shrink-0">
                    {isAdmin && (
                      <>
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            startEditing(p);
                          }}
                          className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                          title="Редактировать"
                        >
                          <Pencil className="w-5 h-5" />
                        </button>
                        <button
                          onClick={e => {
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

                {/* Confidential Budget Summary Footer */}
                {canViewBudget && budgetEval && (budgetEval.limit !== null || budgetEval.spent > 0) && (
                  <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-amber-500" />
                        Сметный бюджет
                      </span>
                      {budgetEval.status === 'overrun' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                          <AlertTriangle className="w-3 h-3" /> Перерасход +{formatRub(budgetEval.overrun)}
                        </span>
                      ) : budgetEval.status === 'warning' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <AlertTriangle className="w-3 h-3" /> {Math.round(budgetEval.percent)}% лимита
                        </span>
                      ) : budgetEval.status === 'ok' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="w-3 h-3" /> В норме ({Math.round(budgetEval.percent)}%)
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Лимит не задан</span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="text-[9px] font-sans uppercase font-bold text-slate-400 block">Лимит</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{formatRub(budgetEval.limit)}</span>
                      </div>
                      <div>
                        <span className="text-[9px] font-sans uppercase font-bold text-slate-400 block">Факт</span>
                        <span className="font-bold text-slate-900 dark:text-white">{formatRub(budgetEval.spent)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[9px] font-sans uppercase font-bold text-slate-400 block">Остаток</span>
                        <span
                          className={cn(
                            'font-bold',
                            budgetEval.status === 'overrun'
                              ? 'text-red-600 dark:text-red-400'
                              : budgetEval.status === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {budgetEval.remaining !== null ? formatRub(budgetEval.remaining) : '—'}
                        </span>
                      </div>
                    </div>

                    {budgetEval.limit !== null && (
                      <svg
                        className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden block"
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <rect
                          x="0"
                          y="0"
                          width={Math.min(100, Math.round(budgetEval.percent))}
                          height="6"
                          rx="3"
                          className={cn(
                            'transition-all',
                            budgetEval.status === 'overrun'
                              ? 'fill-red-500'
                              : budgetEval.status === 'warning'
                              ? 'fill-amber-500'
                              : 'fill-emerald-500'
                          )}
                        />
                      </svg>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {projects.length === 0 && (
            <div className="py-12 text-center text-slate-400 dark:text-slate-600 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-3xl">
              <Package className="w-10 h-10 mx-auto mb-2 opacity-20" />
              <p className="text-sm font-bold uppercase tracking-widest">Нет активных объектов</p>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Code Selection & Confidential Budget Breakdown */}
      <div className="lg:col-span-7 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Разделы бюджета</h2>
            {!isEditing && (
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-[9px] font-black rounded-lg uppercase tracking-widest border border-slate-200 dark:border-slate-700">
                {canViewBudget && inspectedProject ? 'Смета и лимиты' : 'Просмотр'}
              </span>
            )}
          </div>
          <Hash className="w-6 h-6 text-slate-400 dark:text-slate-600" />
        </div>

        {/* If NOT editing and user can view budget, show per-code monetary control table for inspectedProject */}
        {!isEditing && canViewBudget && inspectedProject ? (
          <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-none flex flex-col h-[calc(100vh-220px)] min-h-[500px]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 block">
                  Контроль сметных лимитов по шифрам
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {inspectedProject.name}
                </h3>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => startEditing(inspectedProject)}
                  className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Pencil className="w-3.5 h-3.5" /> Настроить лимиты и шифры
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto pr-1 mt-5 space-y-3 custom-scrollbar">
              {inspectedProjectCodes.length === 0 ? (
                <div className="py-16 text-center text-slate-400 dark:text-slate-500">
                  <Hash className="w-10 h-10 mx-auto mb-2 opacity-20" />
                  <p className="text-sm font-bold">Для этого объекта еще не выбраны шифры бюджета</p>
                </div>
              ) : (
                inspectedProjectCodes.map(bc => {
                  const spendInfo = spendByProject[inspectedProject.id];
                  const normalizedKey = normalizeBudgetCodeKey(bc.code, inspectedProject.baseCode);
                  const spent = spendInfo?.byCode?.[normalizedKey] ?? 0;
                  const ev = evaluateBudget(spent, bc.budgetLimit);
                  const fullCode = inspectedProject.baseCode ? `${inspectedProject.baseCode}-${bc.code}` : bc.code;

                  return (
                    <div
                      key={bc.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-800 dark:text-slate-100">
                              {fullCode}
                            </span>
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                              {bc.name}
                            </span>
                          </div>
                        </div>

                        {ev.status === 'overrun' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 shrink-0">
                            <AlertTriangle className="w-3 h-3" /> Перерасход +{formatRub(ev.overrun)}
                          </span>
                        ) : ev.status === 'warning' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0">
                            <AlertTriangle className="w-3 h-3" /> {Math.round(ev.percent)}%
                          </span>
                        ) : ev.status === 'ok' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                            <CheckCircle2 className="w-3 h-3" /> {Math.round(ev.percent)}%
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0">Без лимита</span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums pt-1">
                        <div>
                          <span className="text-[9px] font-sans uppercase font-bold text-slate-400 block">Лимит раздела</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{formatRub(ev.limit)}</span>
                        </div>
                        <div>
                          <span className="text-[9px] font-sans uppercase font-bold text-slate-400 block">Заявки (факт)</span>
                          <span className="font-bold text-slate-900 dark:text-white">{formatRub(ev.spent)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] font-sans uppercase font-bold text-slate-400 block">Остаток</span>
                          <span
                            className={cn(
                              'font-bold',
                              ev.status === 'overrun'
                                ? 'text-red-600 dark:text-red-400'
                                : ev.status === 'warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            )}
                          >
                            {ev.remaining !== null ? formatRub(ev.remaining) : '—'}
                          </span>
                        </div>
                      </div>

                      {ev.limit !== null && (
                        <svg
                          className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden block"
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <rect
                            x="0"
                            y="0"
                            width={Math.min(100, Math.round(ev.percent))}
                            height="6"
                            rx="3"
                            className={cn(
                              'transition-all',
                              ev.status === 'overrun'
                                ? 'fill-red-500'
                                : ev.status === 'warning'
                                ? 'fill-amber-500'
                                : 'fill-emerald-500'
                            )}
                          />
                        </svg>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
        <div className={cn(
          'bg-white dark:bg-slate-900 p-6 md:p-10 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-none relative transition-all duration-500 flex flex-col h-[calc(100vh-220px)] min-h-[500px]',
          !isEditing && 'opacity-80 grayscale-[0.5] select-none pointer-events-none'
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
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 pb-4">
              {PREDEFINED_CODES.map(c => {
                const selectedItem = selectedPredefinedCodes.find(sc => sc.code === c.code);
                const isSelected = Boolean(selectedItem);
                return (
                  <div
                    key={c.code}
                    onClick={() => isEditing && togglePredefinedCode(c)}
                    className={cn(
                      'flex flex-col justify-between p-5 rounded-2xl border-2 transition-all text-left group relative',
                      isSelected
                        ? 'bg-primary-900 border-primary-900 text-white shadow-xl shadow-primary-900/20'
                        : 'bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 hover:border-primary-500 dark:hover:border-primary-500 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50',
                      isEditing ? 'cursor-pointer' : 'cursor-default'
                    )}
                  >
                    <div>
                      <span className={cn(
                        'text-xs font-black mb-1.5 font-mono tracking-tighter transition-colors block',
                        isSelected ? 'text-white/60' : 'text-slate-400 dark:text-slate-500'
                      )}>{c.code}</span>
                      <span className="text-[11px] font-black leading-snug line-clamp-2 uppercase tracking-tight block">{c.name}</span>
                    </div>

                    {isSelected && canViewBudget && isEditing && (
                      <div
                        className="mt-3 pt-2.5 border-t border-white/15 space-y-1"
                        onClick={e => e.stopPropagation()}
                      >
                        <label className="text-[9px] font-bold uppercase tracking-wider text-white/70 block">
                          Лимит (₽)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          placeholder="Не задан"
                          value={selectedItem?.budgetLimit ?? ''}
                          onChange={e => updateSelectedCodeLimit(c.code, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white/15 border border-white/25 text-white placeholder-white/40 text-xs font-mono font-bold tabular-nums outline-none focus:bg-white/25"
                        />
                      </div>
                    )}

                    {isSelected && (
                      <div className="absolute top-2 right-2 w-5 h-5 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center shadow-sm">
                        <Check className="w-3 h-3 text-primary-900 dark:text-primary-400" />
                      </div>
                    )}
                  </div>
                );
              })}

              {selectedPredefinedCodes
                .filter(sc => !PREDEFINED_CODES.some(pc => pc.code === sc.code))
                .map(sc => (
                  <div
                    key={sc.code}
                    onClick={() => isEditing && togglePredefinedCode(sc)}
                    className={cn(
                      'flex flex-col justify-between p-5 rounded-2xl border-2 bg-primary-900 border-primary-900 text-white shadow-xl shadow-primary-900/20 text-left group relative',
                      isEditing ? 'cursor-pointer' : 'cursor-default'
                    )}
                  >
                    <div>
                      <span className="text-xs font-black mb-1.5 font-mono tracking-tighter text-white/60 block">{sc.code}</span>
                      <span className="text-[11px] font-black leading-snug line-clamp-2 uppercase tracking-tight block">{sc.name}</span>
                    </div>

                    {canViewBudget && isEditing && (
                      <div
                        className="mt-3 pt-2.5 border-t border-white/15 space-y-1"
                        onClick={e => e.stopPropagation()}
                      >
                        <label className="text-[9px] font-bold uppercase tracking-wider text-white/70 block">
                          Лимит (₽)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          placeholder="Не задан"
                          value={sc.budgetLimit ?? ''}
                          onChange={e => updateSelectedCodeLimit(sc.code, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white/15 border border-white/25 text-white placeholder-white/40 text-xs font-mono font-bold tabular-nums outline-none focus:bg-white/25"
                        />
                      </div>
                    )}

                    <div className="absolute top-2 right-2 w-5 h-5 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3 text-primary-900 dark:text-primary-400" />
                    </div>
                  </div>
                ))}

              {isEditing && (
                <>
                  {!showAddCustom ? (
                    <button
                      onClick={() => setShowAddCustom(true)}
                      className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-600 hover:border-primary-500 hover:text-primary-600 dark:hover:text-primary-400 transition-all group active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-6 h-6 mb-2 group-hover:scale-110 transition-transform" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-center">Добавить свой</span>
                    </button>
                  ) : (
                    <div className="col-span-full p-6 bg-slate-50 dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 animate-in zoom-in-95 transition-all">
                      <div className="flex items-center justify-between mb-4 px-2">
                        <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Произвольный шифр</span>
                        <button onClick={() => setShowAddCustom(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"><X className="w-4 h-4" /></button>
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
                        className="w-full mt-4 bg-primary-900 text-white py-3 rounded-xl text-xs font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-lg shadow-primary-900/20 active:scale-95 cursor-pointer"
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
        )}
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
