import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Paperclip,
  FileText,
  Download,
  X,
  Image as ImageIcon,
  ZoomIn,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  db,
  storage,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  getDocs,
  ref,
  uploadBytes,
  getDownloadURL,
} from '../lib/localClient';
import { createNotification } from '../lib/notifications';
import { toast } from 'react-hot-toast';
import { cn, isAllowedUploadFile, SAFE_FILE_ACCEPT } from '../lib/utils';

export interface RequestChatMessage {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderPosition?: string;
  senderRole?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentSize?: number;
  createdAt: string;
}

interface RequestChatPanelProps {
  requestId: string;
  requestNumber?: string;
  requestTitle?: string;
  companyId?: string;
  authorId?: string;
  assigneeId?: string;
  profile: any;
  className?: string;
}

const CHAT_SIZE_STORAGE_KEY = 'snab_request_chat_size_v1';
const MIN_CHAT_HEIGHT = 280;
const MIN_CHAT_WIDTH = 320;
const DEFAULT_COMPACT_WIDTH = 360;

function getDefaultCompactHeight(): number {
  if (typeof window === 'undefined') return 430;
  // Leaves room for top bars, request header, and bottom dock on 16" monitors
  return Math.max(300, Math.min(450, window.innerHeight - 320));
}

function getExpandedDimensions(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 520, height: 680 };
  const maxWidth = Math.max(420, Math.min(600, Math.round(window.innerWidth * 0.44)));
  const maxHeight = Math.max(500, Math.min(760, window.innerHeight - 160));
  return { width: maxWidth, height: maxHeight };
}

function clampDimensions(width: number, height: number): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return {
      width: Math.max(MIN_CHAT_WIDTH, Math.min(620, width)),
      height: Math.max(MIN_CHAT_HEIGHT, Math.min(760, height)),
    };
  }
  const maxW = Math.max(MIN_CHAT_WIDTH, Math.min(640, Math.round(window.innerWidth * 0.5)));
  const maxH = Math.max(MIN_CHAT_HEIGHT, Math.round(window.innerHeight * 0.84));
  return {
    width: Math.round(Math.max(MIN_CHAT_WIDTH, Math.min(maxW, width))),
    height: Math.round(Math.max(MIN_CHAT_HEIGHT, Math.min(maxH, height))),
  };
}

