export type GeocodePrecision = "exact" | "street" | "locality";

export interface GeocodeCandidate {
  displayName: string;
  shortAddress: string;
  lat: number;
  lng: number;
  precision: GeocodePrecision;
  provider: "nominatim" | "photon";
}

export interface GeocodeSearchResponse {
  results: GeocodeCandidate[];
  isApproximate: boolean;
  usedQuery: string;
}

export interface ReverseGeocodeResponse {
  address: string;
  displayName: string;
  lat: number;
  lng: number;
  provider: "nominatim" | "photon";
}

const USER_AGENT = "SnabExpert/2.2 (self-hosted construction procurement)";
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 500;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const searchCache = new Map<string, CacheEntry<GeocodeSearchResponse>>();
const reverseCache = new Map<string, CacheEntry<ReverseGeocodeResponse | null>>();

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCached<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * Normalize common Russian postal/construction address abbreviations and clutter
 * so OpenStreetMap Nominatim and Photon match reliably.
 */
export function normalizeRussianAddress(raw: string): string {
  let s = raw.trim();
  if (!s) return "";

  // Replace quotes, typographic dashes, and stray symbols
  s = s
    .replace(/[«»„"']/g, " ")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ");

  // Common region/city shorthands (case-insensitive, Cyrillic-safe word boundaries)
  const replacements: Array<[RegExp, string]> = [
    [/(^|[\s,])г\.\s*спб(?=[\s,.]|$)/gi, "$1Санкт-Петербург"],
    [/(^|[\s,])спб(?=[\s,.]|$)/gi, "$1Санкт-Петербург"],
    [/(^|[\s,])с-пб(?=[\s,.]|$)/gi, "$1Санкт-Петербург"],
    [/(^|[\s,])мск(?=[\s,.]|$)/gi, "$1Москва"],
    [/(^|[\s,])г\.\s*мск(?=[\s,.]|$)/gi, "$1Москва"],
    [/(^|[\s,])ло(?=[\s,.]|$)/gi, "$1Ленинградская область"],
    [/(^|[\s,])лен\.?\s*обл\.?(?=[\s,.]|$)/gi, "$1Ленинградская область"],
    [/(^|[\s,])мо(?=[\s,.]|$)/gi, "$1Московская область"],
    [/(^|[\s,])моск\.?\s*обл\.?(?=[\s,.]|$)/gi, "$1Московская область"],
    [/(^|[\s,])екб(?=[\s,.]|$)/gi, "$1Екатеринбург"],
    [/(^|[\s,])нск(?=[\s,.]|$)/gi, "$1Новосибирск"],
    [/(^|[\s,])н\.?\s*новгород(?=[\s,.]|$)/gi, "$1Нижний Новгород"],
    [/(^|[\s,])рф(?=[\s,.]|$)/gi, "$1Россия"],

    // Administrative / street type abbreviations
    [/(^|[\s,])обл\.(?=\s|$)/gi, "$1область"],
    [/(^|[\s,])р-н(?=\s|,|$)/gi, "$1район"],
    [/(^|[\s,])респ\.(?=\s|$)/gi, "$1республика"],
    [/(^|[\s,])г\.(?=\s*[А-ЯЁа-яё])/gi, "$1"],
    [/(^|[\s,])пгт\.?(?=\s+[А-ЯЁа-яё])/gi, "$1посёлок "],
    [/(^|[\s,])пос\.?(?=\s+[А-ЯЁа-яё])/gi, "$1посёлок "],
    [/(^|[\s,])п\.(?=\s*[А-ЯЁа-яё])/gi, "$1посёлок "],
    [/(^|[\s,])дер\.?(?=\s+[А-ЯЁа-яё])/gi, "$1деревня "],
    [/(^|[\s,])с\.(?=\s*[А-ЯЁа-яё])/gi, "$1село "],
    [/(^|[\s,])ул\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1улица "],
    [/(^|[\s,])ул\.(?=[А-ЯЁа-яё])/gi, "$1улица "],
    [/(^|[\s,])пр-т\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1проспект "],
    [/(^|[\s,])пр-кт\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1проспект "],
    [/(^|[\s,])пр\.(?=\s*[А-ЯЁа-яё0-9])/gi, "$1проспект "],
    [/(^|[\s,])ш\.(?=\s*[А-ЯЁа-яё0-9])/gi, "$1шоссе "],
    [/(^|[\s,])пер\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1переулок "],
    [/(^|[\s,])наб\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1набережная "],
    [/(^|[\s,])б-р\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1бульвар "],
    [/(^|[\s,])бул\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1бульвар "],
    [/(^|[\s,])пл\.(?=\s*[А-ЯЁа-яё0-9])/gi, "$1площадь "],
    [/(^|[\s,])мкр\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1микрорайон "],
    [/(^|[\s,])тер\.?(?=\s+[А-ЯЁа-яё0-9])/gi, "$1территория "],

    // Strip non-geocodable office/apartment/floor suffixes right away
    [/,?\s*(?:оф|офис|кв|квартира|пом|помещение|эт|этаж|каб|кабинет|подъезд|комн)\.?\s*№?\s*[0-9А-ЯЁа-яёA-Za-z/-]+/gi, ""],

    // Clean house prefix ("д. 15" -> "15") while keeping numbers
    [/(^|[\s,])дом\s+№?\s*(?=\d)/gi, "$1"],
    [/(^|[\s,])д\.\s*№?\s*(?=\d)/gi, "$1"],
    [/(^|[\s,])д(?=\d)/gi, "$1"],
  ];

  for (const [pattern, replacement] of replacements) {
    s = s.replace(pattern, replacement);
  }

  return s
    .replace(/\s*,\s*/g, ", ")
    .replace(/,\s*,+/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/^,\s*|,\s*$/g, "")
    .trim();
}

/**
 * Build progressively relaxed address variants so even unfinished construction sites,
 * plots ("уч. 14"), or buildings with corpus/litera still yield street/locality candidates.
 */
export function buildQueryCascade(rawInput: string): Array<{ query: string; approximate: boolean }> {
  const normalized = normalizeRussianAddress(rawInput);
  if (!normalized) return [];

  const variants: Array<{ query: string; approximate: boolean }> = [];
  const seen = new Set<string>();

  const pushVariant = (q: string, approximate: boolean) => {
    const cleaned = q
      .replace(/\s*,\s*/g, ", ")
      .replace(/,\s*,+/g, ", ")
      .replace(/\s+/g, " ")
      .replace(/^,\s*|,\s*$/g, "")
      .trim();
    if (cleaned.length < 2) return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      variants.push({ query: cleaned, approximate });
    }
  };

  // Level 1: Full normalized address
  pushVariant(normalized, false);

  // Level 2: Strip corpus / structure / litera / plot / postal code / ЖК prefix
  const withoutBuildingDetails = normalized
    .replace(/(^|[\s,])\d{6}(?=[\s,]|$)/g, "$1")
    .replace(/,?\s*(?:корп|корпус|к|стр|строение|лит|литера|вл|владение|уч|участок|зд|здание|соор|сооружение|кад)\.?\s*№?\s*[0-9А-ЯЁа-яёA-Za-z/-]+/gi, "")
    .replace(/(^|[\s,])жк\s+[^,]+/gi, "$1");
  pushVariant(withoutBuildingDetails, false);

  // Level 3: Drop house number (keep city/region + street) -> approximate street match
  const withoutHouseNumber = withoutBuildingDetails
    .replace(/,?\s*№?\s*\d+[А-ЯЁа-яёA-Za-z/-]*(?=\s*,|\s*$)/g, "");
  pushVariant(withoutHouseNumber, true);

  // Level 4: Comma-separated progressive shortening (drop last segment(s) down to locality/city)
  const parts = withoutHouseNumber
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  if (parts.length >= 2) {
    // Try first 2 parts (often Region/City + Street or Region + Town)
    pushVariant(parts.slice(0, 2).join(", "), true);
    // Try last 2 parts if user wrote "Street, City"
    pushVariant(parts.slice(-2).join(", "), true);
    // Try first part alone (e.g. City)
    pushVariant(parts[0], true);
    // Try last part alone (if not "Россия")
    const lastPart = parts[parts.length - 1];
    if (lastPart.toLowerCase() !== "россия") {
      pushVariant(lastPart, true);
    }
  }

  return variants;
}

function classifyNominatimPrecision(item: any): GeocodePrecision {
  const addr = item?.address || {};
  const type = String(item?.type || item?.addresstype || "").toLowerCase();
  if (
    addr.house_number ||
    type === "house" ||
    type === "building" ||
    type === "apartments" ||
    type === "commercial" ||
    type === "industrial" ||
    type === "construction"
  ) {
    return "exact";
  }
  if (
    addr.road ||
    type === "road" ||
    type === "street" ||
    type === "residential" ||
    type === "pedestrian" ||
    type === "highway"
  ) {
    return "street";
  }
  return "locality";
}

function formatNominatimShortAddress(item: any): string {
  const a = item?.address || {};
  const city = a.city || a.town || a.village || a.hamlet || a.municipality || a.suburb || "";
  const state = a.state || a.region || "";
  const road = a.road || a.pedestrian || a.neighbourhood || "";
  const house = a.house_number || "";

  const parts: string[] = [];
  if (state && state !== city && !state.toLowerCase().includes("федеральный округ")) {
    parts.push(state);
  }
  if (city) parts.push(city);
  if (road) parts.push(road);
  if (house) parts.push(`д. ${house}`);

  if (parts.length >= 2 || (parts.length === 1 && !item?.display_name)) {
    return parts.join(", ");
  }
  return String(item?.display_name || parts.join(", ") || "").trim();
}

function classifyPhotonPrecision(props: any): GeocodePrecision {
  if (props?.housenumber) return "exact";
  if (props?.street || props?.osm_key === "highway") return "street";
  return "locality";
}

function formatPhotonAddress(props: any): string {
  const parts: string[] = [];
  if (props?.state && props.state !== props.city) parts.push(props.state);
  if (props?.city) parts.push(props.city);
  else if (props?.locality) parts.push(props.locality);
  else if (props?.county) parts.push(props.county);

  if (props?.street) {
    parts.push(props.street);
  } else if (props?.name && !parts.includes(props.name)) {
    parts.push(props.name);
  }
  if (props?.housenumber) parts.push(`д. ${props.housenumber}`);
  if (parts.length === 0 && props?.country) parts.push(props.country);
  return parts.join(", ");
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
        "Accept-Language": "ru",
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryNominatim(query: string, limit = 5): Promise<GeocodeCandidate[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("accept-language", "ru");
  url.searchParams.set("countrycodes", "ru");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("q", query);

  const data = await fetchJsonWithTimeout(url.toString(), 4500);
  if (!Array.isArray(data) || data.length === 0) return [];

  const out: GeocodeCandidate[] = [];
  for (const item of data) {
    const lat = Number(item?.lat);
    const lng = Number(item?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const shortAddress = formatNominatimShortAddress(item);
    out.push({
      displayName: String(item?.display_name || shortAddress),
      shortAddress: shortAddress || String(item?.display_name || ""),
      lat,
      lng,
      precision: classifyNominatimPrecision(item),
      provider: "nominatim",
    });
  }
  return out;
}

async function queryPhoton(query: string, limit = 5): Promise<GeocodeCandidate[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("lang", "default");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("q", query);

  const data = await fetchJsonWithTimeout(url.toString(), 4000);
  const features = data?.features;
  if (!Array.isArray(features) || features.length === 0) return [];

  const out: GeocodeCandidate[] = [];
  for (const feat of features) {
    const coords = feat?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const props = feat?.properties || {};
    const shortAddress = formatPhotonAddress(props);
    if (!shortAddress) continue;
    out.push({
      displayName: shortAddress,
      shortAddress,
      lat,
      lng,
      precision: classifyPhotonPrecision(props),
      provider: "photon",
    });
  }
  return out;
}

function deduplicateCandidates(list: GeocodeCandidate[]): GeocodeCandidate[] {
  const seen = new Set<string>();
  const out: GeocodeCandidate[] = [];
  for (const item of list) {
    const key = `${item.lat.toFixed(4)}_${item.lng.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export async function searchAddress(rawQuery: string, limit = 5): Promise<GeocodeSearchResponse> {
  const cleanRaw = rawQuery.trim().slice(0, 300);
  const cacheKey = `${cleanRaw.toLowerCase()}::${limit}`;
  const cached = getCached(searchCache, cacheKey);
  if (cached) return cached;

  const cascade = buildQueryCascade(cleanRaw);
  for (let i = 0; i < cascade.length; i++) {
    const step = cascade[i];

    let candidates = await queryNominatim(step.query, limit);
    if (candidates.length === 0) {
      candidates = await queryPhoton(step.query, limit);
    }

    if (candidates.length > 0) {
      const deduped = deduplicateCandidates(candidates).slice(0, limit);
      const result: GeocodeSearchResponse = {
        results: deduped,
        isApproximate: step.approximate || deduped.every((c) => c.precision !== "exact"),
        usedQuery: step.query,
      };
      setCached(searchCache, cacheKey, result);
      return result;
    }
  }

  const empty: GeocodeSearchResponse = {
    results: [],
    isApproximate: false,
    usedQuery: cleanRaw,
  };
  setCached(searchCache, cacheKey, empty);
  return empty;
}

export async function reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResponse | null> {
  const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = getCached(reverseCache, cacheKey);
  if (cached !== undefined) return cached;

  const nomUrl = new URL("https://nominatim.openstreetmap.org/reverse");
  nomUrl.searchParams.set("format", "jsonv2");
  nomUrl.searchParams.set("addressdetails", "1");
  nomUrl.searchParams.set("accept-language", "ru");
  nomUrl.searchParams.set("lat", lat.toFixed(6));
  nomUrl.searchParams.set("lon", lng.toFixed(6));

  const nomData = await fetchJsonWithTimeout(nomUrl.toString(), 4500);
  if (nomData && !nomData.error && (nomData.display_name || nomData.address)) {
    const shortAddr = formatNominatimShortAddress(nomData);
    const result: ReverseGeocodeResponse = {
      address: shortAddr || String(nomData.display_name || ""),
      displayName: String(nomData.display_name || shortAddr),
      lat,
      lng,
      provider: "nominatim",
    };
    setCached(reverseCache, cacheKey, result);
    return result;
  }

  // Fallback to Photon reverse
  const photonUrl = new URL("https://photon.komoot.io/reverse");
  photonUrl.searchParams.set("lang", "default");
  photonUrl.searchParams.set("lat", lat.toFixed(6));
  photonUrl.searchParams.set("lon", lng.toFixed(6));

  const photonData = await fetchJsonWithTimeout(photonUrl.toString(), 4000);
  const firstFeature = photonData?.features?.[0];
  if (firstFeature?.properties) {
    const formatted = formatPhotonAddress(firstFeature.properties);
    if (formatted) {
      const result: ReverseGeocodeResponse = {
        address: formatted,
        displayName: formatted,
        lat,
        lng,
        provider: "photon",
      };
      setCached(reverseCache, cacheKey, result);
      return result;
    }
  }

  setCached(reverseCache, cacheKey, null);
  return null;
}
