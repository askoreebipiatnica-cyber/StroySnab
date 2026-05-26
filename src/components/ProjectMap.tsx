import React, { useEffect, useRef, useState } from 'react';
import { MapPin, RefreshCw, Layers, Compass, ExternalLink } from 'lucide-react';

interface ProjectMapProps {
  projects: any[];
}

export default function ProjectMap({ projects }: ProjectMapProps) {
  const mapRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [resolvedProjects, setResolvedProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [mapTheme, setMapTheme] = useState<'light' | 'dark'>('light');

  // Detect and synchronize dark mode theme
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    setMapTheme(isDark ? 'dark' : 'light');

    // Watch for class changes on documentElement
    const observer = new MutationObserver(() => {
      const isDarkNow = document.documentElement.classList.contains('dark');
      setMapTheme(isDarkNow ? 'dark' : 'light');
    });

    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Resolve missing coordinates on the fly through client-side geocoding with caching
  useEffect(() => {
    let active = true;
    const resolveCoordinates = async () => {
      // 1. Load already set coordinates
      const mapped = projects.map(p => ({
        ...p,
        lat: p.latitude !== undefined && p.latitude !== null ? Number(p.latitude) : null,
        lng: p.longitude !== undefined && p.longitude !== null ? Number(p.longitude) : null,
        isResolvedOnTheFly: false
      }));

      setResolvedProjects(mapped);

      // 2. Identify missing ones
      const missing = projects.filter(p => p.latitude === undefined || p.latitude === null || p.longitude === undefined || p.longitude === null);
      if (missing.length === 0) return;

      const cacheKey = 'stroy_resolved_coords_cache';
      const cache = JSON.parse(localStorage.getItem(cacheKey) || '{}');

      // Loop and resolve with rate limiting delay of 900ms to be safe with Nominatim
      for (let i = 0; i < missing.length; i++) {
        if (!active) return;
        const proj = missing[i];
        if (!proj.address || proj.address === 'Адрес не указан') continue;

        // Check local storage cache
        if (cache[proj.id]) {
          const cached = cache[proj.id];
          setResolvedProjects(prev => prev.map(p => p.id === proj.id ? { ...p, lat: cached.lat, lng: cached.lng, isResolvedOnTheFly: true } : p));
          continue;
        }

        // Wait to comply with 1 request per sec rate limits
        await new Promise(resolve => setTimeout(resolve, 900));
        if (!active) return;

        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(proj.address)}&limit=1`, {
            headers: { 'Accept-Language': 'ru' }
          });
          const data = await res.json();
          if (active && data && data.length > 0) {
            const lat = parseFloat(data[0].lat);
            const lng = parseFloat(data[0].lon);
            cache[proj.id] = { lat, lng };
            localStorage.setItem(cacheKey, JSON.stringify(cache));

            setResolvedProjects(prev => prev.map(p => p.id === proj.id ? { ...p, lat, lng, isResolvedOnTheFly: true } : p));
          }
        } catch (err) {
          console.error(`Failed to geocode ${proj.name} on the fly:`, err);
        }
      }
    };

    resolveCoordinates();
    return () => { active = false; };
  }, [projects]);

  // Leaflet initialization and sync
  const markersRef = useRef<{ [key: string]: any }>({});

  useEffect(() => {
    const L = (window as any).L;
    if (!L || !containerRef.current) return;

    // Destroy old map instance if it exists
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      markersRef.current = {};
    }

    // Filter projects that have actual coordinates
    const mapReadyProjects = resolvedProjects.filter(p => p.lat !== null && p.lng !== null);

    // Default center coords (St. Petersburg or center of resolved projects)
    let centerLat = 59.9343;
    let centerLng = 30.3351;
    let initialZoom = 10;

    if (mapReadyProjects.length > 0) {
      const sumLat = mapReadyProjects.reduce((sum, p) => sum + p.lat!, 0);
      const sumLng = mapReadyProjects.reduce((sum, p) => sum + p.lng!, 0);
      centerLat = sumLat / mapReadyProjects.length;
      centerLng = sumLng / mapReadyProjects.length;
      initialZoom = mapReadyProjects.length === 1 ? 12 : 9;
    }

    // Create Map
    const map = L.map(containerRef.current, {
      zoomControl: false // Draw custom premium controls or place below
    }).setView([centerLat, centerLng], initialZoom);
    
    mapRef.current = map;
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Apply beautiful minimalist basemap from CartoDB
    const tileUrl = mapTheme === 'dark' 
      ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

    L.tileLayer(tileUrl, {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20
    }).addTo(map);

    // Render Markers with Custom Interactive Icons
    mapReadyProjects.forEach(proj => {
      const pLat = proj.lat!;
      const pLng = proj.lng!;

      // Define our elegant custom HTML Pin
      const customIcon = L.divIcon({
        html: `
          <div class="relative flex items-center justify-center -translate-x-1/2 -translate-y-1/2 group">
            <div class="pointer-events-none absolute -top-12 flex flex-col items-center bg-slate-950 dark:bg-slate-900 border border-slate-800 dark:border-slate-700 text-white rounded-xl px-2.5 py-1.5 text-[10px] font-black shadow-2xl select-none opacity-0 group-hover:opacity-100 dark:group-hover:opacity-100 transition-opacity duration-250 z-50 whitespace-nowrap">
              <span class="max-w-[140px] truncate block">${proj.name}</span>
              <div class="w-1.5 h-1.5 bg-slate-950 dark:bg-slate-900 rotate-45 -mt-0.5 border-r border-b border-slate-850 dark:border-slate-750"></div>
            </div>
            
            <div class="w-7 h-7 bg-primary-900 border-2 border-white dark:border-slate-950 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-125 duration-200 cursor-pointer">
              <svg xmlns="http://www.w3.org/2005/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="text-white"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
            </div>
            <div class="absolute w-7 h-7 bg-primary-800 rounded-full scale-125 opacity-15 -z-10 animate-ping"></div>
          </div>
        `,
        className: 'custom-interactive-project-pin',
        iconSize: [0, 0], // Anchor centers it manually in HTML layout
        iconAnchor: [0, 0]
      });

      // Bind Marker
      const marker = L.marker([pLat, pLng], { icon: customIcon }).addTo(map);
      
      // Popup with fully-formed HTML Markup matching global branding
      const popupContent = `
        <div class="p-3 font-sans max-w-[220px]" style="min-width: 170px;">
          <h4 class="text-xs font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-1">Строительный объект</h4>
          <h3 class="text-sm font-black text-slate-950 dark:text-white leading-snug">${proj.name}</h3>
          <p class="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed bg-slate-100/60 dark:bg-slate-800/60 p-2 rounded-lg border border-slate-200/40 dark:border-slate-800/50">${proj.address || 'Адрес не указан'}</p>
          <div class="mt-2 text-[10px] text-slate-400 dark:text-slate-500 font-mono flex items-center gap-1">
            <span>Шир: ${pLat.toFixed(5)}</span>
            <span>•</span>
            <span>Долг: ${pLng.toFixed(5)}</span>
          </div>
        </div>
      `;

      marker.bindPopup(popupContent, {
        className: 'custom-leaflet-popup-branding'
      });

      marker.on('click', () => {
        setSelectedProjectId(proj.id);
      });

      markersRef.current[proj.id] = marker;
    });

    setIsMapLoaded(true);

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markersRef.current = {};
      }
    };
  }, [resolvedProjects, mapTheme]);

  // Command map to focus and pan to specific project coordinates
  const handleSelectProject = (proj: any) => {
    if (proj.lat === null || proj.lng === null) return;
    setSelectedProjectId(proj.id);

    if (mapRef.current) {
      mapRef.current.setView([proj.lat, proj.lng], 12, {
        animate: true,
        duration: 1.0
      });
      
      const targetMarker = markersRef.current[proj.id];
      if (targetMarker) {
        targetMarker.openPopup();
      }
    }
  };

  const L = (window as any).L;
  if (!L) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-8 h-[350px] flex flex-col items-center justify-center text-center gap-3 shadow-sm">
        <RefreshCw className="w-8 h-8 text-primary-900 animate-spin" />
        <p className="text-sm font-bold text-slate-500 dark:text-slate-400">Загрузка интерактивной карты объектов...</p>
      </div>
    );
  }

  const mapReadyCount = resolvedProjects.filter(p => p.lat !== null && p.lng !== null).length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-5 sm:p-6 shadow-sm overflow-hidden flex flex-col gap-5">
      {/* Header section with status telemetry */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-primary-100 dark:bg-primary-950/40 text-primary-900 dark:text-primary-400 rounded-2xl shrink-0">
            <Compass className="w-6 h-6 animate-spin-slow text-primary-900" style={{ animationDuration: '8s' }} />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-primary-600 dark:text-primary-450 block mb-0.5">Карта снабжения объектов</span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Интерактивная карта строящихся объектов
            </h3>
          </div>
        </div>
        
        {/* Statistics Badge */}
        <div className="text-[10px] px-3.5 py-1.5 bg-slate-50 dark:bg-slate-950 border dark:border-slate-850 rounded-xl font-extrabold text-slate-500 dark:text-slate-400 shrink-0 self-start sm:self-auto uppercase tracking-wide">
          Отображено на карте: <span className="text-primary-900 dark:text-primary-450 font-black">{mapReadyCount} из {projects.length}</span>
        </div>
      </div>

      {/* Main Grid: split map + directory list */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[420px] rounded-3xl overflow-hidden border border-slate-100 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950 p-2.5">
        
        {/* Map Container Area */}
        <div className="lg:col-span-8 h-full rounded-2xl overflow-hidden relative border dark:border-slate-850 shadow-inner">
          <div ref={containerRef} className="w-full h-full z-10" />
          
          {/* Subtle logo placeholder or floating layers state indicator */}
          <div className="absolute bottom-3 left-3 bg-slate-950/75 dark:bg-black/80 backdrop-blur-md text-white/90 text-[10px] py-1 px-2.5 rounded-lg border border-slate-800 font-bold z-20 pointer-events-none uppercase tracking-widest flex items-center gap-1">
            <Layers className="w-3 h-3 text-primary-500" />
            <span>Слой: {mapTheme === 'dark' ? 'ТЕМНЫЙ КАРТО' : 'СВЕТЛЫЙ КАРТО'}</span>
          </div>
        </div>

        {/* Directory Listing Area */}
        <div className="lg:col-span-4 h-full flex flex-col justify-between bg-white dark:bg-slate-900 border dark:border-slate-850 rounded-2xl p-3 shadow-sm min-w-0">
          <div className="text-xs font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-3 px-1 flex items-center justify-between">
            <span>Список объектов</span>
            <span className="font-bold lowercase">({resolvedProjects.length})</span>
          </div>

          <div className="space-y-2 overflow-y-auto flex-1 pr-1 custom-scrollbar max-h-[350px]">
            {resolvedProjects.map((p) => {
              const worksOnMap = p.lat !== null && p.lng !== null;
              const isSelected = selectedProjectId === p.id;

              return (
                <div
                  key={p.id}
                  onClick={() => worksOnMap && handleSelectProject(p)}
                  className={`p-3 rounded-xl border transition-all text-left flex flex-col justify-between cursor-pointer relative group ${
                    isSelected
                      ? 'bg-primary-50/70 border-primary-500/50 dark:bg-slate-800/50 dark:border-primary-600'
                      : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-950 dark:hover:bg-slate-850 border-slate-200/40 dark:border-slate-850'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className={`p-2 rounded-lg shrink-0 ${
                      worksOnMap 
                        ? 'bg-primary-100 text-primary-900 dark:bg-slate-800 dark:text-primary-400' 
                        : 'bg-amber-100 text-amber-900 dark:bg-slate-800 dark:text-amber-400'
                    }`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="font-extrabold text-xs text-slate-800 dark:text-white group-hover:text-primary-900 dark:group-hover:text-primary-450 transition-colors truncate">
                          {p.name}
                        </h4>
                        
                        {worksOnMap && (
                          <span className="text-[9px] bg-primary-100 dark:bg-slate-800 text-primary-900 dark:text-primary-400 px-1 py-0.5 rounded uppercase font-black shrink-0 tracking-wide">
                            GPS
                          </span>
                        )}
                      </div>
                      
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {p.address || 'Адрес не указан'}
                      </p>
                    </div>
                  </div>

                  {/* Footer metadata of items */}
                  <div className="mt-2.5 pt-2 border-t border-slate-200/40 dark:border-slate-800/50 flex items-center justify-between text-[9px] font-mono text-slate-400">
                    {worksOnMap ? (
                      <span className="font-semibold text-slate-500 dark:text-slate-405 flex items-center gap-1.5">
                        <span>{p.lat.toFixed(4)}, {p.lng.toFixed(4)}</span>
                        {p.isResolvedOnTheFly && (
                          <span className="text-teal-600 font-sans tracking-tight text-[8px] uppercase font-black" title="Coordinates determined by Address automatically via Nominatim client-side geocoding">
                            • АВТО-ГПС
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-450 font-sans font-bold uppercase tracking-tight text-[8px]">
                        ⚠️ Нет координат
                      </span>
                    )}
                    
                    {worksOnMap && (
                      <span className="text-primary-600 dark:text-primary-450 font-sans font-extrabold flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        Показать <ExternalLink className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
