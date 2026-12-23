import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { auth } from './localClient';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number) {
  const safeAmount = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
  }).format(safeAmount);
}

export function formatDate(date: string | Date | null | undefined) {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('ru-RU').format(d);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ALLOWED_DATA_URL_PREFIXES = [
  'data:image/png;',
  'data:image/jpeg;',
  'data:image/jpg;',
  'data:image/webp;',
  'data:image/gif;',
  'data:application/pdf;',
  'data:application/msword;',
  'data:application/vnd.openxmlformats-officedocument.',
  'data:application/vnd.ms-excel;',
  'data:application/vnd.ms-powerpoint;',
  'data:text/plain;',
  'data:text/csv;',
];

const LOCAL_STORAGE_FILE_REGEX = /^\/api\/storage\/files\/[a-zA-Z0-9._-]{1,128}\/[a-zA-Z0-9._-]{1,128}$/;

export function isSafeAttachmentUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  if (trimmed.startsWith('/api/storage/files/')) {
    if (trimmed.includes('..') || lower.includes('%2e') || lower.includes('%5c') || trimmed.includes('\\')) {
      return false;
    }
    return LOCAL_STORAGE_FILE_REGEX.test(trimmed);
  }

  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return true;
  }

  if (lower.startsWith('data:')) {
    if (lower.startsWith('data:text/html') || lower.startsWith('data:image/svg')) {
      return false;
    }
    return ALLOWED_DATA_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
  }

  return false;
}

export interface UpdLike {
  updNumber?: string | null;
  updDate?: string | null;
  createdAt?: string | null;
  deliveredAt?: string | null;
}

export function formatUpdReference(upd: UpdLike | null | undefined): string {
  if (!upd) return '—';
  const num = typeof upd.updNumber === 'string' ? upd.updNumber.trim() : '';
  const rawDate = (typeof upd.updDate === 'string' && upd.updDate.trim())
    ? upd.updDate.trim()
    : '';
  const formattedExplicitDate = rawDate ? formatDate(rawDate) : '';
  const hasExplicitDate = formattedExplicitDate && formattedExplicitDate !== '—';

  if (num && hasExplicitDate) {
    return `№ ${num} от ${formattedExplicitDate}`;
  }
  if (num) {
    return `№ ${num}`;
  }
  if (hasExplicitDate) {
    return formattedExplicitDate;
  }
  const fallbackDate = formatDate(upd.createdAt || upd.deliveredAt);
  return fallbackDate && fallbackDate !== '—' ? fallbackDate : '—';
}

export function formatUpdSummary(upds: UpdLike[] | undefined | null): string {
  if (!upds || upds.length === 0) return '';
  const parts = upds
    .map((u) => formatUpdReference(u))
    .filter((s) => s && s !== '—');
  return Array.from(new Set(parts)).join('; ');
}

export async function fetchAttachmentBlob(url: string): Promise<Blob> {
  if (!isSafeAttachmentUrl(url)) {
    throw new Error('Небезопасная или отсутствующая ссылка на файл');
  }

  if (url.toLowerCase().startsWith('data:')) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error('Не удалось прочитать встроенный файл');
    }
    return res.blob();
  }

  const isLocalApi = url.startsWith('/api/storage/files/');
  const headers = isLocalApi ? await getAuthHeaders() : {};
  const res = await fetch(url, {
    method: 'GET',
    headers,
    credentials: isLocalApi ? 'include' : 'omit',
  });
  if (!res.ok) {
    throw new Error(`Ошибка загрузки файла (${res.status})`);
  }
  return res.blob();
}

export async function downloadAttachmentFile(url: string, filename: string): Promise<void> {
  const blob = await fetchAttachmentBlob(url);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename || 'document';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}

