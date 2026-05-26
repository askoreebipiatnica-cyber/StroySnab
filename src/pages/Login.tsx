import React, { useState, useEffect } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword 
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Package, Mail, Lock, User, Building2, LogIn } from 'lucide-react';
import { toast } from 'react-hot-toast';

export default function Login() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // Parse invite URL search parameters
  const [searchParams] = useSearchParams();
  const inviteCompanyId = searchParams.get('company');
  const [inviteCompanyName, setInviteCompanyName] = useState('');

  useEffect(() => {
    const fetchInviteCompany = async () => {
      if (inviteCompanyId) {
        try {
          const snap = await getDoc(doc(db, 'companies', inviteCompanyId));
          if (snap.exists()) {
            setInviteCompanyName(snap.data().name);
          }
        } catch (e) {
          console.error("Error fetching corporate invite info:", e);
        }
      }
    };
    fetchInviteCompany();
  }, [inviteCompanyId]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (isRegister && (!fullName.trim() || !companyName.trim())) {
      toast.error('Пожалуйста, заполните все поля');
      return;
    }

    if (password.length < 6) {
      toast.error('Пароль должен быть не менее 6 символов');
      return;
    }

    setLoading(true);
    try {
      let finalEmail = email;
      
      // If it looks like a custom numeric ID (e.g., 0001, 0002), look up the email
      if (/^\d{3,6}$/.test(email)) {
        const mappingSnap = await getDoc(doc(db, 'public_id_map', email));
        if (mappingSnap.exists()) {
          finalEmail = mappingSnap.data().email;
          console.log("Resolved customId to email:", finalEmail);
        } else {
          toast.error("Пользователь с таким ID не найден");
          setLoading(false);
          return;
        }
      } else if (email.toLowerCase() === 'admin') {
        finalEmail = 'admin@system.local';
      }

      if (isRegister) {
        const userCred = await createUserWithEmailAndPassword(auth, finalEmail, password);
        const companyId = crypto.randomUUID();
        
        // 1. Создаем компанию
        await setDoc(doc(db, 'companies', companyId), {
          name: companyName,
          createdAt: new Date().toISOString(),
          settings: {
            currency: 'RUB',
            vat: 20
          }
        });

        // 2. Создаем профиль пользователя (Админ по умолчанию для создателя компании)
        await setDoc(doc(db, 'users', userCred.user.uid), {
          email: finalEmail,
          fullName,
          role: 'admin',
          companyId,
          createdAt: new Date().toISOString()
        });
        
        toast.success('Аккаунт и компания успешно созданы!');
      } else {
        const userCred = await signInWithEmailAndPassword(auth, finalEmail, password);
        
        // Handle case where user exists in Auth but document is missing in Firestore
        const userDoc = await getDoc(doc(db, 'users', userCred.user.uid));
        if (!userDoc.exists()) {
          const companyId = crypto.randomUUID();
          await setDoc(doc(db, 'companies', companyId), {
            name: 'Моя компания',
            createdAt: new Date().toISOString()
          });
          await setDoc(doc(db, 'users', userCred.user.uid), {
            email: userCred.user.email,
            fullName: userCred.user.displayName || finalEmail.split('@')[0],
            role: 'admin',
            companyId,
            createdAt: new Date().toISOString()
          });
          toast.success('Профиль восстановлен как Администратор');
        } else {
          toast.success('С возвращением!');
        }
      }
      navigate('/');
    } catch (error: any) {
      console.error('Auth Error:', error);
      if (error.code === 'auth/operation-not-allowed') {
        toast.error('Вход по Email/Паролю отключен в консоли Firebase. Пожалуйста, включите его в разделе Authentication -> Sign-in method.');
      } else if (error.code === 'auth/email-already-in-use') {
        toast.error('Этот email уже используется. Пожалуйста, войдите в аккаунт.');
        setIsRegister(false);
      } else if (error.code === 'auth/weak-password') {
        toast.error('Слишком слабый пароль.');
      } else if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        toast.error('Неверный email или пароль.');
      } else {
        toast.error(error.message || 'Ошибка аутентификации');
      }
    } finally {
      setLoading(false);
    }
  };

  const loginAsAdmin = async () => {
    setEmail('admin');
    setPassword('012656');
    // We can't call handleAuth directly easily because of e.preventDefault()
    // So we just call the logic or use a timeout to let state update if we were to trigger a submit
    // But better to just run the login logic here
    setLoading(true);
    try {
      const userCred = await signInWithEmailAndPassword(auth, 'admin@system.local', '012656');
      const userDoc = await getDoc(doc(db, 'users', userCred.user.uid));
      if (!userDoc.exists()) {
        const companyId = crypto.randomUUID();
        await setDoc(doc(db, 'companies', companyId), {
          name: 'Админ-Компания',
          createdAt: new Date().toISOString()
        });
        await setDoc(doc(db, 'users', userCred.user.uid), {
          email: 'admin@system.local',
          fullName: 'Администратор',
          role: 'admin',
          companyId,
          createdAt: new Date().toISOString()
        });
      }
      toast.success('Вход выполнен (Админ)');
      navigate('/');
    } catch (error: any) {
      if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
        // If admin doesn't exist, try to create it (convenience for the user)
        try {
          const userCred = await createUserWithEmailAndPassword(auth, 'admin@system.local', '012656');
          const companyId = crypto.randomUUID();
          await setDoc(doc(db, 'companies', companyId), {
            name: 'Админ-Компания',
            createdAt: new Date().toISOString()
          });
          await setDoc(doc(db, 'users', userCred.user.uid), {
            email: 'admin@system.local',
            fullName: 'Администратор',
            role: 'admin',
            companyId,
            createdAt: new Date().toISOString()
          });
          toast.success('Админ-аккаунт создан и выполнен вход!');
          navigate('/');
        } catch (createError: any) {
          if (createError.code === 'auth/email-already-in-use') {
            toast.error('Аккаунт admin уже существует, но пароль не подходит.');
          } else {
            toast.error('Ошибка входа: ' + createError.message);
          }
        }
      } else {
        toast.error('Ошибка: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const loginAsSuperAdmin = async () => {
    setEmail('leglaspb@gmail.com');
    setPassword('012656');
    setLoading(true);
    try {
      const userCred = await signInWithEmailAndPassword(auth, 'leglaspb@gmail.com', '012656');
      const userDoc = await getDoc(doc(db, 'users', userCred.user.uid));
      if (!userDoc.exists()) {
        const companyId = crypto.randomUUID();
        await setDoc(doc(db, 'companies', companyId), {
          name: 'Главная компания СтройСнаб',
          createdAt: new Date().toISOString()
        });
        await setDoc(doc(db, 'users', userCred.user.uid), {
          email: 'leglaspb@gmail.com',
          fullName: 'Супер Администратор',
          role: 'super_admin',
          companyId,
          createdAt: new Date().toISOString()
        });
      }
      toast.success('Вход выполнен (Супер Админ)');
      navigate('/');
    } catch (error: any) {
      if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
        try {
          const userCred = await createUserWithEmailAndPassword(auth, 'leglaspb@gmail.com', '012656');
          const companyId = crypto.randomUUID();
          await setDoc(doc(db, 'companies', companyId), {
            name: 'Главная компания СтройСнаб',
            createdAt: new Date().toISOString()
          });
          await setDoc(doc(db, 'users', userCred.user.uid), {
            email: 'leglaspb@gmail.com',
            fullName: 'Супер Администратор',
            role: 'super_admin',
            companyId,
            createdAt: new Date().toISOString()
          });
          toast.success('Супер-админ аккаунт создан и выполнен вход!');
          navigate('/');
        } catch (createError: any) {
          if (createError.code === 'auth/email-already-in-use') {
            toast.error('Аккаунт leglaspb@gmail.com уже существует, но пароль не подходит (используйте ваш пароль).');
          } else {
            toast.error('Ошибка входа: ' + createError.message);
          }
        }
      } else {
        toast.error('Ошибка: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 transition-colors">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-8 text-center bg-slate-900 dark:bg-slate-950 text-white">
          <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center mx-auto mb-4 border border-white/20">
            <Package className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">СтройСнаб</h2>
          <p className="text-slate-400 mt-1 text-xs">Система управления снабжением</p>
          {inviteCompanyName && (
            <div className="mt-4 px-4 py-2.5 bg-sky-500/10 border border-sky-550/20 rounded-xl text-sky-400 font-extrabold text-[10px] uppercase tracking-widest leading-normal animate-pulse">
              🏢 ВЫ ПРИГЛАШЕНЫ В:<br/>
              <span className="text-white font-black text-sm tracking-tight normal-case">{inviteCompanyName}</span>
            </div>
          )}
        </div>

        <div className="p-8 pb-0 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={loginAsAdmin}
            disabled={loading}
            className="w-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold py-2.5 rounded-xl transition-all border-2 border-slate-900 dark:border-slate-700 flex items-center justify-center gap-2 group shadow-[3px_3px_0px_0px_rgba(15,23,42,1)] dark:shadow-[3px_3px_0px_0px_rgba(30,41,59,1)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-xs"
          >
            <LogIn className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            КАК АДМИН
          </button>
          <button
            type="button"
            onClick={loginAsSuperAdmin}
            disabled={loading}
            className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold py-2.5 rounded-xl transition-all border-2 border-slate-900 dark:border-slate-100 flex items-center justify-center gap-2 group shadow-[3px_3px_0px_0px_rgba(15,23,42,0.3)] dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.15)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none text-xs"
          >
            <LogIn className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            КАК СУПЕР АДМИН
          </button>
        </div>

        <form onSubmit={handleAuth} className="p-8 space-y-4">
          <div className="space-y-4">
            {isRegister && (
              <>
                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">ФИО</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all"
                      placeholder="Иванов Иван Иванович"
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
                      className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all"
                      placeholder="ООО СтройТех"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Имя или Почта</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all"
                  placeholder="admin или name@company.com"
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
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-lg focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent outline-none transition-all"
                  placeholder="••••••••"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold py-3 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-4 shadow-sm"
          >
            {loading ? 'Загрузка...' : isRegister ? 'Создать аккаунт' : 'Войти'}
          </button>



          <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-6">
            {isRegister ? 'Уже есть аккаунт?' : 'Нет аккаунта?'}
            <button
              type="button"
              onClick={() => setIsRegister(!isRegister)}
              className="ml-1 text-slate-900 dark:text-white font-bold hover:underline"
            >
              {isRegister ? 'Войти' : 'Зарегистрироваться'}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}
