import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Check,
  Upload,
  Camera,
  FileText,
  Truck,
  AlertTriangle,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import {
  db,
  storage,
  collection,
  addDoc,
  doc,
  updateDoc,
  writeBatch,
  ref,
  uploadBytes,
  getDownloadURL,
} from '../lib/localClient';
import { createNotification } from '../lib/notifications';
import { toast } from 'react-hot-toast';
import { cn, isAllowedUploadFile, SAFE_FILE_ACCEPT } from '../lib/utils';

interface DeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: any;
  items: any[];
  profile: any;
}

type DeliveryMode = 'full' | 'partial' | 'force_close';

export default function DeliveryModal({ isOpen, onClose, request, items, profile }: DeliveryModalProps) {
  const isAlreadyPartial = request?.status === 'partial';
  const [mode, setMode] = useState<DeliveryMode>('full');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [deltaQuantities, setDeltaQuantities] = useState<Record<string, number>>({});
  const [forceCloseReason, setForceCloseReason] = useState('');
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [updNumber, setUpdNumber] = useState('');
  const [updDate, setUpdDate] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setMode(request?.status === 'partial' ? 'partial' : 'full');
    setForceCloseReason('');
    setUpdNumber('');
    setUpdDate(new Date().toISOString().split('T')[0]);

    if (items) {
      const qs: Record<string, number> = {};
      const ids: string[] = [];
      items.forEach((item) => {
        const ordered = Number(item.quantity) || 0;
        const prevDelivered = Number(item.actualDeliveredQuantity) || 0;
        const remaining = Math.max(0, Math.round((ordered - prevDelivered) * 10000) / 10000);
        qs[item.id] = remaining;
        if (remaining > 0) {
          ids.push(item.id);
        }
      });
      setDeltaQuantities(qs);
      setSelectedItemIds(ids);
    }
  }, [isOpen, request?.id, request?.status, items]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const validation = isAllowedUploadFile(file);
      if (!validation.ok) {
        toast.error(validation.error);
        e.target.value = '';
        return;
      }
      setAttachment(file);

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }

      if (file.type.startsWith('image/') || file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setPreviewUrl(null);
      }
    }
  };

  const handleClearAttachment = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleClose = () => {
    handleClearAttachment();
    setMode('full');
    setForceCloseReason('');
    setUpdNumber('');
    setUpdDate('');
    onClose();
  };

  const uploadAttachmentRecord = async (file: File) => {
    const fileToBase64 = (f: File): Promise<string> =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });

    const compressImage = async (f: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = new Image();
          img.src = event.target?.result as string;
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            const MAX_DIM = 1200;
            if (width > MAX_DIM || height > MAX_DIM) {
              if (width > height) {
                height = Math.round((height * MAX_DIM) / width);
                width = MAX_DIM;
              } else {
                width = Math.round((width * MAX_DIM) / height);
                height = MAX_DIM;
              }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(event.target?.result as string);
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.7));
          };
          img.onerror = () => resolve(event.target?.result as string);
        };
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });

    let finalFileUrl = '';
    try {
      const fileRef = ref(storage, `requests/${request.id}/upd_${Date.now()}_${file.name}`);
      const uploadResult = await Promise.race([
        uploadBytes(fileRef, file),
        new Promise<any>((_, reject) =>
          setTimeout(() => reject(new Error('Время ожидания загрузки истекло')), 3000)
        ),
      ]);
      finalFileUrl = await Promise.race([
        getDownloadURL(uploadResult.ref),
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error('Время ожидания получения ссылки истекло')), 1500)
        ),
      ]);
    } catch (uploadError: any) {
      console.warn('Error uploading UPD to storage, fallback Base64 used:', uploadError);
      if (file.type.startsWith('image/')) {
        finalFileUrl = await compressImage(file);
        if (finalFileUrl.length > 950 * 1024) {
          throw new Error('Размер изображения слишком велик даже после сжатия (максимум 700 KB).');
        }
      } else if (file.size < 700 * 1024) {
        finalFileUrl = await fileToBase64(file);
      } else {
        throw new Error('Размер файла превышает лимит 700 KB. Пожалуйста, выберите файл меньшего размера.');
      }
    }

    await addDoc(collection(db, `requests/${request.id}/attachments`), {
      name: file.name,
      type: file.type,
      size: file.size,
      url: finalFileUrl,
      fileUrl: finalFileUrl,
      updNumber: updNumber.trim(),
      updDate: updDate.trim(),
      uploadedBy: profile?.fullName || 'Пользователь',
      uploadedById: profile?.uid || 'user',
      createdAt: new Date().toISOString(),
      category: 'upd',
    });
  };

  const handleSubmit = async () => {
    const isSuperAdmin = profile?.role === 'super_admin';

    if (mode !== 'force_close') {
      if (!attachment && !isSuperAdmin) {
        toast.error('Пожалуйста, загрузите подтверждающий документ (УПД)');
        return;
      }
    } else {
      if (!attachment && !forceCloseReason.trim() && !isAlreadyPartial && !isSuperAdmin) {
        toast.error('Укажите причину принудительного закрытия или прикрепите документ');
        return;
      }
      if (isAlreadyPartial && !attachment && !forceCloseReason.trim() && !isSuperAdmin) {
        toast.error('Укажите причину закрытия остатка (или прикрепите документ)');
        return;
      }
    }

    const computedItems = items.map((item) => {
      const ordered = Number(item.quantity) || 0;
      const prevDelivered = Number(item.actualDeliveredQuantity) || 0;
      const deltaRaw = selectedItemIds.includes(item.id) ? deltaQuantities[item.id] : 0;
      const delta = Number.isFinite(deltaRaw) ? Math.max(0, Number(deltaRaw)) : 0;
      const nextDelivered =
        mode === 'full'
          ? ordered
          : mode === 'partial'
          ? Math.round((prevDelivered + delta) * 10000) / 10000
          : prevDelivered;
      const isDone = ordered <= 0 ? true : nextDelivered >= ordered - 1e-6;
      return {
        item,
        ordered,
        prevDelivered,
        delta,
        nextDelivered,
        isDone,
      };
    });

    if (mode === 'partial' && items.length > 0) {
      const hasAnyDelta = computedItems.some((c) => c.delta > 0);
      if (!hasAnyDelta) {
        toast.error('Укажите принимаемое сейчас количество хотя бы по одной позиции');
        return;
      }
    }

    setLoading(true);
    try {
      const nowIso = new Date().toISOString();

      // Upload attachment first so a storage error does not advance status silently
      if (attachment) {
        await uploadAttachmentRecord(attachment);
      } else if (isSuperAdmin && mode !== 'force_close') {
        await addDoc(collection(db, `requests/${request.id}/attachments`), {
          name: 'УПД_Подтверждено_Супер_Админом.txt',
          type: 'text/plain',
          size: 0,
          url: '',
          fileUrl: '',
          updNumber: updNumber.trim(),
          updDate: updDate.trim(),
          uploadedBy: profile?.fullName || 'Супер Админ',
          uploadedById: profile?.uid || 'super_admin',
          createdAt: nowIso,
          category: 'upd',
        });
      }

      const requestRef = doc(db, 'requests', request.id);
      const userDisplayName = profile?.fullName || 'Сотрудник';
      const userUid = profile?.uid || 'user';

      if (mode === 'full') {
        if (items.length > 0) {
          const batch = writeBatch(db);
          computedItems.forEach(({ item, ordered }) => {
            batch.update(doc(db, `requests/${request.id}/items`, item.id), {
              actualDeliveredQuantity: ordered,
              isDelivered: true,
            });
          });
          await batch.commit();
        }

        await updateDoc(requestRef, {
          status: 'delivered',
          deliveredAt: nowIso,
          updatedAt: nowIso,
          deliveryType: isAlreadyPartial ? 'partial_completed' : 'full',
          forceClosed: false,
          deliveredBy: userDisplayName,
          deliveredById: userUid,
        });

        await addDoc(collection(db, `requests/${request.id}/logs`), {
          userId: userUid,
          userName: userDisplayName,
          action: 'поставка',
          details: isAlreadyPartial
            ? 'Принят остаток по УПД — заявка выполнена на 100%'
            : 'Полная поставка (100% УПД)',
          createdAt: nowIso,
        });

        toast.success(isAlreadyPartial ? 'Остаток принят, заявка закрыта на 100%!' : 'Заявка принята 100%');
      } else if (mode === 'partial') {
        const batch = writeBatch(db);
        computedItems.forEach(({ item, nextDelivered, isDone }) => {
          batch.update(doc(db, `requests/${request.id}/items`, item.id), {
            actualDeliveredQuantity: nextDelivered,
            isDelivered: isDone,
          });
        });
        await batch.commit();

        const allComplete = computedItems.length > 0 && computedItems.every((c) => c.isDone);
        const acceptedSummary = computedItems
          .filter((c) => c.delta > 0)
          .slice(0, 5)
          .map((c) => `${c.item.materialName}: +${c.delta} ${c.item.unit || 'шт'} (итого ${c.nextDelivered}/${c.ordered})`)
          .join('; ');

        if (allComplete) {
          await updateDoc(requestRef, {
            status: 'delivered',
            deliveredAt: nowIso,
            lastPartialDeliveryAt: nowIso,
            updatedAt: nowIso,
            deliveryType: isAlreadyPartial ? 'partial_completed' : 'full',
            forceClosed: false,
            deliveredBy: userDisplayName,
            deliveredById: userUid,
          });

          await addDoc(collection(db, `requests/${request.id}/logs`), {
            userId: userUid,
            userName: userDisplayName,
            action: 'довоз (100%)',
            details: `Довоз завершил поставку на 100%: ${acceptedSummary}`,
            createdAt: nowIso,
          });

          toast.success('Довоз завершил поставку на 100%!');
        } else {
          await updateDoc(requestRef, {
            status: 'partial',
            lastPartialDeliveryAt: nowIso,
            updatedAt: nowIso,
            deliveryType: 'partial',
            lastDeliveredBy: userDisplayName,
            lastDeliveredById: userUid,
          });

          await addDoc(collection(db, `requests/${request.id}/logs`), {
            userId: userUid,
            userName: userDisplayName,
            action: isAlreadyPartial ? 'довоз' : 'частичная поставка',
            details: `Принято по УПД: ${acceptedSummary}`,
            createdAt: nowIso,
          });

          toast.success('Принята частичная поставка. Остаток к довозу сохранен.');
        }
      } else {
        // force_close
        const batch = writeBatch(db);
        computedItems.forEach(({ item, prevDelivered, isDone }) => {
          batch.update(doc(db, `requests/${request.id}/items`, item.id), {
            actualDeliveredQuantity: prevDelivered,
            isDelivered: isDone,
          });
        });
        await batch.commit();

        const reasonClean = forceCloseReason.trim() || 'Закрыто принудительно без довоза остатка';
        const shortfallSummary = computedItems
          .filter((c) => !c.isDone)
          .slice(0, 5)
          .map((c) => `${c.item.materialName} (${c.prevDelivered}/${c.ordered} ${c.item.unit || 'шт'})`)
          .join(', ');

        await updateDoc(requestRef, {
          status: 'delivered',
          deliveredAt: nowIso,
          updatedAt: nowIso,
          deliveryType: 'forced_close',
          forceClosed: true,
          forceCloseReason: reasonClean,
          deliveredBy: userDisplayName,
          deliveredById: userUid,
        });

        await addDoc(collection(db, `requests/${request.id}/logs`), {
          userId: userUid,
          userName: userDisplayName,
          action: 'принудительное закрытие',
          details: shortfallSummary
            ? `Закрыто без довоза. Причина: ${reasonClean}. Позиции с остатком: ${shortfallSummary}`
            : `Закрыто принудительно. Причина: ${reasonClean}`,
          createdAt: nowIso,
        });

        toast.success('Заявка закрыта принудительно без довоза остатка');
      }

      // Notify request author
      const effCompanyId = request?.companyId || profile?.companyId || '';
      if (request?.authorId && request.authorId !== profile?.uid && effCompanyId) {
        const title =
          mode === 'force_close'
            ? `Заявка №${request.number || ''} закрыта без довоза`
            : mode === 'partial'
            ? `Принята поставка по заявке №${request.number || ''}`
            : `Заявка №${request.number || ''} доставлена на 100%`;
        await createNotification({
          userId: request.authorId,
          companyId: effCompanyId,
          type: 'status_change',
          title,
          message: `Принял(а): ${userDisplayName}`,
          link: `/requests/${request.id}`,
        });
      }

      handleClose();
    } catch (e: any) {
      toast.error('Ошибка сохранения: ' + (e?.message || 'Неизвестная ошибка'));
    } finally {
      setLoading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!isOpen) return null;

  const canSubmit =
    !loading &&
    (mode === 'force_close'
      ? Boolean(attachment || forceCloseReason.trim() || profile?.role === 'super_admin')
      : Boolean(attachment || profile?.role === 'super_admin'));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className={cn(
          'bg-white dark:bg-slate-900 w-full rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-100 dark:border-slate-800 transition-all duration-300',
          previewUrl ? 'max-w-5xl' : 'max-w-2xl'
        )}
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-850/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-100 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 rounded-xl">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-wider">
                {isAlreadyPartial ? 'Приёмка довоза / Закрытие' : 'Подтверждение поставки'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Заявка №{request?.number || ''}
                {isAlreadyPartial && ' • Статус: Частично доставлено'}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic Split Screen Body */}
        <div
          className={cn(
            'flex flex-col md:flex-row flex-1 overflow-hidden min-h-0',
            previewUrl ? 'divide-y md:divide-y-0 md:divide-x md:divide-slate-200 dark:md:divide-slate-800' : ''
          )}
        >
          {/* Left Pane: Scrollable Form Controls */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Delivery Mode Selector */}
            <div className="space-y-2.5">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                Режим приёмки
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setMode('full')}
                  className={cn(
                    'py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer',
                    mode === 'full'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  {isAlreadyPartial ? 'Довезти всё (100%)' : 'Полная (100%)'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('partial')}
                  className={cn(
                    'py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer',
                    mode === 'partial'
                      ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-sky-300 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  {isAlreadyPartial ? 'Довоз частями' : 'Частичная поставка'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('force_close')}
                  className={cn(
                    'py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1',
                    mode === 'force_close'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  )}
                >
                  <Lock className="w-3 h-3" />
                  <span>Закрыть без довоза</span>
                </button>
              </div>
            </div>

            {/* Forced Close Explanation */}
            {mode === 'force_close' && (
              <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900 dark:text-amber-200 font-semibold leading-relaxed">
                    Заявка будет переведена в статус «Доставлено (Закрыто принудительно)». Уже принятые объемы по позициям сохранятся как факт поставки, а остаток больше не будет числиться к довозу.
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-amber-800 dark:text-amber-300 uppercase tracking-widest block">
                    Причина закрытия без довоза {attachment ? '(необязательно при наличии файла)' : '*'}
                  </label>
                  <textarea
                    value={forceCloseReason}
                    onChange={(e) => setForceCloseReason(e.target.value)}
                    rows={2}
                    placeholder="Напр.: Поставщик отменил остаток, закроем новой заявкой"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}

            {/* Main action block: Upload UPD or Take Photo */}
            <div className="space-y-3">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                {mode === 'force_close'
                  ? 'Подтверждающий документ / акт (опционально)'
                  : 'Загрузить УПД (Подтверждающий документ)'}{' '}
                {mode !== 'force_close' && <span className="text-red-500">*</span>}
              </span>

              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    'p-5 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer active:scale-95 group text-center',
                    attachment && !previewUrl
                      ? 'border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  )}
                >
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                    <Upload className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold block">С ПК</span>
                  <span className="text-[10px] opacity-75 font-medium block">Выберите PDF или фото</span>
                </button>

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className={cn(
                    'p-5 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer active:scale-95 group text-center',
                    previewUrl
                      ? 'border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  )}
                >
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                    <Camera className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold block">Сделать фото</span>
                  <span className="text-[10px] opacity-75 font-medium block">Камера устройства</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept={SAFE_FILE_ACCEPT}
                className="hidden"
                onChange={handleFileSelect}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>

            {/* UPD Metadata: Number & Date */}
            {(mode !== 'force_close' || attachment) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50/70 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 rounded-2xl">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                    № УПД
                  </label>
                  <input
                    type="text"
                    value={updNumber}
                    onChange={(e) => setUpdNumber(e.target.value)}
                    placeholder="Например, 1245/А"
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500 transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                    Дата УПД
                  </label>
                  <input
                    type="date"
                    value={updDate}
                    onChange={(e) => setUpdDate(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500 transition-all cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Uploaded File Details */}
            <AnimatePresence>
              {attachment && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex flex-col md:flex-row gap-4 p-4 bg-slate-50 dark:bg-slate-850/40 border border-slate-100 dark:border-slate-800 rounded-2xl"
                >
                  {previewUrl && attachment.type.startsWith('image/') ? (
                    <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900">
                      <img src={previewUrl} alt="UPD Snapshot" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0">
                      <FileText className="w-8 h-8 text-slate-400" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-widest flex items-center gap-1.5 mb-1">
                      <Check className="w-3.5 h-3.5" /> Файл прикреплен
                    </span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate block">{attachment.name}</span>
                    <span className="text-xs text-slate-400 mt-1">Размер: {formatFileSize(attachment.size)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearAttachment}
                    className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-all cursor-pointer self-center"
                    title="Удалить файл"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Partial / Shortfall Item List */}
            <AnimatePresence>
              {(mode === 'partial' || mode === 'force_close') && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden space-y-3"
                >
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                    Позиции заявки ({items.length})
                  </span>
                  <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1.5 custom-scrollbar">
                    {items.map((item) => {
                      const ordered = Number(item.quantity) || 0;
                      const prevDelivered = Number(item.actualDeliveredQuantity) || 0;
                      const remaining = Math.max(0, Math.round((ordered - prevDelivered) * 10000) / 10000);
                      const isDone = ordered <= 0 || remaining <= 1e-6;
                      const unit = item.unit || 'шт';
                      const isChecked = selectedItemIds.includes(item.id);

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            'flex flex-col p-4 border rounded-2xl transition-all',
                            isDone
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-900/40'
                              : isChecked && mode === 'partial'
                              ? 'bg-sky-50/40 dark:bg-sky-950/10 border-sky-200 dark:border-sky-900/50 shadow-sm'
                              : 'bg-slate-50 dark:bg-slate-800/10 border-slate-100 dark:border-slate-800'
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 block">{item.materialName}</span>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                                <span>
                                  Заказано: <strong className="text-slate-800 dark:text-slate-200">{ordered}</strong> {unit}
                                </span>
                                <span>
                                  Принято ранее: <strong className="text-sky-600 dark:text-sky-400">{prevDelivered}</strong> {unit}
                                </span>
                                {!isDone && (
                                  <span>
                                    Остаток: <strong className="text-amber-600 dark:text-amber-400">{remaining}</strong> {unit}
                                  </span>
                                )}
                              </div>
                            </div>
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase shrink-0">
                                <CheckCircle2 className="w-3 h-3" /> 100%
                              </span>
                            ) : mode === 'partial' ? (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) setSelectedItemIds((prev) => [...prev, item.id]);
                                  else setSelectedItemIds((prev) => prev.filter((i) => i !== item.id));
                                }}
                                className="w-5 h-5 rounded-md border-slate-300 dark:border-slate-700 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"
                              />
                            ) : null}
                          </div>

                          {mode === 'partial' && !isDone && isChecked && (
                            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                                Принять сейчас (+ к ранее принятому):
                              </span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={deltaQuantities[item.id] ?? remaining}
                                  onChange={(e) => {
                                    const parsed = parseFloat(e.target.value);
                                    setDeltaQuantities((prev) => ({
                                      ...prev,
                                      [item.id]: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                                    }));
                                  }}
                                  className="w-24 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-right font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500 font-mono tabular-nums"
                                />
                                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{unit}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Pane: Live Document View Block */}
          {previewUrl && attachment && (
            <div className="w-full md:w-1/2 bg-slate-50 dark:bg-slate-950/20 p-6 flex flex-col h-[45vh] md:h-auto overflow-hidden">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-3.5 select-none">
                Интерактивный предпросмотр УПД
              </span>
              <div className="flex-1 min-h-0 w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-inner relative">
                {attachment.type === 'application/pdf' || attachment.name.toLowerCase().endsWith('.pdf') ? (
                  <iframe src={previewUrl} className="w-full h-full rounded-2xl border-0" title="УПД PDF предпросмотр" />
                ) : (
                  <div className="w-full h-full p-3 flex items-center justify-center bg-slate-100/50 dark:bg-slate-900/50">
                    <img
                      src={previewUrl}
                      alt="УПД Изображение"
                      className="max-w-full max-h-full object-contain rounded-xl shadow-sm"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-6 py-2.5 text-xs font-black uppercase tracking-wider text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            Отмена
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={cn(
              'px-8 py-3 text-white rounded-2xl font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xl active:scale-95 flex items-center gap-2 cursor-pointer',
              mode === 'force_close'
                ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                : 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/20'
            )}
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                {mode === 'force_close' ? <Lock className="w-4 h-4" /> : <Check className="w-4 h-4 font-bold" />}
                <span>
                  {mode === 'force_close'
                    ? 'Закрыть без довоза'
                    : mode === 'partial'
                    ? isAlreadyPartial
                      ? 'Принять довоз'
                      : 'Принять частично'
                    : 'Подтвердить 100%'}
                </span>
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