export async function fetchSignedPreviewUrls(urls: string[]): Promise<Record<string, string>> {
  const localPaths = Array.from(
    new Set(
      urls
        .filter((u): u is string => typeof u === 'string' && u.trim().startsWith('/api/storage/files/'))
        .map((u) => u.trim())
        .filter((u) => isSafeAttachmentUrl(u))
    )
  );
  if (localPaths.length === 0) return {};

  const result: Record<string, string> = {};
  const headers = await getAuthHeaders({
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  });

  const BATCH_SIZE = 200;
  for (let i = 0; i < localPaths.length; i += BATCH_SIZE) {
    const batch = localPaths.slice(i, i + BATCH_SIZE);
    try {
      const res = await fetch('/api/storage/preview-tokens', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ urls: batch }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && data.urls && typeof data.urls === 'object') {
        Object.assign(result, data.urls);
      }
    } catch {
      // Skip failed batch; caller handles unresolved links gracefully
    }
  }

  return result;
}

export async function resolvePreviewUrls(
  rawUrls: string[]
): Promise<{ map: Record<string, string>; blobUrls: string[] }> {
  const uniqueUrls = Array.from(
    new Set(
      rawUrls
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .map((u) => u.trim())
        .filter((u) => isSafeAttachmentUrl(u))
    )
  );

  const map: Record<string, string> = {};
  const blobUrls: string[] = [];

  if (uniqueUrls.length === 0) {
    return { map, blobUrls };
  }

  for (const url of uniqueUrls) {
    const lower = url.toLowerCase();
    if (lower.startsWith('https://') || lower.startsWith('http://')) {
      map[url] = url;
    }
  }

  const localPaths = uniqueUrls.filter((u) => u.startsWith('/api/storage/files/'));
  if (localPaths.length > 0) {
    const signed = await fetchSignedPreviewUrls(localPaths);
    for (const path of localPaths) {
      if (signed[path]) {
        map[path] = signed[path];
      }
    }
  }

  const dataUrls = uniqueUrls.filter((u) => u.toLowerCase().startsWith('data:'));
  for (const dataUrl of dataUrls) {
    try {
      const blob = await fetchAttachmentBlob(dataUrl);
      const objectUrl = URL.createObjectURL(blob);
      blobUrls.push(objectUrl);
      map[dataUrl] = objectUrl;
    } catch {
      // Ignore unreadable legacy data URLs
    }
  }

  return { map, blobUrls };
}

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'ods',
  'odt',
  'txt',
  'csv',
]);

const ALLOWED_UPLOAD_MIME_PREFIXES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.oasis.opendocument.',
  'text/plain',
  'text/csv',
];

export const SAFE_FILE_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.ods,.odt,.txt,.csv';

export function isAllowedUploadFile(
  file: File,
  maxBytes = 10 * 1024 * 1024
): { ok: boolean; error?: string } {
  if (!file) {
    return { ok: false, error: 'Файл не выбран' };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return { ok: false, error: `Размер файла превышает ${maxMb} МБ` };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Недопустимый формат файла. Разрешены PDF, изображения (PNG/JPG/WEBP) и документы Office/TXT/CSV.',
    };
  }

  const mime = (file.type || '').toLowerCase();
  if (mime) {
    if (mime.includes('html') || mime.includes('svg') || mime.includes('javascript')) {
      return { ok: false, error: 'Загрузка исполняемых и HTML/SVG файлов запрещена.' };
    }
    const mimeOk =
      mime === 'application/octet-stream' ||
      ALLOWED_UPLOAD_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
    if (!mimeOk) {
      return { ok: false, error: `Недопустимый тип файла (${mime}).` };
    }
  }

  return { ok: true };
}

export function sanitizeSpreadsheetCell<T>(value: T): T | string {
  if (typeof value !== 'string') return value;
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - (maxUint32 % maxExclusive);
  const buf = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return val % maxExclusive;
}

export function generateSecureNumericId(digits = 4): string {
  const min = Math.pow(10, digits - 1);
  const span = Math.pow(10, digits) - min;
  return String(min + secureRandomInt(span));
}

export function generateSecurePassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;

  const targetLen = Math.max(length, 10);
  const chars: string[] = [
    upper[secureRandomInt(upper.length)],
    lower[secureRandomInt(lower.length)],
    digits[secureRandomInt(digits.length)],
    symbols[secureRandomInt(symbols.length)],
  ];

  while (chars.length < targetLen) {
    chars.push(all[secureRandomInt(all.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export async function getAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Proceed without token; server will reject protected endpoints with 401
    }
  }
  return headers;
}
