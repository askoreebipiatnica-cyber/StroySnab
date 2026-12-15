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

export function isSafeAttachmentUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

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
