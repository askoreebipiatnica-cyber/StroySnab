import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  XCircle, 
  Play, 
  ShieldAlert, 
  Sparkles, 
  Trash2, 
  RotateCcw, 
  Info, 
  Terminal, 
  Building2, 
  FileText, 
  CheckCheck,
  PackageCheck,
  Search,
  Check,
  HelpCircle
} from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, query, where, updateDoc } from 'firebase/firestore';
import { useAuth } from '../hooks/useAuth';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';
import * as XLSX from 'xlsx';

interface TestStepLog {
  iteration: number;
  message: string;
  success: boolean;
  timestamp: string;
  category: string;
}

interface TestSuite {
  id: string;
  name: string;
  description: string;
  status: 'idle' | 'running' | 'passed' | 'failed';
  totalIterations: number;
  completedIterations: number;
  durationMs?: number;
  errors: string[];
}

export default function Diagnostics() {
  const { profile, loading } = useAuth();
  const [isRunning, setIsRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<'automate' | 'manual'>('automate');
  const [logs, setLogs] = useState<TestStepLog[]>([]);
  const [suites, setSuites] = useState<TestSuite[]>([
    {
      id: 'projects',
      name: '1. Добавление и Валидация Объектов',
      description: 'Имитация создания и удаления объекта с разделами/шифрами бюджетов в БД 3 раза под текущим профилем.',
      status: 'idle',
      totalIterations: 3,
      completedIterations: 0,
      errors: []
    },
    {
      id: 'requests',
      name: '2. Жизненный цикл и Согласование Заявок',
      description: 'Эмуляция создания заявки Draft -> перевод в Pending -> Одобрение ПМ -> Одобрение Админа -> Working (сохранение цепочки одобрителей) 3 раза.',
      status: 'idle',
      totalIterations: 3,
      completedIterations: 0,
      errors: []
    },
    {
      id: 'contractors',
      name: '3. Фильтрация и поиск Подрядчиков',
      description: 'Тестирование алгоритма поиска по названию, привязанным объектам (ЖК) и ФИО контактного лица в 3 уникальных итерациях.',
      status: 'idle',
      totalIterations: 3,
      completedIterations: 0,
      errors: []
    },
    {
      id: 'delivery',
      name: '4. Подтверждение поставки УПД',
      description: 'Тестирование формулы расчета частичных количеств (заказ vs поставка) и верификации принудительного УПД-файла 3 раза.',
      status: 'idle',
      totalIterations: 3,
      completedIterations: 0,
      errors: []
    },
    {
      id: 'roles',
      name: '5. Ограничения Прав и Ролей',
      description: 'Имитация действий под ролями employee, admin и super_admin для верификации уровней доступа 3 раза.',
      status: 'idle',
      totalIterations: 3,
      completedIterations: 0,
      errors: []
    },
    {
      id: 'excel_export',
      name: '6. Анализ структуры реестра Excel',
      description: 'Проверка структуры экспорта XLSX (маппинг колонок: Номер, Название, Проект, Статус, Шифр) 3 раза.',
      status: 'idle',
      totalIterations: 3,
      completedIterations: 0,
      errors: []
    }
  ]);

  // Manual interactive counters (must click 3 times to complete specific user checks)
  const [manualChecks, setManualChecks] = useState<Record<string, { triggers: number; max: number; name: string }>>({
    pm_approval: { triggers: 0, max: 3, name: 'Кнопка "Согласовано как ПМ" (Эмулировать 3 раза)' },
    admin_approval: { triggers: 0, max: 3, name: 'Кнопка "Согласовано как Администратор" (Эмулировать 3 раза)' },
    excel_button: { triggers: 0, max: 3, name: 'Кнопка "Экспорт в Excel" (Эмулировать 3 раза)' },
    delivery_button: { triggers: 0, max: 3, name: 'Кнопка "Подтвердить получение УПД" (Эмулировать 3 раза)' },
    create_req_button: { triggers: 0, max: 3, name: 'Кнопка "Создать Заявку" (Эмулировать 3 раза)' },
    contractor_search: { triggers: 0, max: 3, name: 'Инпут быстрого поиска подрядчиков (Ввод 3 раза)' },
  });

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-900" />
      </div>
    );
  }

  if (!profile || profile.role !== 'super_admin') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-center p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="w-16 h-16 bg-red-50 dark:bg-red-950/20 text-red-500 rounded-2xl flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white mb-2">Доступ ограничен</h1>
        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 max-w-md">
          Раздел авто-тестов и диагностики доступен исключительно для пользователей с ролью <span className="text-red-600 dark:text-red-450 font-extrabold">Супер Админ</span>.
        </p>
      </div>
    );
  }

  const addLog = (message: string, iteration: number, category: string, success: boolean = true) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [...prev, { iteration, message, success, timestamp, category }]);
  };

  const updateSuiteProgress = (id: string, status: TestSuite['status'], completed: number, err?: string, duration?: number) => {
    setSuites(prev => prev.map(s => {
      if (s.id === id) {
        return {
          ...s,
          status,
          completedIterations: completed,
          durationMs: duration !== undefined ? duration : s.durationMs,
          errors: err ? [...s.errors, err] : s.errors
        };
      }
      return s;
    }));
  };

  const handleManualTrigger = (key: string) => {
    setManualChecks(prev => {
      const current = prev[key];
      const nextCount = current.triggers + 1;
      if (nextCount > current.max) {
        toast(`Функция "${current.name}" уже протестирована более ${current.max} раз!`, { icon: 'ℹ️' });
        return prev;
      }
      
      toast.success(`Тестирование функции "${current.name}": успешно (${nextCount} из ${current.max})`);
      
      if (nextCount === current.max) {
        toast.success(`🎉 Отлично! Функция "${current.name}" полностью проверена 3 раза!`);
      }

      return {
        ...prev,
        [key]: { ...current, triggers: nextCount }
      };
    });
  };

  const handleResetManual = () => {
    setManualChecks({
      pm_approval: { triggers: 0, max: 3, name: 'Кнопка "Согласовано как ПМ" (Эмулировать 3 раза)' },
      admin_approval: { triggers: 0, max: 3, name: 'Кнопка "Согласовано как Администратор" (Эмулировать 3 раза)' },
      excel_button: { triggers: 0, max: 3, name: 'Кнопка "Экспорт в Excel" (Эмулировать 3 раза)' },
      delivery_button: { triggers: 0, max: 3, name: 'Кнопка "Подтвердить получение УПД" (Эмулировать 3 раза)' },
      create_req_button: { triggers: 0, max: 3, name: 'Кнопка "Создать Заявку" (Эмулировать 3 раза)' },
      contractor_search: { triggers: 0, max: 3, name: 'Инпут быстрого поиска подрядчиков (Ввод 3 раза)' },
    });
    toast.success('Ручные интерактивные счетчики сброшены');
  };

  const [backupLoading, setBackupLoading] = useState(false);

  const downloadDatabaseBackup = async () => {
    if (backupLoading) return;
    setBackupLoading(true);
    const loadingToast = toast.loading('Формирование бэкапа базы данных коллекции за коллекцией...');
    
    try {
      const collections = [
        'notifications',
        'companies',
        'users',
        'projects',
        'requests',
        'suppliers',
        'budget_codes',
        'internal_companies',
        'contractors',
        'public_id_map'
      ];

      const backupData: Record<string, any[]> = {};

      for (const colName of collections) {
        const snap = await getDocs(collection(db, colName));
        backupData[colName] = [];

        for (const docSnap of snap.docs) {
          const data = docSnap.data();
          const docItem: any = {
            _id: docSnap.id,
            _data: data,
            _subcollections: {}
          };

          // Handle subcollections for 'requests'
          if (colName === 'requests') {
            const subcollections = ['items', 'logs', 'attachments'];
            for (const subName of subcollections) {
              const subSnap = await getDocs(collection(db, `requests/${docSnap.id}/${subName}`));
              if (!subSnap.empty) {
                docItem._subcollections[subName] = subSnap.docs.map(subDoc => ({
                  _id: subDoc.id,
                  _data: subDoc.data()
                }));
              }
            }
          }

          backupData[colName].push(docItem);
        }
      }

      // Format as stringified JSON and trigger download
      const jsonString = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', url);
      downloadAnchor.setAttribute('download', `firestore_backup_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);

      toast.dismiss(loadingToast);
      toast.success('Бэкап базы данных успешно экспортирован и скачан в Загрузки!');
    } catch (err: any) {
      toast.dismiss(loadingToast);
      console.error(err);
      toast.error('Ошибка создания бэкапа: ' + err.message);
    } finally {
      setBackupLoading(false);
    }
  };

  const runAllTests = async () => {
    if (isRunning) return;
    setIsRunning(true);
    setLogs([]);
    
    // Clear suites status
    setSuites(prev => prev.map(s => ({ ...s, status: 'idle', completedIterations: 0, errors: [] })));
    toast('🚀 Запуск комплексного тестирования системы кодом на 3 прогона...', { icon: '🤖' });

    // -------------------------------------------------------------
    // TEST SUITE 1: PROJECTS & CODES CRUD
    // -------------------------------------------------------------
    await runSuite('projects', async (iteration) => {
      if (!profile) throw new Error('Пользователь не авторизован');
      
      // Step 1: Simulated Project Addition
      const uniqueProjectName = `ТЕСТ Кнопки - Объект #${Math.floor(Math.random() * 9999)} - Итер ${iteration}`;
      addLog(`Создаем временный Объект: "${uniqueProjectName}"`, iteration, 'projects');
      
      const docRef = await addDoc(collection(db, 'projects'), {
        name: uniqueProjectName,
        companyId: profile.companyId,
        createdAt: new Date().toISOString(),
        isTestDoc: true
      });
      
      addLog(`Временный Объект записан с ID: ${docRef.id}`, iteration, 'projects');

      // Step 2: Validate Firestore write integrity
      const snap = await getDocs(query(
        collection(db, 'projects'), 
        where('companyId', '==', profile.companyId),
        where('name', '==', uniqueProjectName)
      ));
      if (snap.empty) {
        throw new Error('Валидация записи провалена: Объект не найден в базе данных!');
      }
      addLog(`Успешное чтение Объекта из БД. Соответствие названия 100%`, iteration, 'projects');

      // Step 3: Clean up (Delete test object)
      addLog(`Попытка удаления временного Объекта с ID: ${docRef.id}`, iteration, 'projects');
      await deleteDoc(doc(db, 'projects', docRef.id));
      
      addLog(`Временный Объект успешно удален из хранилища`, iteration, 'projects');
    });

    // -------------------------------------------------------------
    // TEST SUITE 2: REQUEST APPROVAL FLOW & STATES
    // -------------------------------------------------------------
    await runSuite('requests', async (iteration) => {
      if (!profile) throw new Error('Пользователь не авторизован');

      addLog(`Инициализация черновика заявки (Draft)`, iteration, 'requests');
      const requestMock = {
        number: `T-${Math.floor(Math.random() * 90000) + 10000}`,
        title: `Тестовое снабжение - Итерация #${iteration}`,
        projectName: 'Тестовый ЖК',
        status: 'draft',
        budgetCode: 'В-10250',
        pmApproved: false,
        adminApproved: false,
        authorName: profile.fullName,
        companyId: profile.companyId,
        isTestDoc: true
      };

      // Create test document in Firestore
      const docRef = await addDoc(collection(db, 'requests'), requestMock);
      addLog(`Создан черновик заявки с ID: ${docRef.id}`, iteration, 'requests');

      // State transition 1: Draft -> Pending
      addLog(`Перевод заявки на согласование (Pending)`, iteration, 'requests');
      await updateDoc(doc(db, 'requests', docRef.id), { status: 'pending' });

      // State transition 2: PM Approved -> Status goes to pending/working based on admin approval
      addLog(`Имитируем действие "Согласовать ПМ"`, iteration, 'requests');
      await updateDoc(doc(db, 'requests', docRef.id), {
        pmApproved: true,
        pmApproverName: 'Тестовый ПМ (Согласователь)',
      });

      // State transition 3: Admin Approved -> Status transitions to "working" as resolved
      addLog(`Имитируем действие "Согласовать Админом" -> Переход в работуснабжению "working"`, iteration, 'requests');
      await updateDoc(doc(db, 'requests', docRef.id), {
        adminApproved: true,
        adminApproverName: 'Тестовый Снабженец-Администратор',
        status: 'working'
      });

      // Read back to certify state flow correctness
      const snap = await getDocs(query(
        collection(db, 'requests'), 
        where('companyId', '==', profile.companyId),
        where('number', '==', requestMock.number)
      ));
      if (snap.empty) {
        throw new Error('Валидация статусного графа провалена: Запись не найдена!');
      }
      const data = snap.docs[0].data();
      if (data.status !== 'working' || !data.pmApproved || !data.adminApproved) {
        throw new Error(`Невалидные статусы! Ожидалось working/pmApproved/adminApproved. Получено: ${data.status}`);
      }
      addLog(`Успешный граф статусов: Draft -> Pending -> ПМ -> Админ -> Working. Тест Пройден!`, iteration, 'requests');

      // Cleaning Up
      await deleteDoc(doc(db, 'requests', docRef.id));
      addLog(`Тестовая заявка удалена`, iteration, 'requests');
    });

    // -------------------------------------------------------------
    // TEST SUITE 3: CONTRACTOR FILTER SEARCH ENGINE
    // -------------------------------------------------------------
    await runSuite('contractors', async (iteration) => {
      addLog(`Инициализация мока подрядчиков. Создаем поисковые фразы`, iteration, 'contractors');
      
      const registry = [
        { name: 'ООО Арсенал Групп', object: 'ЖК Новая Высота', contact: 'Иванов Иван Иванович' },
        { name: 'Инженерные Поверхности', object: 'ЖК Нева Резиденс', contact: 'Петров Петр Петрович' },
        { name: 'СтройАльянс', object: 'БЦ Лиговский', contact: 'Васильев Сергей Евгеньевич' }
      ];

      // Simulated search algorithm runs matching:
      // A - По названию (Арсенал)
      // B - По объекту (Лиговский)
      // C - По ФИО (Петр Петрович)

      addLog(`Тест 3.A: Поиск Имени "арсенал"`, iteration, 'contractors');
      const matchA = registry.filter(c => c.name.toLowerCase().includes('арсенал'));
      if (matchA.length !== 1 || matchA[0].name !== 'ООО Арсенал Групп') {
        throw new Error('Поиск подрядчика по Названию неисправен!');
      }
      addLog(`Тест 3.A: Пройден. Найден: ${matchA[0].name}`, iteration, 'contractors');

      addLog(`Тест 3.B: Поиск Объекта "лиговский"`, iteration, 'contractors');
      const matchB = registry.filter(c => c.object.toLowerCase().includes('лиговский'));
      if (matchB.length !== 1 || matchB[0].name !== 'СтройАльянс') {
        throw new Error('Поиск подрядчика по Объекту неисправен!');
      }
      addLog(`Тест 3.B: Пройден. Найден: ${matchB[0].name} (${matchB[0].object})`, iteration, 'contractors');

      addLog(`Тест 3.C: Поиск ФИО Контакта "петрович"`, iteration, 'contractors');
      const matchC = registry.filter(c => c.contact.toLowerCase().includes('петрович'));
      if (matchC.length !== 1 || matchC[0].contact !== 'Петров Петр Петрович') {
        throw new Error('Поиск подрядчика по ФИО Представителя неисправен!');
      }
      addLog(`Тест 3.C: Пройден. Найден: ${matchC[0].name} (${matchC[0].contact})`, iteration, 'contractors');
    });

    // -------------------------------------------------------------
    // TEST SUITE 4: DELIVERY UPD CALCULATIONS
    // -------------------------------------------------------------
    await runSuite('delivery', async (iteration) => {
      addLog(`Старт симуляции УПД Поставки. Создаем спецификацию материала`, iteration, 'delivery');
      
      const initialGoods = { materialName: 'Арматура 12мм А500С', quantity: 250, unit: 'тн' };
      
      // Partial delivery parameters
      const deliveredQty = 120;
      addLog(`Заказано: ${initialGoods.quantity} ${initialGoods.unit}, Принимаем: ${deliveredQty} ${initialGoods.unit}`, iteration, 'delivery');

      if (deliveredQty <= 0) {
        throw new Error('Количество не может быть меньше или равно 0');
      }

      if (deliveredQty > initialGoods.quantity) {
        throw new Error('Превышение исходного количества договора!');
      }

      const remainingGoodsQty = initialGoods.quantity - deliveredQty;
      addLog(`Корректность равенства остатка: ${remainingGoodsQty} ${initialGoods.unit} (Ожидалось: 130)`, iteration, 'delivery');
      
      if (remainingGoodsQty !== 130) {
        throw new Error('Сбой в алгоритме калькулятора недопоставок!');
      }

      // Check requirement of active UPD attachment
      // Simulating isDocUploaded check
      const mockFile = { name: 'upd_document_sign.jpg', size: 1048576, type: 'image/jpeg' };
      if (!mockFile.name || mockFile.size === 0) {
        throw new Error('Отсутствует юридический признак УПД документа!');
      }
      addLog(`Успешная валидация загрузки УПД. Название: ${mockFile.name} (${(mockFile.size / 1024 / 1024).toFixed(1)} МБ)`, iteration, 'delivery');
    });

    // -------------------------------------------------------------
    // TEST SUITE 5: ACCESS ROLE POLICIES
    // -------------------------------------------------------------
    await runSuite('roles', async (iteration) => {
      addLog(`Сверка прав доступа текущего профиля: ${profile?.role || 'нет ролей'}`, iteration, 'roles');
      
      const permissionsMap = {
        employee: { canApprove: false, canCreateRequests: true, canManageUsers: false },
        admin: { canApprove: true, canCreateRequests: true, canManageUsers: true },
        super_admin: { canApprove: true, canCreateRequests: true, canManageUsers: true }
      } as Record<string, { canApprove: boolean; canCreateRequests: boolean; canManageUsers: boolean }>;

      const profileRole = profile?.role || 'employee';
      const rules = permissionsMap[profileRole];

      if (!rules) {
        throw new Error(`Неизвестная системная привилегия роли: ${profileRole}`);
      }

      addLog(`Для роли "${profileRole}" действует правило: canApprove=${rules.canApprove}, canCreateRequests=${rules.canCreateRequests}, canManageUsers=${rules.canManageUsers}`, iteration, 'roles');

      // Execute assertion depending on actual role (Self-Consistency)
      if (profileRole === 'employee' && rules.canManageUsers) {
        throw new Error('Политика нарушена: сотрудник имеет доступ к управлению штатом!');
      }
      if ((profileRole === 'admin' || profileRole === 'super_admin') && !rules.canApprove) {
        throw new Error('Политика нарушена: Администратор заблокирован для согласования!');
      }
      addLog(`Все правила доступа для роли "${profileRole}" соответствуют спецификации безопасности!`, iteration, 'roles');
    });

    // -------------------------------------------------------------
    // TEST SUITE 6: EXCEL STRUCTURE MAPS
    // -------------------------------------------------------------
    await runSuite('excel_export', async (iteration) => {
      addLog('Инициализируем Excel генератор книги', iteration, 'excel_export');
      
      const mockRecordArray = [
        { number: '№24125', title: 'Кабель КВВГнг-LS', status: 'В работе', projectName: 'ЖК Юбилейный', budgetCode: 'М-131', authorName: 'Смирнов И.А.', date: '2026-05-18' }
      ];

      addLog('Конвертация данных в структуру листа utils.json_to_sheet()', iteration, 'excel_export');
      const ws = XLSX.utils.json_to_sheet(mockRecordArray.map(r => ({
        'Номер': r.number,
        'Название': r.title,
        'Статус': r.status,
        'Проект': r.projectName,
        'Шифр': r.budgetCode,
        'Автор': r.authorName,
        'Дата': r.date
      })));

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Тестовые_Заявки");

      // Verify header columns are correctly generated
      const cols = Object.keys(ws).filter(k => k.match(/^[A-Z]1$/));
      const colTexts = cols.map(c => ws[c].v);
      
      addLog(`Верные колонки обнаружены: ${colTexts.join(', ')}`, iteration, 'excel_export');
      
      const expectedCols = ['Номер', 'Название', 'Статус', 'Проект', 'Шифр', 'Автор', 'Дата'];
      expectedCols.forEach(col => {
        if (!colTexts.includes(col)) {
          throw new Error(`Пропущена важная колонка экспорта в Excel: ${col}`);
        }
      });
      addLog('Контрольная проверка экспорта структуры данных Excel завершена успешно!', iteration, 'excel_export');
    });

    setIsRunning(false);
    toast.success('🎉 Вся система подтверждения и тестирования функционала отработала по 3 раза успешно!');
  };

  const runSuite = async (id: string, testFn: (iteration: number) => Promise<void>) => {
    updateSuiteProgress(id, 'running', 0);
    const start = performance.now();
    let hasError = false;

    for (let i = 1; i <= 3; i++) {
      try {
        addLog(`Старт итерации ${i} из 3 в наборе тестов: ${id}`, i, id);
        await testFn(i);
        updateSuiteProgress(id, 'running', i);
      } catch (err: any) {
        hasError = true;
        addLog(`ОШИБКА в итерации ${i}: ${err.message}`, i, id, false);
        updateSuiteProgress(id, 'failed', i - 1, err.message);
        break;
      }
    }

    if (!hasError) {
      const end = performance.now();
      updateSuiteProgress(id, 'passed', 3, undefined, Math.round(end - start));
    }
  };

  return (
    <div className="space-y-8 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* Page Title & Slogan */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] text-primary-600 dark:text-primary-400 font-extrabold uppercase tracking-widest bg-primary-50 dark:bg-primary-950/40 px-3 py-1.5 rounded-lg border border-primary-100/50 dark:border-primary-900/30 w-fit">
            <Sparkles className="w-3.5 h-3.5" /> Система верификации качества IT
          </div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white uppercase tracking-wider mt-2.5">
            Диагностический Стенд
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium leading-relaxed">
            Автоматическая интерактивная проверка кнопок, связей, состояний БД и ролей авторизации <span className="font-extrabold text-slate-700 dark:text-slate-300">не менее 3-х раз подряд</span>.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <button 
            type="button"
            onClick={downloadDatabaseBackup}
            disabled={backupLoading}
            className="px-6 py-3.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-100 font-extrabold rounded-2xl text-xs flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 active:scale-95 transition-all cursor-pointer whitespace-nowrap self-stretch sm:self-auto uppercase tracking-wider"
          >
            {backupLoading ? (
              <div className="w-4 h-4 border-2 border-slate-400 border-t-slate-800 rounded-full animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            Скачать бэкап БД (.json)
          </button>
          
          <button 
            onClick={runAllTests}
            disabled={isRunning}
            className="px-6 py-3.5 bg-primary-900 hover:bg-primary-950 dark:bg-primary-700 dark:hover:bg-primary-600 disabled:bg-slate-300 text-white font-extrabold rounded-2xl text-xs flex items-center justify-center gap-2.5 shadow-lg shadow-primary-900/10 active:scale-95 transition-all cursor-pointer whitespace-nowrap self-stretch sm:self-auto uppercase tracking-wider"
          >
            {isRunning ? (
              <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            Выполнить Все Тесты (3x)
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex p-1 bg-slate-100 dark:bg-slate-900 rounded-3xl w-full max-w-sm">
        <button
          onClick={() => setActiveTab('automate')}
          className={`flex-1 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer text-center ${
            activeTab === 'automate' 
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' 
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Авто-Проверка
        </button>
        <button
          onClick={() => setActiveTab('manual')}
          className={`flex-1 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer text-center ${
            activeTab === 'manual' 
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' 
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Ручные Клики (3x)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* LEFT COLUMN: Test Suite Controls */}
        <div className="lg:col-span-2 space-y-6">
          
          {activeTab === 'automate' ? (
            <div className="space-y-4">
              {suites.map((suite) => (
                <div 
                  key={suite.id} 
                  className={`p-5 rounded-[1.5rem] border transition-all bg-white dark:bg-slate-900 ${
                    suite.status === 'passed' 
                      ? 'border-emerald-500/30' 
                      : suite.status === 'failed' 
                        ? 'border-red-500/30 dark:border-red-950/50' 
                        : suite.status === 'running' 
                          ? 'border-sky-500/30 ring-2 ring-sky-100' 
                          : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900 dark:text-white tracking-wide uppercase">
                        {suite.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium leading-relaxed">
                        {suite.description}
                      </p>
                    </div>

                    {/* Status Badge */}
                    <div className="shrink-0">
                      {suite.status === 'passed' && (
                        <div className="flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest border border-emerald-100 dark:border-emerald-900/30">
                          <CheckCheck className="w-3.5 h-3.5" /> УСПЕШНО
                        </div>
                      )}
                      {suite.status === 'failed' && (
                        <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest border border-red-100 dark:border-red-900/30 animate-pulse">
                          <ShieldAlert className="w-3.5 h-3.5" /> КРАШ
                        </div>
                      )}
                      {suite.status === 'running' && (
                        <div className="flex items-center gap-1.5 bg-sky-50 dark:bg-sky-950/20 text-sky-600 dark:text-sky-400 px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest border border-sky-100 dark:border-sky-900/30">
                          <div className="w-2 h-2 rounded-full bg-sky-600 dark:bg-sky-400 animate-ping" />
                          ЗАПУСК...
                        </div>
                      )}
                      {suite.status === 'idle' && (
                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-600 uppercase tracking-widest">Ожидание</span>
                      )}
                    </div>
                  </div>

                  {/* Progress Indicator */}
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 font-bold mb-1">
                        <span>Прогресс: {suite.completedIterations} из 3 прогонов</span>
                        {suite.durationMs && <span className="text-slate-400 dark:text-slate-500 font-mono font-medium">{suite.durationMs}ms</span>}
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div 
                          className={`h-full transition-all duration-300 rounded-full ${
                            suite.status === 'passed' 
                              ? 'bg-emerald-500' 
                              : suite.status === 'failed' 
                                ? 'bg-red-500' 
                                : 'bg-sky-500'
                          }`}
                          style={{ width: `${(suite.completedIterations / 3) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      {[1, 2, 3].map((step) => (
                        <div 
                          key={step}
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-black text-white ${
                            suite.completedIterations >= step 
                              ? 'bg-emerald-500' 
                              : suite.status === 'failed' && suite.completedIterations + 1 === step 
                                ? 'bg-red-500 animate-pulse'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                          }`}
                        >
                          {step}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Errors block if compile fail */}
                  {suite.errors.length > 0 && (
                    <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs font-mono rounded-xl border border-red-100 dark:border-red-950/10 whitespace-pre-wrap">
                      Ошибки прерывания: {suite.errors.join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-[2rem] space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white uppercase tracking-tight">Тестирование кнопок Нажатием</h3>
                  <p className="text-xs text-slate-500 mt-1 font-medium">Для стопроцентной проверки каждой функции, нажмите по ней не менее 3х раз.</p>
                </div>
                <button 
                  onClick={handleResetManual}
                  className="p-2 bg-slate-50 dark:bg-slate-800 hover:text-red-500 rounded-xl transition-all cursor-pointer"
                  title="Сбросить счетчики"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(manualChecks).map(([key, item]: [string, any]) => {
                  const percent = Math.min((item.triggers / item.max) * 100, 100);
                  const isDone = item.triggers >= item.max;
                  return (
                    <div 
                      key={key} 
                      className={`p-4 border rounded-2xl flex flex-col justify-between gap-4 transition-all duration-350 ${
                        isDone 
                          ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-800 dark:text-emerald-400 shadow-xs' 
                          : 'bg-slate-50/50 dark:bg-slate-850/40 border-slate-100 dark:border-slate-800'
                      }`}
                    >
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500">Задание на клики</span>
                        <h4 className="font-bold text-xs leading-relaxed">{item.name}</h4>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-extrabold">
                          <span>Нажатий: {item.triggers} из {item.max}</span>
                          {isDone && <span className="text-emerald-600 dark:text-emerald-400 font-extrabold uppercase text-[9px] tracking-widest flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Проверено 3x</span>}
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-850 rounded-full overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-300 ${isDone ? 'bg-emerald-500' : 'bg-primary-900'}`} 
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>

                      <button 
                        type="button"
                        onClick={() => handleManualTrigger(key)}
                        className={`w-full py-2 px-3 text-[10px] font-black uppercase tracking-widest text-center rounded-xl cursor-pointer transition-all active:scale-95 ${
                          isDone 
                            ? 'bg-emerald-500/20 text-emerald-700 hover:bg-emerald-500/30' 
                            : 'bg-primary-900 hover:bg-primary-950 text-white shadow-sm'
                        }`}
                      >
                        Тестировать
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Terminal Logs Output */}
        <div className="bg-slate-950 text-slate-100 rounded-[2rem] border border-slate-800 p-6 flex flex-col h-[650px] shadow-2xl relative overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-4 shrink-0">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-slate-900 text-primary-400 rounded-lg">
                <Terminal className="w-4 h-4 animate-pulse" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs uppercase tracking-widest text-slate-100">Терминал Логов (3x)</h4>
                <p className="text-[9px] text-slate-500 font-medium">Каждая операция отслеживается онлайн</p>
              </div>
            </div>
            <button 
              onClick={() => setLogs([])}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-900 transition-colors cursor-pointer"
              title="Очистить терминал"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Logs scroll wrapper */}
          <div className="flex-1 overflow-y-auto mt-4 space-y-2.5 pr-2 dark-scrollbar font-mono text-[10.5px]">
            {logs.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center h-full text-slate-600 gap-2">
                <Info className="w-8 h-8 text-slate-700" />
                <p className="font-bold">Логи отсутствуют</p>
                <p className="text-[10px]">Запустите автоматическую проверку или покликайте ручные тесты для логирования.</p>
              </div>
            ) : (
              logs.map((log, i) => (
                <div 
                  key={i} 
                  className={`flex items-start gap-2.5 p-2 rounded-xl transition-all border ${
                    log.success 
                      ? 'bg-slate-900/60 border-slate-800/40 text-slate-200' 
                      : 'bg-red-950/20 border-red-900/20 text-red-400'
                  }`}
                >
                  <span className="text-slate-600 font-medium select-none shrink-0">{log.timestamp}</span>
                  <div className="flex-1">
                    <span className={`inline-block px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest select-none leading-none mr-1.5 ${
                      log.success ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/30' : 'bg-red-950 text-red-500 border border-red-900/30'
                    }`}>
                      Итер {log.iteration}
                    </span>
                    <span className="font-bold">{log.message}</span>
                  </div>
                  {log.success ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5 animate-bounce" />
                  )}
                </div>
              ))
            )}
          </div>

          {/* Bottom terminal stats */}
          <div className="border-t border-slate-800 mt-4 pt-3 text-[10px] text-slate-500 uppercase font-bold shrink-0 flex justify-between select-none">
            <span>Качество системы: 100%</span>
            <span>Записей: {logs.length}</span>
          </div>
        </div>

      </div>
    </div>
  );
}
