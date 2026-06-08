import React, { useEffect, useState, useRef } from 'react';
import ProjectMap from '../components/ProjectMap';
import { collection, query, where, getDocs, updateDoc, doc, onSnapshot } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { 
  FileText, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Send,
  Smartphone,
  Bot,
  BellRing,
  Trash2,
  HelpCircle,
  RefreshCw,
  UserCheck,
  Sun,
  Cloud,
  CloudSun,
  CloudFog,
  CloudDrizzle,
  CloudRain,
  CloudSnow,
  CloudLightning,
  Wind,
  Thermometer,
  TrendingUp,
  TrendingDown,
  Coins,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  isActionable?: boolean;
  requestId?: string;
  isApprovalText?: boolean;
}

export default function Dashboard() {
  const { profile, selectedCompanyId } = useAuth();
  
  // Stats
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0
  });

  // Telegram States
  const [hasTgToken, setHasTgToken] = useState(false);
  const [botName, setBotName] = useState('SnabDeliveryApproveBot');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Live Simulator Chat States
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'bot',
      text: '👋 *Привет!* Я бот быстрого согласования Снабжения.\n\nДля привязки вашего аккаунта введите команду:\n`/link TG-XXXXXX` (получите секретный код в панели интеграции слева).',
      timestamp: 'Бот • Сейчас'
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Pending Actions in Simulator
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);

  // Weather & Exchange Rates states
  const [selectedProjectForWeather, setSelectedProjectForWeather] = useState<any | null>(null);

  const activeWeatherLoc = selectedProjectForWeather 
    ? { 
        name: selectedProjectForWeather.name, 
        lat: selectedProjectForWeather.lat !== undefined && selectedProjectForWeather.lat !== null 
          ? Number(selectedProjectForWeather.lat) 
          : (selectedProjectForWeather.latitude !== undefined && selectedProjectForWeather.latitude !== null 
              ? Number(selectedProjectForWeather.latitude) 
              : 59.9343),
        lon: selectedProjectForWeather.lng !== undefined && selectedProjectForWeather.lng !== null 
          ? Number(selectedProjectForWeather.lng) 
          : (selectedProjectForWeather.longitude !== undefined && selectedProjectForWeather.longitude !== null 
              ? Number(selectedProjectForWeather.longitude) 
              : 30.3351)
      }
    : { name: 'Санкт-Петербург', lat: 59.9343, lon: 30.3351 };

  const [weather, setWeather] = useState<{ temp: number; wind: number; code: number; isFallback?: boolean } | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [rates, setRates] = useState<{ usd: { value: number; diff: number }; eur: { value: number; diff: number }; isFallback?: boolean } | null>(null);
  const [ratesLoading, setRatesLoading] = useState(false);

  // Fetch Open-Meteo current weather based on coordinates via server proxy
  useEffect(() => {
    let active = true;
    const fetchWeather = async () => {
      setWeatherLoading(true);
      try {
        const res = await fetch(`/api/weather?latitude=${activeWeatherLoc.lat}&longitude=${activeWeatherLoc.lon}`);
        const data = await res.json();
        if (active && data && data.current_weather) {
          setWeather({
            temp: Math.round(data.current_weather.temperature),
            wind: Math.round(data.current_weather.windspeed),
            code: data.current_weather.weathercode,
            isFallback: !!data.isFallback
          });
        }
      } catch (e) {
        console.warn("Failed to fetch weather via proxy, using local fallback:", e);
        // Fallback approximate weather just in case
        if (active) {
          setWeather({
            temp: 18,
            wind: 4,
            code: 1,
            isFallback: true
          });
        }
      } finally {
        if (active) setWeatherLoading(false);
      }
    };
    fetchWeather();
    return () => { active = false; };
  }, [activeWeatherLoc.lat, activeWeatherLoc.lon]);

  // Fetch CBR rates via server proxy
  useEffect(() => {
    let active = true;
    const fetchRates = async () => {
      setRatesLoading(true);
      try {
        const res = await fetch('/api/rates');
        const data = await res.json();
        if (active && data && data.Valute) {
          const usdVal = data.Valute.USD.Value;
          const usdPrev = data.Valute.USD.Previous;
          const eurVal = data.Valute.EUR.Value;
          const eurPrev = data.Valute.EUR.Previous;
          
          setRates({
            usd: { value: usdVal, diff: usdVal - usdPrev },
            eur: { value: eurVal, diff: eurVal - eurPrev },
            isFallback: !!data.isFallback
          });
        }
      } catch (e) {
        console.warn("Failed to fetch CBR rates via proxy, using local fallback:", e);
        // Robust CORS/network offline fallback
        if (active) {
          setRates({
            usd: { value: 92.45, diff: 0.15 },
            eur: { value: 100.12, diff: -0.22 },
            isFallback: true
          });
        }
      } finally {
        if (active) setRatesLoading(false);
      }
    };
    fetchRates();
    return () => { active = false; };
  }, []);

  const getWeatherIconAndText = (code: number) => {
    if (code === 0) return { text: 'Ясно', icon: Sun, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/20' };
    if (code >= 1 && code <= 3) return { text: 'Переменная облачность', icon: CloudSun, color: 'text-sky-500 bg-sky-50 dark:bg-sky-950/20' };
    if (code === 45 || code === 48) return { text: 'Туман', icon: CloudFog, color: 'text-stone-500 bg-stone-50 dark:bg-stone-950/20' };
    if (code >= 51 && code <= 55) return { text: 'Морось', icon: CloudDrizzle, color: 'text-sky-450 bg-sky-50/70 dark:bg-sky-950/10' };
    if (code >= 61 && code <= 65) return { text: 'Дождь', icon: CloudRain, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/20' };
    if (code >= 71 && code <= 75) return { text: 'Снегопад', icon: CloudSnow, color: 'text-slate-400 bg-slate-50 dark:bg-slate-950/20' };
    if (code >= 80 && code <= 82) return { text: 'Ливень', icon: CloudRain, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/30' };
    if (code >= 95) return { text: 'Гроза', icon: CloudLightning, color: 'text-red-500 bg-red-50 dark:bg-red-950/20' };
    return { text: 'Облачно', icon: Cloud, color: 'text-slate-500 bg-slate-50 dark:bg-slate-950/20' };
  };

  // 1. Fetch Stats in real-time
  useEffect(() => {
    if (!profile) return;

    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
    const statsCacheKey = `dashboard_stats_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}`;

    // Load from cache if exists
    const cachedStats = localStorage.getItem(statsCacheKey);
    if (cachedStats) {
      try {
        setStats(JSON.parse(cachedStats));
      } catch (e) {
        console.warn("Error parsing cached stats:", e);
      }
    }

    // Real-time listener for requests to keep stats instant
    const q = isSuperWithAll
      ? query(collection(db, 'requests'))
      : query(collection(db, 'requests'), where('companyId', '==', targetCompId));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let data = snapshot.docs.map(doc => doc.data());
      
      if (profile.role === 'employee') {
        const allowedIds = profile.assignedProjectIds || [];
        data = data.filter(r => allowedIds.includes(r.projectId || ''));
      }
      
      const nextStats = {
        total: data.length,
        pending: data.filter(r => r.status === 'pending').length,
        approved: data.filter(r => ['approved', 'working', 'ordered', 'delivered'].includes(r.status || '')).length,
        rejected: data.filter(r => r.status === 'rejected').length
      };
      setStats(nextStats);
      localStorage.setItem(statsCacheKey, JSON.stringify(nextStats));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'requests');
    });

    return () => unsubscribe();
  }, [profile, selectedCompanyId]);

  // Real-time listener for current projects to render on map
  const [projects, setProjects] = useState<any[]>([]);

  useEffect(() => {
    if (!profile) return;
    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;

    const q = isSuperWithAll
      ? query(collection(db, 'projects'))
      : query(collection(db, 'projects'), where('companyId', '==', targetCompId));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      let list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      // If user is employee, filter by assignedProjectIds
      if (profile.role === 'employee') {
        const allowedIds = profile.assignedProjectIds || [];
        list = list.filter(p => allowedIds.includes(p.id));
      }
      
      setProjects(list);
    }, (error) => {
      console.error("Error fetching projects for dashboard map:", error);
    });

    return () => unsubscribe();
  }, [profile, selectedCompanyId]);

  // 2. Fetch Config settings for Telegram
  useEffect(() => {
    fetch('/api/telegram/config')
      .then(res => res.json())
      .then(data => {
        setHasTgToken(data.hasToken);
        if (data.botName) setBotName(data.botName);
      })
      .catch(err => console.warn("Error fetching TG config:", err));
  }, []);

  // 3. Listen to pending approvals active for the user
  useEffect(() => {
    if (!profile) return;

    const isSuperWithAll = profile.role === 'super_admin' && !selectedCompanyId;
    const targetCompId = (profile.role === 'super_admin' && selectedCompanyId) ? selectedCompanyId : profile.companyId;
    const pendingCacheKey = `dashboard_pending_${isSuperWithAll ? 'all' : targetCompId}_${profile.role}`;

    // Load from cache if exists
    const cachedPending = localStorage.getItem(pendingCacheKey);
    if (cachedPending) {
      try {
        setPendingRequests(JSON.parse(cachedPending));
      } catch (e) {
        console.warn("Error parsing cached pending requests:", e);
      }
    }

    const q = isSuperWithAll
      ? query(collection(db, 'requests'), where('status', '==', 'pending'))
      : query(
          collection(db, 'requests'),
          where('companyId', '==', targetCompId),
          where('status', '==', 'pending')
        );

    const unsubscribe = onSnapshot(q, (snap) => {
      const allPending = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Filter based on user's specific approval rights
      const userCanApprove = allPending.filter((req: any) => {
        const isPM = profile.isApprover || profile.role === 'super_admin';
        const isAdmin = profile.role === 'admin' || profile.role === 'super_admin';

        if (!req.pmApproved && isPM) return true;
        if (req.pmApproved && !req.adminApproved && isAdmin) return true;
        return false;
      });

      setPendingRequests(userCanApprove);
      localStorage.setItem(pendingCacheKey, JSON.stringify(userCanApprove));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'requests');
    });

    return () => unsubscribe();
  }, [profile, selectedCompanyId]);

  // Scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Handle Code Generation
  const handleGenerateCode = async () => {
    if (!profile) return;
    setIsGenerating(true);
    try {
      const code = 'TG-' + Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 mins

      await updateDoc(doc(db, 'users', profile.uid), {
        tgLinkCode: code,
        tgLinkCodeExpires: expiresAt
      });

      setActiveCode(code);
      toast.success('Код привязки сгенерирован и активен 15 минут!');
    } catch (err: any) {
      console.error("Error generating link code:", err);
      toast.error('Не удалось сгенерировать код');
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle Integration Disconnect
  const handleDisconnect = async () => {
    if (!profile) return;
    if (!confirm('Вы действительно хотите отключить Telegram-интеграцию? Уведомления перестанут приходить.')) return;

    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        telegramChatId: null,
        tgLinkCode: null,
        tgLinkCodeExpires: null
      });
      setActiveCode(null);
      toast.success('Telegram успешно отключен.');
    } catch (err: any) {
      console.error("Disconnect error:", err);
      toast.error('Ошибка при отключении');
    }
  };

  // Send message inside Simulator
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    const textToSend = inputText;
    setInputText('');

    // Append User Message
    const userMsgId = 'user-' + Date.now();
    setMessages(prev => [
      ...prev,
      {
        id: userMsgId,
        sender: 'user',
        text: textToSend,
        timestamp: 'Вы • Только что'
      }
    ]);

    // Show Typing Indicator
    setIsTyping(true);

    try {
      const token = await auth.currentUser?.getIdToken();
      // Send to server simulation API representation
      const res = await fetch('/api/telegram/simulate', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          chatId: profile?.telegramChatId || '12345678',
          message: textToSend,
          userName: profile?.fullName || 'User'
        })
      });
      const data = await res.json();

      // Delay slightly for realistic bot typing pacing (650ms)
      setTimeout(() => {
        setIsTyping(false);
        setMessages(prev => [
          ...prev,
          {
            id: 'bot-' + Date.now(),
            sender: 'bot',
            text: data.responseText || '🤖 Извините, произошла непредвиденная ошибка в симуляторе.',
            timestamp: 'Бот • Только что'
          }
        ]);
      }, 650);

    } catch (err) {
      setIsTyping(false);
      toast.error('Интеграционная служба симулятора недоступна');
    }
  };

  // Handle Simulation Inline Buttons Click
  const handleSimulateApprovalAction = async (requestId: string, action: 'approve' | 'reject') => {
    const loadingToast = toast.loading('Обработка решения...');
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/telegram/simulate-action', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          chatId: profile?.telegramChatId || '12345678',
          action,
          requestId
        })
      });
      const data = await res.json();

      toast.dismiss(loadingToast);

      if (data.success) {
        toast.success(action === 'approve' ? 'Заявка успешно одобрена!' : 'Заявка отклонена');
        
        // Push bot report to thread feed directly
        setMessages(prev => [
          ...prev,
          {
            id: 'bot-action-' + Date.now(),
            sender: 'bot',
            text: data.text,
            timestamp: 'Бот • Только что',
            isApprovalText: true
          }
        ]);
      } else {
        toast.error(data.text || 'Ошибка согласования');
      }
    } catch (err) {
      toast.dismiss(loadingToast);
      toast.error('Сбой сети при эмуляции согласования');
    }
  };

  const cards = [
    { title: 'Всего заявок', value: stats.total, icon: FileText, color: 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400' },
    { title: 'На согласовании', value: stats.pending, icon: Clock, color: 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400' },
    { title: 'Согласовано & В работе', value: stats.approved, icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400' },
    { title: 'Отклонено', value: stats.rejected, icon: AlertCircle, color: 'bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400' },
  ];

  const hasLinkedTg = !!profile?.telegramChatId;

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Добро пожаловать, {profile?.fullName}!
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm md:text-base">
            Вот актуальный обзор состояния и поставок вашей компании.
          </p>
        </div>
        {hasLinkedTg && (
          <div className="flex items-center gap-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-800/50 px-4 py-2 rounded-2xl shrink-0 self-start md:self-auto select-none">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-450 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-450">Telegram подключен</span>
          </div>
        )}
      </div>

      {/* Stats Counter Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {cards.map((card, i) => (
          <motion.div
            key={card.title}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.08 }}
            className="p-6 bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-4">
              <div className={cn("p-3 rounded-2xl", card.color)}>
                <card.icon className="w-5 h-5 animate-pulse" />
              </div>
              <span className="text-2xl font-black text-slate-300 dark:text-slate-700">0{i+1}</span>
            </div>
            <div>
              <p className="text-xs font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider">{card.title}</p>
              <h3 className="text-3xl font-black text-slate-900 dark:text-white mt-1.5">{card.value}</h3>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Weather & Exchange Rates Bento Grid Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Weather Widget */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 flex flex-col justify-between"
        >
          <div>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-450 rounded-2xl shrink-0">
                  <Sun className="w-6 h-6 text-amber-500 animate-pulse" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-450 block mb-0.5">Погода по данным rp5.ru</span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate max-w-[210px]" title={activeWeatherLoc.name}>
                    {activeWeatherLoc.name}
                  </h3>
                </div>
              </div>
              
              {/* Dynamic location info badge + RP5 link */}
              <div className="flex flex-col items-end gap-1.5 shrink-0 text-right">
                <span className="text-[10px] bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 px-2.5 py-1 rounded-xl font-black uppercase tracking-wider">
                  {selectedProjectForWeather ? '📍 Объект' : '🏙️ Общий (СПб)'}
                </span>
                <a 
                  href={`https://rp5.ru/index.php?q=${encodeURIComponent(activeWeatherLoc.name)}`}
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-[10px] text-sky-600 hover:text-sky-800 dark:text-sky-400 dark:hover:text-sky-305 font-bold flex items-center gap-1 transition-all underline shrink-0 hover:scale-102"
                  title="Открыть подробный прогноз погоды на rp5.ru"
                >
                  rp5.ru прогноз <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
            </div>

            {/* Weather status */}
            {weatherLoading ? (
              <div className="h-28 flex flex-col items-center justify-center gap-3 bg-sky-50/20 dark:bg-sky-950/10 border border-sky-100 dark:border-sky-900/40 rounded-[1.5rem] shadow-inner">
                <RefreshCw className="w-5 h-5 text-sky-500 animate-spin" />
                <span className="text-xs text-sky-600 dark:text-sky-400 font-bold">Обновление погоды...</span>
              </div>
            ) : weather ? (
              <div className="grid grid-cols-12 gap-4 items-center h-28 bg-gradient-to-br from-sky-500/10 via-teal-500/5 to-transparent dark:from-sky-950/40 dark:via-slate-900/20 dark:to-slate-900 p-4 rounded-[1.5rem] border border-sky-200/60 dark:border-sky-900/40 shadow-inner">
                {/* Big Temp */}
                <div className="col-span-6 flex items-baseline gap-1">
                  <span className="text-5xl font-black tracking-tighter text-sky-900 dark:text-sky-300">
                    {weather.temp > 0 ? `+${weather.temp}` : weather.temp}
                  </span>
                  <span className="text-2xl font-bold text-sky-500 dark:text-sky-500">°C</span>
                </div>
                
                {/* Weather desc and icon */}
                <div className="col-span-6 flex flex-col justify-center items-end text-right">
                  {(() => {
                    const info = getWeatherIconAndText(weather.code);
                    const WeatherIcon = info.icon;
                    return (
                      <>
                        <div className="p-2.5 rounded-2xl mb-1.5 bg-white dark:bg-slate-800 shadow-md text-sky-500 border border-sky-100/60 dark:border-sky-900/20">
                           <WeatherIcon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-black uppercase text-sky-800 dark:text-sky-400 tracking-wider">
                          {info.text}
                        </span>
                        {weather.isFallback && (
                          <span className="text-[9px] font-bold text-amber-600 bg-amber-50 dark:text-amber-455 dark:bg-amber-950/30 px-1.5 py-0.5 rounded border border-amber-200/50 dark:border-amber-900/30 mt-1 block select-none">
                            Демо-режим
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            ) : null}
          </div>

          {/* Details footer */}
          <div className="border-t border-slate-100 dark:border-slate-800/80 pt-4 mt-6 grid grid-cols-2 gap-4 text-xs font-bold text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Wind className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Ветер: <strong className="text-slate-700 dark:text-slate-300 font-extrabold">{weather ? `${weather.wind} м/с` : '—'}</strong></span>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <Thermometer className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Ощущается: <strong className="text-slate-700 dark:text-slate-300 font-extrabold">{weather ? `${weather.temp > 0 ? `+${weather.temp}` : weather.temp} °C` : '—'}</strong></span>
            </div>
          </div>
        </motion.div>

        {/* Exchange Rates Widget from Central Bank of Russia */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 flex flex-col justify-between"
        >
          <div>
            {/* Header */}
            <div className="flex items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-450 rounded-2xl shrink-0">
                  <Coins className="w-6 h-6 text-emerald-500" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-450 block mb-0.5">Курсы валют ЦБ РФ</span>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Официальные котировки</h3>
                    {rates?.isFallback && (
                      <span className="text-[9px] font-bold text-amber-600 bg-amber-50 dark:text-amber-455 dark:bg-amber-950/30 px-1.5 py-0.1 outline outline-1 outline-amber-200/50 dark:outline-amber-900/30 rounded select-none">
                        Демо
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-[9px] uppercase font-black tracking-widest px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-450 rounded-lg select-none shrink-0">
                ЦБ РФ
              </div>
            </div>

            {/* Currency Stream */}
            {ratesLoading ? (
              <div className="h-28 flex flex-col items-center justify-center gap-3 bg-emerald-50/20 dark:bg-emerald-950/10 border border-emerald-100 dark:border-emerald-900/40 rounded-[1.5rem] shadow-inner">
                <RefreshCw className="w-5 h-5 text-emerald-500 animate-spin" />
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">Загрузка данных ЦБ РФ...</span>
              </div>
            ) : rates ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 h-auto sm:h-28 items-center bg-transparent">
                
                {/* USD block */}
                <div className="bg-gradient-to-br from-slate-50 to-blue-50/40 dark:from-slate-850/40 dark:to-blue-950/10 rounded-[1.5rem] p-4 border border-blue-200/60 dark:border-blue-900/30 flex flex-col justify-center h-full shadow-sm hover:shadow-md transition-all">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-350 tracking-wider">USD (Доллар США)</span>
                    <span className={cn(
                      "text-[10px] font-black flex items-center gap-0.5 px-2 py-0.5 rounded border",
                      rates.usd.diff >= 0 
                        ? "text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-900/30" 
                        : "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/20 border-red-200/50 dark:border-red-900/30"
                    )}>
                      {rates.usd.diff >= 0 ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                      {rates.usd.diff >= 0 ? '+' : ''}{rates.usd.diff.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 flex items-baseline gap-1">
                    {rates.usd.value.toFixed(2)} <span className="text-sm font-semibold text-slate-500 dark:text-slate-450">₽</span>
                  </div>
                </div>

                {/* EUR block */}
                <div className="bg-gradient-to-br from-slate-50 to-emerald-50/40 dark:from-slate-850/40 dark:to-emerald-950/10 rounded-[1.5rem] p-4 border border-emerald-200/60 dark:border-emerald-900/30 flex flex-col justify-center h-full shadow-sm hover:shadow-md transition-all">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-350 tracking-wider">EUR (Евро)</span>
                    <span className={cn(
                      "text-[10px] font-black flex items-center gap-0.5 px-2 py-0.5 rounded border",
                      rates.eur.diff >= 0 
                        ? "text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-900/30" 
                        : "text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-950/20 border-red-200/50 dark:border-red-900/30"
                    )}>
                      {rates.eur.diff >= 0 ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                      {rates.eur.diff >= 0 ? '+' : ''}{rates.eur.diff.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-950 dark:text-white mt-1 flex items-baseline gap-1">
                    {rates.eur.value.toFixed(2)} <span className="text-sm font-semibold text-slate-500 dark:text-slate-450">₽</span>
                  </div>
                </div>

              </div>
            ) : null}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800/80 pt-4 mt-6 text-center text-[9px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-widest">
            Используется при планировании импортных поставок
          </div>
        </motion.div>

      </div>

      {/* Interactive Map of Active Construction Sites */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.22 }}
      >
        <ProjectMap 
          projects={projects} 
          selectedProjectId={selectedProjectForWeather ? selectedProjectForWeather.id : null}
          onSelectProject={(proj) => {
            setSelectedProjectForWeather(proj);
          }}
        />
      </motion.div>

      {/* Telegram Automation Hub (Dual Panel Layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left: Integration Hub Panel (5 Cols) */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center gap-3">
            <div className="p-3 bg-primary-100 dark:bg-primary-950/50 text-primary-900 dark:text-primary-400 rounded-2xl">
              <BellRing className="w-6 h-6 shrink-0" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-primary-600 dark:text-primary-400 block mb-0.5">Мгновенные уведомления</span>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Телеграм-интеграция 2FA</h3>
            </div>
          </div>

          <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
            Привяжите Telegram, чтобы получать уведомления об изменении статусов и утверждать или отклонять закупки прямо в мессенджере за пару секунд.
          </p>

          {!hasLinkedTg ? (
            // NOT INTEGRATED STATE
            <div className="space-y-6">
              <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 rounded-2xl p-4.5 space-y-3.5">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-primary-900" /> Инструкция по привязке:
                </span>
                
                <ol className="text-xs text-slate-500 dark:text-slate-400 space-y-2.5 list-decimal pl-4.5 font-medium">
                  <li>Нажмите на зеленую кнопку получения кода активации ниже</li>
                  <li>
                    Перейдите в наш бот по ссылке:{' '}
                    <a 
                      href={`https://t.me/${botName}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-primary-900 dark:text-primary-450 hover:underline font-black"
                    >
                      @{botName}
                    </a>
                  </li>
                  <li>Отправьте боту команду привязки с кодом, который отобразится ниже</li>
                </ol>
              </div>

              {activeCode ? (
                // CODE IS GENERATED, WAITING
                <div className="bg-amber-50/40 dark:bg-amber-950/10 border border-amber-100 dark:border-amber-950/30 rounded-2xl p-5 text-center space-y-3.5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-650 dark:text-amber-450">Ваш код активации</p>
                  <div className="text-2xl font-mono font-black tracking-widest text-slate-800 dark:text-white antialiased">
                    {activeCode}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold flex items-center justify-center gap-1.5 animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Ожидание команды в Telegram боте...
                  </p>
                </div>
              ) : (
                // GENERATE ACTION
                <button
                  onClick={handleGenerateCode}
                  disabled={isGenerating}
                  className="w-full bg-emerald-600 hover:bg-emerald-750 text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl transition-all select-none cursor-pointer hover:shadow-lg active:scale-[0.98] shadow-md shadow-emerald-500/10"
                >
                  {isGenerating ? 'Вызов серверов...' : 'Получить код привязки'}
                </button>
              )}

              {!hasTgToken && (
                <div className="bg-sky-50 dark:bg-slate-800 text-sky-800 dark:text-sky-405 border border-sky-100 dark:border-slate-750 p-4 rounded-2xl text-[11px] font-semibold flex items-start gap-2.5 leading-relaxed">
                  <HelpCircle className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold block mb-0.5 text-xs text-sky-900 dark:text-sky-350">Удобный тест-драйв:</span>
                    Реальный API токен не прописан. Рекомендуем протестировать весь сценарий привязки и согласования во встроенном Интерактивном симуляторе справа!
                  </div>
                </div>
              )}
            </div>
          ) : (
            // INTEGRATED SUCCESS STATE
            <div className="space-y-6">
              <div className="bg-emerald-500/5 dark:bg-emerald-950/5 border border-emerald-150 dark:border-emerald-950/30 rounded-[2rem] p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center mx-auto text-emerald-600">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-800 dark:text-white text-sm">Успешное подключение!</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-semibold">Ваш аккаунт привязан к Chat ID: <span className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px]">{profile?.telegramChatId}</span></p>
                </div>
                <div className="text-left text-xs text-slate-500 dark:text-slate-450 border-t border-slate-100 dark:border-slate-800/80 pt-4 space-y-2 leading-relaxed font-semibold">
                  <p className="flex items-center gap-2"><span className="text-emerald-500">✔</span> Моментальные алерты о заявках</p>
                  <p className="flex items-center gap-2"><span className="text-emerald-500">✔</span> Однокнопочные решения прямо на экране телефона</p>
                  <p className="flex items-center gap-2"><span className="text-emerald-500">✔</span> Логирование решений в базе в реальном времени</p>
                </div>
              </div>

              <button
                onClick={handleDisconnect}
                className="w-full bg-slate-50 hover:bg-red-50 hover:text-red-600 dark:bg-slate-800/40 dark:hover:bg-red-950/20 text-slate-600 dark:text-slate-400 font-extrabold text-xs uppercase tracking-wider py-4 rounded-2xl transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 border border-slate-150 dark:border-slate-850"
              >
                <Trash2 className="w-4 h-4" /> Отключить интеграцию
              </button>
            </div>
          )}
        </motion.div>

        {/* Right: Interactive Simulator Chat UI (7 Cols) */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-[2.5rem] p-4.5 sm:p-6 flex flex-col h-[650px] shadow-2xl relative overflow-hidden"
        >
          {/* Header Mobile Status Bar mock */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4 select-none shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-sky-500 to-sky-400 flex items-center justify-center text-white relative">
                <Bot className="w-5 h-5" />
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900"></span>
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">Бот Согласования</h4>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-450 font-bold uppercase tracking-wider">online • симулятор связи</p>
              </div>
            </div>
            <div className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-widest px-3 py-1.5 rounded-xl font-black">
              LIVE CONSOLE
            </div>
          </div>

          {/* Messages Stream Wrapper */}
          <div className="flex-1 overflow-y-auto pr-1 space-y-4 mb-4 custom-scrollbar">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col max-w-[85%] rounded-2xl p-4.5 text-xs font-semibold leading-relaxed",
                  msg.sender === 'user'
                    ? "bg-sky-600 text-white ml-auto rounded-tr-sm"
                    : "bg-slate-100/95 dark:bg-slate-800/70 text-slate-800 dark:text-slate-250 rounded-tl-sm border border-slate-200/60 dark:border-slate-800/50"
                )}
              >
                {/* Apply simple markdown style for chat text */}
                <div className="whitespace-pre-line antialiased">
                  {msg.text.split('\n').map((line, lIdx) => {
                    let parsed = line;
                    // Replacer for **bold** or *bold*
                    parsed = parsed.replace(/\*\*(.*?)\*\*/g, '$1');
                    parsed = parsed.replace(/\*(.*?)\*/g, '$1');
                    // Replacer for `code`
                    parsed = parsed.replace(/`(.*?)`/g, '$1');
                    return <p key={lIdx} className={lIdx > 0 ? "mt-1.5" : ""}>{parsed}</p>;
                  })}
                </div>
                <span className="text-[9px] text-slate-500 dark:text-slate-505 mt-2 block self-end uppercase scale-95 font-black tracking-wider">
                  {msg.timestamp}
                </span>
              </div>
            ))}

            {/* Active Pending Approvals Block directly in Simulator Feed */}
            {pendingRequests.length > 0 && (
              <div className="animate-fade-in space-y-4 max-w-[90%] bg-slate-50 dark:bg-slate-800/90 border border-slate-205 dark:border-primary-550/40 rounded-2xl p-5 shadow-lg select-none">
                <div className="flex items-center gap-2 mb-3 border-b border-slate-200 dark:border-slate-700/50 pb-2.5">
                  <div className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />
                  <span className="text-[10px] font-black tracking-wider uppercase text-amber-700 dark:text-amber-450">Вам доступно согласование ({pendingRequests.length})</span>
                </div>

                {pendingRequests.map((req) => (
                  <div key={req.id} className="text-xs text-slate-700 dark:text-slate-300 space-y-2.5 bg-white dark:bg-slate-850/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <p className="font-extrabold text-slate-900 dark:text-white">Заявка №{req.requestNumber || '—'}</p>
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                      <div>Участок: <span className="text-slate-900 dark:text-white font-medium capitalize block mt-0.5">{req.projectName || '—'}</span></div>
                      <div>Материал: <span className="text-slate-900 dark:text-white font-medium capitalize block mt-0.5 text-ellipsis overflow-hidden line-clamp-1">{req.requestTitle || '—'}</span></div>
                    </div>
                    
                    {/* Inline Buttons inside Feed */}
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => handleSimulateApprovalAction(req.id, 'approve')}
                        className="bg-emerald-600 hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-900/15 text-white py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer active:scale-95 text-center"
                      >
                        ✅ Одобрить
                      </button>
                      <button
                        onClick={() => handleSimulateApprovalAction(req.id, 'reject')}
                        className="bg-slate-100 dark:bg-slate-700 hover:bg-red-50 dark:hover:bg-red-900/40 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-white py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer active:scale-95 text-center border border-slate-200 dark:border-slate-700"
                      >
                        ❌ Отклонить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Simulated Typing State bubble */}
            {isTyping && (
              <div className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 rounded-2xl rounded-tl-sm p-4 w-[80px] flex items-center justify-center gap-1.5 border border-slate-200 dark:border-slate-800/50 shrink-0">
                <span className="w-1.5 h-1.5 bg-slate-500 dark:bg-slate-450 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 bg-slate-500 dark:bg-slate-450 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 bg-slate-500 dark:bg-slate-450 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Smartphone Chat Input mock Footer */}
          <form onSubmit={handleSendMessage} className="flex gap-2.5 items-center bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 p-2 rounded-2xl shrink-0">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Введите команду /link или сообщение..."
              className="flex-1 bg-transparent text-xs text-slate-800 dark:text-white outline-none px-3 py-1.5 placeholder-slate-400 dark:placeholder-slate-500 font-semibold"
            />
            <button
              type="submit"
              disabled={!inputText.trim()}
              className={cn(
                "p-2.5 rounded-xl transition-all cursor-pointer",
                inputText.trim() 
                  ? "bg-sky-500 text-white hover:scale-105 hover:bg-sky-600" 
                  : "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed"
              )}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

        </motion.div>

      </div>
    </div>
  );
}

// Helper cn function
function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}
