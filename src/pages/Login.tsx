import React, { useState, useEffect } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword 
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Package, Mail, Lock, User, Building2, Copy, Check, Inbox } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { generateSecureNumericId, generateSecurePassword } from '../lib/utils';
import ThemeSwitcher from '../components/ThemeSwitcher';
import ThemeBackdrop from '../components/shells/ThemeBackdrop';
import { useTheme } from '../context/ThemeContext';

interface RegisteredCreds {
  id: string;
  pass: string;
  email: string;
  company: string;
  fullName: string;
}

export default function Login() {
  const { uiTheme, isDark } = useTheme();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [creds, setCreds] = useState<RegisteredCreds | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const navigate = useNavigate();

  // Parse invite URL search parameters
  const [searchParams] = useSearchParams();
  const inviteCompanyId = searchParams.get('company');
  const [inviteCompanyName, setInviteCompanyName] = useState('');

  useEffect(() => {
    const fetchInviteCompany = async () => {
      if (inviteCompanyId && /^[a-zA-Z0-9_-]{3,128}$/.test(inviteCompanyId)) {
        try {
          const snap = await getDoc(doc(db, 'companies', inviteCompanyId));
          if (snap.exists()) {
            setInviteCompanyName(snap.data().name);
          }
        } catch {
          // Ignore when unauthenticated or company does not exist
        }
      }
    };
    fetchInviteCompany();
  }, [inviteCompanyId]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (isRegister) {
      if (!fullName.trim() || !companyName.trim() || !email.trim()) {
        toast.error('Пожалуйста, заполните все поля');
        return;
      }
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(email.trim())) {
        toast.error('Введите корректный рабочий Email адрес');
        return;
      }
    } else {
      if (!email.trim() || !password.trim()) {
        toast.error('Введите ID или почту, а также пароль');
        return;
      }
    }

    setLoading(true);
    try {
      let finalEmail = email.trim();

      // If it looks like a custom numeric ID (e.g., 0001, 1001), look up the email
      if (/^\d{3,6}$/.test(finalEmail)) {
        const mappingSnap = await getDoc(doc(db, 'public_id_map', finalEmail));
        if (mappingSnap.exists()) {
          finalEmail = mappingSnap.data().email;
        } else {
          toast.error('Пользователь с таким ID не найден');
          setLoading(false);
          return;
        }
      }

      if (isRegister) {
        // Generate CSPRNG unique numeric ID
        let generatedId = '';
        let isIdUnique = false;
        let attempts = 0;
        while (!isIdUnique && attempts < 10) {
          const testId = generateSecureNumericId(4);
          const mappingSnap = await getDoc(doc(db, 'public_id_map', testId));
          if (!mappingSnap.exists()) {
            generatedId = testId;
            isIdUnique = true;
          }
          attempts++;
        }
        if (!generatedId) {
          generatedId = generateSecureNumericId(5);
        }

        // Generate cryptographically strong 12-character one-time password
        const generatedPassword = generateSecurePassword(12);

        // Create corporate user in Auth
        const userCred = await createUserWithEmailAndPassword(auth, finalEmail, generatedPassword);
        const companyId = crypto.randomUUID();
        const nowIso = new Date().toISOString();

        // 1. Создаём компанию с привязкой к владельцу
        await setDoc(doc(db, 'companies', companyId), {
          id: companyId,
          name: companyName.trim(),
          ownerId: userCred.user.uid,
          createdAt: nowIso,
          settings: {
            currency: 'RUB',
            vat: 20,
          },
        });

        // 2. Создаём профиль администратора только своей компании (без сохранения пароля в БД)
        await setDoc(doc(db, 'users', userCred.user.uid), {
          email: finalEmail,
          fullName: fullName.trim(),
          role: 'admin',
          isApprover: true,
          companyId,
          customId: generatedId,
          createdAt: nowIso,
        });

        // 3. Создаём связку ID для входа с привязкой к компании
        await setDoc(doc(db, 'public_id_map', generatedId), {
          email: finalEmail,
          companyId,
          updatedAt: nowIso,
        });

        setCreds({
          id: generatedId,
          pass: generatedPassword,
          email: finalEmail,
          company: companyName.trim(),
          fullName: fullName.trim(),
        });

        toast.success('Компания и администратор успешно зарегистрированы!');
      } else {
        await signInWithEmailAndPassword(auth, finalEmail, password);

        // Handle case where user exists in Auth but document is missing in Firestore
        const userDoc = await getDoc(doc(db, 'users', auth.currentUser?.uid || ''));
        if (!userDoc.exists() && auth.currentUser) {
          const companyId = crypto.randomUUID();
          const nowIso = new Date().toISOString();
          await setDoc(doc(db, 'companies', companyId), {
            id: companyId,
            name: 'Моя компания',
            ownerId: auth.currentUser.uid,
            createdAt: nowIso,
            settings: {
              currency: 'RUB',
              vat: 20,
            },
          });
          await setDoc(doc(db, 'users', auth.currentUser.uid), {
            email: auth.currentUser.email,
            fullName: auth.currentUser.displayName || finalEmail.split('@')[0],
            role: 'admin',
            isApprover: true,
            companyId,
            createdAt: nowIso,
          });
        }
        toast.success('С возвращением!');
        navigate('/');
      }
    } catch (error: any) {
      console.error('Auth Error:', error?.code || 'unknown');
      if (error.code === 'auth/operation-not-allowed') {
        toast.error('Вход по Email/Паролю отключен в консоли Firebase.');
      } else if (error.code === 'auth/email-already-in-use') {
        toast.error('Аккаунт с этой почтой уже зарегистрирован.');
        setIsRegister(false);
      } else if (error.code === 'auth/weak-password') {
        toast.error('Слишком слабый автоматический пароль.');
      } else if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        toast.error('Неверный ID/Email или пароль.');
      } else {
        toast.error('Ошибка аутентификации. Проверьте данные и попробуйте снова.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, type: 'id' | 'pass') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'id') {
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 2000);
      } else {
        setCopiedPass(true);
        setTimeout(() => setCopiedPass(false), 2000);
      }
      toast.success('Скопировано в буфер!');
    } catch {
      toast.error('Не удалось скопировать. Выделите текст вручную.');
    }
  };

  const handleQuickLogin = async () => {
    if (!creds) return;
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, creds.email, creds.pass);
      const companyTitle = creds.company;
      setCreds(null);
      toast.success(`Добро пожаловать в систему компании "${companyTitle}"!`);
      navigate('/');
    } catch (err: any) {
      toast.error('Ошибка автоматического входа: ' + (err?.message || 'попробуйте войти вручную'));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen theme-canvas flex flex-col items-center justify-center p-6 font-sans relative overflow-hidden">
      <ThemeBackdrop uiTheme={uiTheme} isDark={isDark} />

      <div className="fixed top-4 right-4 z-30">
        <ThemeSwitcher />
      </div>

      <div className="relative z-10 w-full max-w-md theme-card border overflow-hidden transition-all duration-300 backdrop-blur-xl">
        <div className="theme-site-accent-bar" aria-hidden="true" />
        {/* Header Block */}
        <div className="p-8 text-center theme-login-header">
          <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center mx-auto mb-4 border border-white/20">
            <Package className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Снаб-Эксперт</h2>
          <p className="text-[var(--ui-login-header-sub)] mt-1 text-xs">Система управления снабжением</p>
          {inviteCompanyName && (
            <div className="mt-4 px-4 py-2 bg-sky-500/10 border border-sky-500/20 rounded-xl text-sky-400 font-extrabold text-[10px] uppercase tracking-widest leading-normal animate-pulse">
              🏢 ВЫ ПРИГЛАШЕНЫ В:<br/>
              <span className="text-white font-black text-sm tracking-tight normal-case">{inviteCompanyName}</span>
            </div>
          )}
        </div>

        {creds ? (
          /* One-Time Credentials Screen */
          <div className="p-8 space-y-6 animate-fade-in">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-green-500/10 dark:bg-green-500/20 rounded-full flex items-center justify-center mx-auto text-green-600 dark:text-green-400 border border-green-500/20">
                <Inbox className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Компания зарегистрирована!</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 px-2 leading-relaxed font-sans">
                Сохраните учётные реквизиты администратора компании для <strong className="text-slate-700 dark:text-slate-300">{creds.email}</strong>. Пароль показывается <strong>один раз</strong> и не сохраняется в базе данных.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-900 rounded-xl p-5 space-y-4 font-sans">
              <div className="text-[10px] tracking-wider uppercase font-black text-slate-400 border-b border-slate-150 dark:border-slate-800 pb-2">
                Учётные данные администратора компании
              </div>
              
              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-xs text-slate-400">Получатель:</div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">{creds.fullName}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Филиал / Компания:</div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">{creds.company}</div>
                </div>

                <div className="pt-2 border-t border-slate-150 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">Ваш ID для входа:</div>
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">{creds.id}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(creds.id, 'id')}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                      title="Копировать ID"
                    >
                      {copiedId ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase tracking-wider">Одноразовый пароль:</div>
                      <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">{creds.pass}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(creds.pass, 'pass')}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                      title="Копировать пароль"
                    >
                      {copiedPass ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleQuickLogin}
                disabled={loading}
                className="w-full theme-btn-primary font-bold py-3 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                {loading ? 'Вход...' : 'Войти в систему'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCreds(null);
                  setIsRegister(false);
                  setEmail('');
                  setPassword('');
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white font-medium py-1 hover:underline"
              >
                Вернуться к форме входа
              </button>
            </div>
          </div>
        ) : (
          /* Form Screen */
          <form onSubmit={handleAuth} className="p-8 space-y-4 font-sans">
            <div className="space-y-4">
              {isRegister ? (
                <>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">ФИО администратора компании</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all text-sm"
                        placeholder="Иванов Иван Иванович"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Рабочий Email</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all text-sm"
                        placeholder="admin@myfirm.ru"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Название компании</label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all text-sm"
                        placeholder="ООО СнабКомплект"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">ID сотрудника или Email</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all text-sm"
                        placeholder="ID (например 1001) или Email"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Пароль</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all text-sm"
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full theme-btn-primary font-bold py-3 disabled:opacity-50 disabled:cursor-not-allowed mt-4 text-sm cursor-pointer"
            >
              {loading ? 'Загрузка...' : isRegister ? 'Зарегистрироваться' : 'Войти'}
            </button>

            <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-6 font-sans">
              {isRegister ? 'Уже зарегистрированы?' : 'Нет зарегистрированной фирмы?'}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setFullName('');
                  setCompanyName('');
                  setEmail('');
                  setPassword('');
                }}
                className="ml-1 text-slate-900 dark:text-white font-bold hover:underline"
              >
                {isRegister ? 'Войти' : 'Зарегистрировать фирму'}
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
