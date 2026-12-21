import React, { useEffect, useState, useRef } from 'react';
import ProjectMap from '../components/ProjectMap';
import {
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  doc,
  onSnapshot,
  db,
  auth,
  handleFirestoreError,
  OperationType,
} from '../lib/localClient';
import { useAuth } from '../hooks/useAuth';
import { 
  FileText, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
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
  ExternalLink,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';
import { getAuthHeaders } from '../lib/utils';

export default function Dashboard() {
  const { profile, selectedCompanyId } = useAuth();
  
  // Stats
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0
  });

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
    if (!profile) return;
    let active = true;
    const fetchWeather = async () => {
      setWeatherLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(
          `/api/weather?latitude=${encodeURIComponent(String(activeWeatherLoc.lat))}&longitude=${encodeURIComponent(String(activeWeatherLoc.lon))}`,
          { headers }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
  }, [activeWeatherLoc.lat, activeWeatherLoc.lon, profile]);

  // Fetch CBR rates via server proxy
  useEffect(() => {
    if (!profile) return;
    let active = true;
    const fetchRates = async () => {
      setRatesLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/rates', { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
  }, [profile]);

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
        approved: data.filter(r => ['approved', 'working', 'ordered', 'partial', 'delivered'].includes(r.status || '')).length,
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

  const cards = [
    { title: 'Всего заявок', value: stats.total, icon: FileText, color: 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400' },
    { title: 'На согласовании', value: stats.pending, icon: Clock, color: 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400' },
    { title: 'Согласовано & В работе', value: stats.approved, icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400' },
    { title: 'Отклонено', value: stats.rejected, icon: AlertCircle, color: 'bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400' },
  ];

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
    </div>
  );
}

// Helper cn function
function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}