function loadSavedChatSize(): { width: number; height: number; expanded: boolean } {
  const compactH = getDefaultCompactHeight();
  try {
    const raw = localStorage.getItem(CHAT_SIZE_STORAGE_KEY);
    if (!raw) {
      return { width: DEFAULT_COMPACT_WIDTH, height: compactH, expanded: false };
    }
    const parsed = JSON.parse(raw);
    const w = typeof parsed.width === 'number' ? parsed.width : DEFAULT_COMPACT_WIDTH;
    const h = typeof parsed.height === 'number' ? parsed.height : compactH;
    const clamped = clampDimensions(w, h);
    return {
      width: clamped.width,
      height: clamped.height,
      expanded: Boolean(parsed.expanded),
    };
  } catch {
    return { width: DEFAULT_COMPACT_WIDTH, height: compactH, expanded: false };
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDayLabel(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (sameDay(d, now)) return 'Сегодня';
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (sameDay(d, yesterday)) return 'Вчера';
    return d.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: 'long',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  } catch {
    return '';
  }
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

function isSafeAttachmentUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('/api/storage/files/') || url.startsWith('https://') || url.startsWith('http://');
}

export default function RequestChatPanel({
  requestId,
  requestNumber,
  requestTitle,
  companyId,
  authorId,
  assigneeId,
  profile,
  className,
}: RequestChatPanelProps) {
  const [messages, setMessages] = useState<RequestChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);

  // Resizable dimensions state
  const [chatSize, setChatSize] = useState(() => loadSavedChatSize());
  const [isResizing, setIsResizing] = useState(false);

  const panelRef = useRef<HTMLElement>(null);
  const listEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const adminIdsCacheRef = useRef<string[] | null>(null);

  // Sync CSS custom properties on the panel element (no inline style prop needed)
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    el.style.setProperty('--chat-w', `${chatSize.width}px`);
    el.style.setProperty('--chat-h', `${chatSize.height}px`);
  }, [chatSize.width, chatSize.height]);

  // Persist user's chosen size in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_SIZE_STORAGE_KEY, JSON.stringify(chatSize));
    } catch {
      // Ignore storage errors
    }
  }, [chatSize]);

  // Keep dimensions safely clamped if the browser window is resized
  useEffect(() => {
    const handleWindowResize = () => {
      setChatSize((prev) => {
        const clamped = clampDimensions(prev.width, prev.height);
        if (clamped.width === prev.width && clamped.height === prev.height) return prev;
        return { ...prev, ...clamped };
      });
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  const handleToggleExpand = useCallback(() => {
    setChatSize((prev) => {
      if (prev.expanded) {
        return {
          width: DEFAULT_COMPACT_WIDTH,
          height: getDefaultCompactHeight(),
          expanded: false,
        };
      }
      const exp = getExpandedDimensions();
      return {
        width: exp.width,
        height: exp.height,
        expanded: true,
      };
    });
  }, []);

  const handleResetCompact = useCallback(() => {
    setChatSize({
      width: DEFAULT_COMPACT_WIDTH,
      height: getDefaultCompactHeight(),
      expanded: false,
    });
  }, []);

  // Drag-resize handler (supports both corner grip and left-edge width rail)
  const startResize = useCallback(
    (mode: 'corner' | 'left', e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      const startW = chatSize.width;
      const startH = chatSize.height;

      setIsResizing(true);
      document.body.classList.add('select-none');

      const onPointerMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        let nextW = startW;
        let nextH = startH;

        if (mode === 'left') {
          // Left border: dragging left widens the right-docked chat panel
          nextW = startW - dx;
        } else {
          // Bottom-right corner grip: drag down/up for height, left/right for width
          nextH = startH + dy;
          nextW = startW + dx;
        }

        const clamped = clampDimensions(nextW, nextH);
        const expandedThreshold = getDefaultCompactHeight() + 80;
        setChatSize({
          width: clamped.width,
          height: clamped.height,
          expanded: clamped.height > expandedThreshold || clamped.width > DEFAULT_COMPACT_WIDTH + 60,
        });
      };

      const onPointerUp = () => {
        setIsResizing(false);
        document.body.classList.remove('select-none');
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    [chatSize.width, chatSize.height]
  );

  // Subscribe to real-time messages for this request
  useEffect(() => {
    if (!requestId || requestId === 'new') return;
    setLoading(true);

    const q = query(
      collection(db, `requests/${requestId}/messages`),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const next: RequestChatMessage[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RequestChatMessage, 'id'>),
        }));
        setMessages(next);
        setLoading(false);
      },
      (err) => {
        console.error('Request chat listener error:', err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [requestId]);

  // Auto-scroll to latest message
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  // Clean up object URL on unmount or file change
  useEffect(() => {
    return () => {
      if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    };
  }, [pendingPreview]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = isAllowedUploadFile(file);
    if (!validation.ok) {
      toast.error(validation.error);
      e.target.value = '';
      return;
    }
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(file);
    if (file.type.startsWith('image/')) {
      setPendingPreview(URL.createObjectURL(file));
    } else {
      setPendingPreview(null);
    }
  };

  const clearPendingFile = () => {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingPreview(null);
    setPendingFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const notifyParticipants = async (messageSummary: string) => {
    const effectiveCompanyId = companyId || profile?.companyId || '';
    if (!effectiveCompanyId || !profile?.uid) return;

    try {
      const recipientIds = new Set<string>();
      if (authorId) recipientIds.add(authorId);
      if (assigneeId) recipientIds.add(assigneeId);

      messages.forEach((m) => {
        if (m.senderId) recipientIds.add(m.senderId);
      });

      if (!adminIdsCacheRef.current) {
        const adminSnap = await getDocs(
          query(
            collection(db, 'users'),
            where('companyId', '==', effectiveCompanyId),
            where('role', '==', 'admin')
          )
        );
        adminIdsCacheRef.current = adminSnap.docs.map((d) => d.id);
      }
      adminIdsCacheRef.current.forEach((uid) => recipientIds.add(uid));

      recipientIds.delete(profile.uid);
      if (recipientIds.size === 0) return;

      const title = requestNumber
        ? `Чат по заявке №${requestNumber}`
        : 'Новое сообщение в чате заявки';
      const senderLabel = profile.fullName || 'Сотрудник';
      const reqLabel = requestTitle ? ` (${requestTitle})` : '';
      const trimmedSummary =
        messageSummary.length > 120 ? `${messageSummary.slice(0, 117)}...` : messageSummary;

      await Promise.all(
        Array.from(recipientIds).map((uid) =>
          createNotification({
            userId: uid,
            companyId: effectiveCompanyId,
            type: 'info',
            title,
            message: `${senderLabel}${reqLabel}: ${trimmedSummary}`,
            link: `/requests/${requestId}`,
          })
        )
      );
    } catch (err) {
      console.error('Failed to send chat notifications:', err);
    }
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed && !pendingFile) return;
    if (!profile?.uid || sending) return;

    setSending(true);
    try {
      let attachmentUrl = '';
      let attachmentName = '';
      let attachmentType = '';
      let attachmentSize = 0;

      if (pendingFile) {
        const storagePath = `requests/${requestId}/chat_${Date.now()}_${pendingFile.name}`;
        const uploadRes = await uploadBytes(ref(storage, storagePath), pendingFile);
        attachmentUrl = await getDownloadURL(uploadRes.ref);
        attachmentName = pendingFile.name;
        attachmentType = pendingFile.type || '';
        attachmentSize = pendingFile.size || 0;
      }

      const nowIso = new Date().toISOString();
      await addDoc(collection(db, `requests/${requestId}/messages`), {
        text: trimmed,
        senderId: profile.uid,
        senderName: profile.fullName || profile.email || 'Сотрудник',
        senderPosition: profile.position || '',
        senderRole: profile.role || 'employee',
        companyId: companyId || profile.companyId || '',
        ...(attachmentUrl
          ? { attachmentUrl, attachmentName, attachmentType, attachmentSize }
          : {}),
        createdAt: nowIso,
      });

      const summary = trimmed || (attachmentName ? `Файл: ${attachmentName}` : 'Вложение');
      setText('');
      clearPendingFile();

      void notifyParticipants(summary);
    } catch (err: any) {
      console.error('Failed to send chat message:', err);
      toast.error('Не удалось отправить сообщение: ' + (err?.message || 'Ошибка'));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const groupedMessages = useMemo(() => {
    const out: Array<{ type: 'day'; key: string; label: string } | { type: 'msg'; msg: RequestChatMessage }> = [];
    let lastDay = '';
    for (const msg of messages) {
      const dayKey = msg.createdAt ? msg.createdAt.slice(0, 10) : '';
      if (dayKey && dayKey !== lastDay) {
        lastDay = dayKey;
        out.push({ type: 'day', key: `day-${dayKey}`, label: formatDayLabel(msg.createdAt) });
      }
      out.push({ type: 'msg', msg });
    }
    return out;
  }, [messages]);

  return (
    <aside
      ref={panelRef}
      className={cn(
        'relative bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden w-full xl:w-[var(--chat-w,360px)] h-[var(--chat-h,430px)] shrink-0',
        isResizing && 'ring-2 ring-primary-500/40',
        className
      )}
    >
      {/* Left-edge width resize rail (desktop) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Изменить ширину чата"
        onPointerDown={(e) => startResize('left', e)}
        onDoubleClick={handleResetCompact}
        title="Потяните, чтобы изменить ширину чата (двойной клик — сбросить)"
        className="hidden xl:block absolute left-0 top-4 bottom-4 w-1.5 cursor-ew-resize z-20 hover:bg-primary-500/30 transition-colors rounded-r"
      />

      {/* Chat Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-slate-50/50 dark:bg-slate-950/30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight truncate">
              Чат по заявке
            </h3>
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
              Переписка, правки и фото с объекта
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {messages.length}
          </span>
          <button
            type="button"
            onClick={handleToggleExpand}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title={chatSize.expanded ? 'Свернуть окно чата' : 'Развернуть окно чата'}
            aria-label={chatSize.expanded ? 'Свернуть окно чата' : 'Развернуть окно чата'}
          >
            {chatSize.expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 space-y-3 bg-slate-50/30 dark:bg-slate-950/20">
        {loading ? (
          <div className="h-full flex items-center justify-center py-8">
            <div className="w-6 h-6 border-2 border-primary-500/30 border-t-primary-600 rounded-full animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 space-y-2">
            <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Сообщений пока нет
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed max-w-[240px]">
              Напишите уточнение по заявке или прикрепите фото с объекта — переписка сохранится в истории, а коллеги получат уведомление.
            </p>
          </div>
        ) : (
          groupedMessages.map((entry) => {
            if (entry.type === 'day') {
              return (
                <div key={entry.key} className="flex items-center justify-center py-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {entry.label}
                  </span>
                </div>
              );
            }

            const { msg } = entry;
            const isOwn = msg.senderId === profile?.uid;
            const hasSafeAttachment = isSafeAttachmentUrl(msg.attachmentUrl);
            const isImage =
              hasSafeAttachment &&
              ((msg.attachmentType || '').startsWith('image/') ||
                /\.(png|jpe?g|webp|gif)$/i.test(msg.attachmentName || ''));

            return (
              <div
                key={msg.id}
                className={cn('flex flex-col max-w-[90%]', isOwn ? 'ml-auto items-end' : 'mr-auto items-start')}
              >
                <div className={cn('flex items-center gap-1.5 mb-1 px-1', isOwn ? 'flex-row-reverse' : 'flex-row')}>
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {isOwn ? 'Вы' : msg.senderName}
                  </span>
                  {!isOwn && msg.senderPosition && (
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 truncate max-w-[130px]">
                      • {msg.senderPosition}
                    </span>
                  )}
                  <span className="text-[10px] font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                    {formatTime(msg.createdAt)}
                  </span>
                </div>

                <div
                  className={cn(
                    'rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-sm border space-y-2 break-words',
                    isOwn
                      ? 'bg-primary-900 dark:bg-primary-700 text-white border-primary-900 dark:border-primary-600 rounded-tr-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 rounded-tl-sm'
                  )}
                >
                  {hasSafeAttachment && isImage && msg.attachmentUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          url: msg.attachmentUrl!,
                          name: msg.attachmentName || 'Изображение',
                        })
                      }
                      className="block relative group rounded-xl overflow-hidden border border-black/10 dark:border-white/10 max-w-[230px] cursor-pointer"
                    >
                      <img
                        src={msg.attachmentUrl}
                        alt={msg.attachmentName || 'Вложение'}
                        className="max-h-44 w-auto object-cover block"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                        <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                      </span>
                    </button>
                  )}

                  {hasSafeAttachment && !isImage && msg.attachmentUrl && (
                    <a
                      href={msg.attachmentUrl}
                      download={msg.attachmentName || 'file'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        'flex items-center gap-2.5 p-2 rounded-xl border transition-colors',
                        isOwn
                          ? 'bg-white/10 border-white/20 hover:bg-white/20 text-white'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:border-primary-400 text-slate-800 dark:text-slate-100'
                      )}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-bold truncate block">
                          {msg.attachmentName || 'Документ'}
                        </span>
                        {msg.attachmentSize ? (
                          <span className={cn('text-[9px] block', isOwn ? 'text-white/75' : 'text-slate-400')}>
                            {formatFileSize(msg.attachmentSize)}
                          </span>
                        ) : null}
                      </div>
                      <Download className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    </a>
                  )}

                  {msg.text && (
                    <p className="whitespace-pre-wrap break-words font-medium">{msg.text}</p>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Composer */}
      <div className="p-3 pr-5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shrink-0 relative">
        {pendingFile && (
          <div className="flex items-center gap-2.5 p-2 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700">
            {pendingPreview ? (
              <img
                src={pendingPreview}
                alt="Preview"
                className="w-10 h-10 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700 text-sky-500">
                {pendingFile.type.startsWith('image/') ? (
                  <ImageIcon className="w-4 h-4" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                {pendingFile.name}
              </p>
              <p className="text-[10px] text-slate-400">{formatFileSize(pendingFile.size)}</p>
            </div>
            <button
              type="button"
              onClick={clearPendingFile}
              className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg transition-colors cursor-pointer"
              title="Убрать вложение"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            className="p-2 text-slate-500 hover:text-primary-600 dark:text-slate-400 dark:hover:text-primary-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0 cursor-pointer disabled:opacity-40"
            title="Прикрепить фото или файл"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={SAFE_FILE_ACCEPT}
            onChange={handleFilePick}
            className="hidden"
          />

          <textarea
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder="Написать сообщение..."
            className="flex-1 resize-none max-h-24 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 focus:border-primary-600 rounded-2xl px-3.5 py-2 text-xs font-medium outline-none transition-colors custom-scrollbar"
          />

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending || (!text.trim() && !pendingFile)}
            className="p-2 bg-primary-900 hover:opacity-90 text-white rounded-xl shadow-sm transition-all active:scale-95 shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center"
            title="Отправить сообщение (Enter)"
          >
            {sending ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Bottom-right corner drag-resize handle */}
        <div
          role="separator"
          aria-label="Изменить размер окна чата"
          onPointerDown={(e) => startResize('corner', e)}
          onDoubleClick={handleResetCompact}
          title="Потяните за угол, чтобы изменить размер чата (двойной клик — сбросить)"
          className="absolute right-1 bottom-1 w-5 h-5 flex items-end justify-end p-0.5 cursor-nwse-resize text-slate-300 hover:text-primary-600 dark:text-slate-600 dark:hover:text-primary-400 transition-colors z-20 touch-none"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M11 1L1 11M11 5.5L5.5 11M11 9.5L9.5 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {/* Lightbox for image preview */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full gap-4 text-white">
              <span className="text-xs font-bold truncate">{lightboxImage.name}</span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImage.url}
                  download={lightboxImage.name}
                  className="px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Скачать
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="p-1.5 bg-white/15 hover:bg-white/25 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.name}
              className="max-h-[80vh] max-w-full rounded-2xl shadow-2xl object-contain bg-black/40"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      )}
    </aside>
  );
}
