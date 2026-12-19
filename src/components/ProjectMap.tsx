import React, { useEffect, useRef, useState } from 'react';
import { MapPin, RefreshCw, Layers, Compass, ExternalLink } from 'lucide-react';
import { escapeHtml } from '../lib/utils';

interface ProjectMapProps {
  projects: any[];
  selectedProjectId?: string | null;
  onSelectProject?: (proj: any | null) => void;
}

export default function ProjectMap({ projects, selectedProjectId: parentSelectedId, onSelectProject }: ProjectMapProps) {
  const mapRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [resolvedProjects, setResolvedProjects] = useState<any[]>([]);
  
  // Support both local and parent-controlled selection
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const selectedProjectId = parentSelectedId !== undefined ? parentSelectedId : localSelectedId;

  const setSelectedProjectId = (id: string | null) => {
    if (parentSelectedId === undefined) {
      setLocalSelectedId(id);
    }
  };

  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [mapTheme, setMapTheme] = useState<'light' | 'dark'>('light');
  const [ymapsReady, setYmapsReady] = useState(false);
  const markersRef = useRef<{ [key: string]: any }>({});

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

  // Resolve missing coordinates on the fly through client-side geocoding with caching (natively using Yandex Geocoder)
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
      let cache: Record<string, { lat: number; lng: number }> = {};
      try {
        cache = JSON.parse(localStorage.getItem(cacheKey) || '{}') || {};
      } catch {
        cache = {};
      }

      // First, immediately load any cached coordinates
      let hasUpdates = false;
      const initialStepMapped = mapped.map(p => {
        if ((p.lat === null || p.lng === null) && cache[p.id]) {
          hasUpdates = true;
          return { ...p, lat: cache[p.id].lat, lng: cache[p.id].lng, isResolvedOnTheFly: true };
        }
        return p;
      });
      if (hasUpdates) {
        setResolvedProjects(initialStepMapped);
      }

      // Filter to ones that are still missing coordinates and not resolved via cache
      const stillMissing = projects.filter(p => {
        const hasCoords = p.latitude !== undefined && p.latitude !== null && p.longitude !== undefined && p.longitude !== null;
        return !hasCoords && !cache[p.id];
      });

      if (stillMissing.length === 0) return;

      const ymaps = (window as any).ymaps;

      // Geocode missing ones on-the-fly
      for (let i = 0; i < stillMissing.length; i++) {
        if (!active) return;
        const proj = stillMissing[i];
        if (!proj.address || proj.address === 'Адрес не указан') continue;

        let resolvedCoords: { lat: number; lng: number } | null = null;

        // 1. Try native Yandex geocoder first (may reject with scriptError if no API key is configured)
        if (ymapsReady && ymaps && ymaps.geocode) {
          try {
            const res = await ymaps.geocode(proj.address);
            const firstGeoObject = res?.geoObjects?.get?.(0);
            if (firstGeoObject) {
              const coords = firstGeoObject.geometry.getCoordinates();
              if (coords && coords.length === 2) {
                const lat = parseFloat(coords[0]);
                const lng = parseFloat(coords[1]);
                if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
                  resolvedCoords = { lat, lng };
                }
              }
            }
          } catch {
            // Silently fall back to OSM Nominatim below
          }
        }

        // 2. Fallback to OpenStreetMap Nominatim if Yandex geocoder was unavailable or failed
        if (!resolvedCoords && active) {
          try {
            if (i > 0) {
              await new Promise(resolve => setTimeout(resolve, 900));
            }
            if (!active) return;

            const res = await fetch(
              `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(proj.address)}&limit=1`,
              { headers: { 'Accept-Language': 'ru' } }
            );
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data) && data.length > 0) {
                const lat = parseFloat(data[0].lat);
                const lng = parseFloat(data[0].lon);
                if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
                  resolvedCoords = { lat, lng };
                }
              }
            }
          } catch {
            // Network/offline fallback: leave coordinates unset without throwing console errors
          }
        }

        if (active && resolvedCoords) {
          cache[proj.id] = resolvedCoords;
          try {
            localStorage.setItem(cacheKey, JSON.stringify(cache));
          } catch {
            // Ignore localStorage quota errors
          }
          const { lat, lng } = resolvedCoords;
          setResolvedProjects(prev =>
            prev.map(p => (p.id === proj.id ? { ...p, lat, lng, isResolvedOnTheFly: true } : p))
          );
        }
      }
    };

    resolveCoordinates();
    return () => { active = false; };
  }, [projects, ymapsReady]);

  // Yandex Maps initialization and sync

  // Check and wait for window.ymaps to be ready
  useEffect(() => {
    const checkYmaps = () => {
      const ymaps = (window as any).ymaps;
      if (ymaps && ymaps.ready) {
        ymaps.ready(() => {
          setYmapsReady(true);
        });
        return true;
      }
      return false;
    };

    if (!checkYmaps()) {
      const interval = setInterval(() => {
        if (checkYmaps()) {
          clearInterval(interval);
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, []);

  // Clean teardown ONLY when component unmounts
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        try {
          mapRef.current.destroy();
        } catch (err) {
          console.error("Cleanup error for Yandex map:", err);
        }
        mapRef.current = null;
        markersRef.current = {};
      }
    };
  }, []);

  useEffect(() => {
    const ymaps = (window as any).ymaps;
    if (!ymapsReady || !ymaps || !containerRef.current) return;

    // Filter projects that have actual coordinates
    const mapReadyProjects = resolvedProjects.filter(p => p.lat !== null && p.lng !== null);

    let map = mapRef.current;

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

    // Initialize Map only if not yet created
    if (!map) {
      try {
        map = new ymaps.Map(containerRef.current, {
          center: [centerLat, centerLng],
          zoom: initialZoom,
          controls: ['zoomControl', 'fullscreenControl', 'typeSelector'],
          behaviors: ['default', 'scrollZoom']
        });
        mapRef.current = map;
        setIsMapLoaded(true);
      } catch (err) {
        console.error("Yandex map initialization failure:", err);
        return;
      }
    }

    // Always dynamically sync markers without recreating the Map instance
    if (map) {
      try {
        map.geoObjects.removeAll();
      } catch (err) {
        console.error("Error clearing map geoObjects:", err);
      }
      markersRef.current = {};

      // Render Placemarks with Custom Styled Premium Options
      mapReadyProjects.forEach(proj => {
        const pLat = proj.lat!;
        const pLng = proj.lng!;

        const safeName = escapeHtml(proj.name);
        const safeAddress = escapeHtml(proj.address || 'Адрес не указан');
        const balloonContent = `
          <div style="font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 6px; min-width: 190px; max-width: 250px;">
            <h4 style="margin: 0 0 2px 0; font-size: 9px; font-weight: 900; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em;">Строительный объект</h4>
            <h3 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 850; color: #0f172a; line-height: 1.3;">${safeName}</h3>
            <div style="margin: 0 0 8px 0; font-size: 11px; color: #475569; background: #f8fafc; padding: 6px; border-radius: 6px; border: 1px solid #e2e8f0; line-height: 1.4;">
              ${safeAddress}
            </div>
            <div style="font-size: 9px; color: #cbd5e1; font-family: monospace; display: flex; gap: 6px;">
              <span>Шир: ${pLat.toFixed(5)}</span>
              <span>•</span>
              <span>Долг: ${pLng.toFixed(5)}</span>
            </div>
          </div>
        `;

        const placemark = new ymaps.Placemark([pLat, pLng], {
          balloonContent: balloonContent,
          hintContent: safeName
        }, {
          preset: 'islands#violetCircleDotIcon',
          iconColor: '#7c3aed' // Indigo / Violet Premium brand styling
        });

        placemark.events.add('click', () => {
          setSelectedProjectId(proj.id);
          if (onSelectProject) {
            onSelectProject(proj);
          }
        });

        map.geoObjects.add(placemark);
        markersRef.current[proj.id] = placemark;
      });
    }
  }, [resolvedProjects, ymapsReady]);

  // Command map to focus and pan to specific project coordinates
  const handleSelectProject = (proj: any) => {
    if (proj.lat === null || proj.lng === null) return;
    setSelectedProjectId(proj.id);
    if (onSelectProject) {
      onSelectProject(proj);
    }

    const ymaps = (window as any).ymaps;
    if (mapRef.current && ymaps) {
      mapRef.current.setCenter([proj.lat, proj.lng], 13, {
        checkZoomRange: true,
        duration: 900
      });
      
      const targetPlacemark = markersRef.current[proj.id];
      if (targetPlacemark) {
        setTimeout(() => {
          if (targetPlacemark && targetPlacemark.balloon) {
            targetPlacemark.balloon.open();
          }
        }, 950);
      }
    }
  };

  const ymaps = (window as any).ymaps;
  if (!ymapsReady || !ymaps) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-8 h-[350px] flex flex-col items-center justify-center text-center gap-3 shadow-sm">
        <RefreshCw className="w-8 h-8 text-primary-900 animate-spin" />
        <p className="text-sm font-bold text-slate-500 dark:text-slate-400">Загрузка Яндекс.Карт...</p>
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
            <span className="text-[10px] font-black uppercase tracking-wider text-primary-600 dark:text-primary-450 block mb-0.5">Карта Яндекс Маршрутизации</span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Интерактивная карта Яндекс.Карты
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
            <span>Движок: Яндекс.Карты API</span>
          </div>
        </div>

        {/* Directory Listing Area */}
        <div className="lg:col-span-4 h-full flex flex-col justify-between bg-white dark:bg-slate-900 border dark:border-slate-850 rounded-2xl p-3 shadow-sm min-w-0">
          <div className="text-xs font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-3 px-1 flex items-center justify-between">
            <span>Список объектов</span>
            {selectedProjectId ? (
              <button 
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedProjectId(null);
                  if (onSelectProject) onSelectProject(null);
                  // Close balloon or reset zoom
                  if (mapRef.current) {
                    mapRef.current.balloon.close();
                  }
                }}
                className="text-[10px] text-red-500 hover:text-red-655 dark:text-red-400 font-extrabold uppercase tracking-wider bg-red-50/50 dark:bg-red-950/25 px-2 py-0.5 rounded-md hover:scale-105 transition-all cursor-pointer"
              >
                Снять выбор ✕
              </button>
            ) : (
              <span className="font-bold lowercase">({resolvedProjects.length})</span>
            )}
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
                          <span className="text-teal-600 font-sans tracking-tight text-[8px] uppercase font-black" title="Координаты определены по адресу">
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
