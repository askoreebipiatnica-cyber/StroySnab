import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Check,
  Upload,
  Camera,
  FileText,
  Receipt,
  Coins,
} from 'lucide-react';
import {
  db,
  storage,
  collection,
  addDoc,
  doc,
  updateDoc,
  ref,
  uploadBytes,
  getDownloadURL,
} from '../lib/localClient';
import { createNotification } from '../lib/notifications';
import { toast } from 'react-hot-toast';
import { cn, isAllowedUploadFile, SAFE_FILE_ACCEPT } from '../lib/utils';
import { canProfileViewBudget, parseBudgetAmount } from '../lib/budget';

interface ProcurementModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: {
    id: string;
    status: string;
    number?: string;
    title?: string;
    authorId?: string;
    companyId?: string;
    workingById?: string;
    workingByName?: string;
    procurementUserId?: string;
    procurementUserName?: string;
    totalCost?: number;
  };
  profile: any;
  onSuccess?: () => void;
}

export default function ProcurementModal({ isOpen, onClose, request, profile, onSuccess }: ProcurementModalProps) {
  const canViewBudget = canProfileViewBudget(profile);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [docComment, setDocComment] = useState('');
  const [costInput, setCostInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCostInput(
        canViewBudget && request?.totalCost !== undefined && request?.totalCost !== null
          ? String(request.totalCost)
          : ''
      );
    }
  }, [isOpen, request?.id, request?.totalCost, canViewBudget]);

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
    setDocComment('');
    onClose();
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleSubmit = async () => {
    if (!attachment) {
      toast.error('Выберите файл счета или коммерческого предложения');
      return;
    }

    const assigneeId = request.workingById || request.procurementUserId || '';
    const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
    if (assigneeId && !isAdmin && assigneeId !== profile?.uid) {
      toast.error('Загружать счет или КП может только взявший заявку сотрудник или администратор');
      return;
    }

    setLoading(true);
    try {
      const nowIso = new Date().toISOString();

      // Upload bill / commercial proposal to local server storage
      const fileRef = ref(storage, `requests/${request.id}/bill_${Date.now()}_${attachment.name}`);
      const uploadResult = await uploadBytes(fileRef, attachment);
      const finalFileUrl = await getDownloadURL(uploadResult.ref);

      // Save attachment record in subcollection
      await addDoc(collection(db, `requests/${request.id}/attachments`), {
        name: attachment.name,
        type: attachment.type,
        size: attachment.size,
        url: finalFileUrl,
        fileUrl: finalFileUrl,
        comment: docComment.trim(),
        uploadedBy: profile?.fullName || 'Снабженец',
        uploadedById: profile?.uid || 'unknown',
        createdAt: nowIso,
        category: 'bill',
      });

      // Touch request updatedAt (preserve existing assignee, status, and save optional totalCost for budget-authorized callers)
      const updatePayload: Record<string, any> = {
        updatedAt: nowIso,
        hasBillAttachment: true,
      };
      if (canViewBudget) {
        const trimmedCost = costInput.trim();
        if (trimmedCost !== '') {
          const parsedCost = parseBudgetAmount(trimmedCost);
          if (parsedCost !== null) {
            updatePayload.totalCost = parsedCost;
          }
        }
      }

      await updateDoc(doc(db, 'requests', request.id), updatePayload);

      // Audit log
      const detailsText = docComment.trim()
        ? `Загружен счет/КП: ${attachment.name} (${docComment.trim()})`
        : `Загружен счет/КП: ${attachment.name}`;
      await addDoc(collection(db, `requests/${request.id}/logs`), {
        userId: profile?.uid || 'unknown',
        userName: profile?.fullName || 'Снабженец',
        action: 'счет / КП',
        details: detailsText,
        createdAt: nowIso,
      });

      // Notify request author if another user uploaded the invoice/quote
      const companyId = request.companyId || profile?.companyId || '';
      if (request.authorId && request.authorId !== profile?.uid && companyId) {
        await createNotification({
          userId: request.authorId,
          companyId,
          type: 'info',
          title: `Загружен счет / КП по заявке №${request.number || ''}`,
          message: `${profile?.fullName || 'Снабженец'} прикрепил файл: ${attachment.name}`,
          link: `/requests/${request.id}`,
        });
      }

      toast.success('Счет / КП успешно загружен!');
      if (onSuccess) onSuccess();
      handleClose();
    } catch (error: any) {
      console.error(error);
      toast.error('Ошибка при загрузке счета/КП: ' + (error?.message || 'Неизвестная ошибка'));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const currentAssignee = request.workingByName || request.procurementUserName || profile?.fullName || '';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-md dark:bg-slate-950/60"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800 flex-1 overflow-y-auto">
            {/* Left Pane: Upload Form */}
            <div className="flex-1 p-6 md:p-8 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 bg-sky-50 dark:bg-sky-950/30 text-sky-600 dark:text-sky-400 rounded-2xl flex items-center justify-center">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-black text-slate-900 dark:text-white leading-none">Загрузить счет / КП</h3>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-1">
                        Заявка {request.number ? `№ ${request.number}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {currentAssignee && (
                  <div className="bg-slate-50 dark:bg-slate-950/30 px-4 py-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold leading-relaxed">
                      Ответственный по заявке: <span className="font-bold text-slate-900 dark:text-white">{currentAssignee}</span>. Прикреплённый документ появится во вложениях заявки и будет доступен для просмотра.
                    </p>
                  </div>
                )}

                {/* Upload Buttons */}
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                    Файл счета или коммерческого предложения
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={cn(
                        'p-5 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer active:scale-95 group text-center',
                        attachment
                          ? 'border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                      )}
                    >
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold block">Загрузить файл</span>
                      <span className="text-[10px] opacity-75 font-medium block">PDF, Excel, Word, фото</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className={cn(
                        'p-5 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer active:scale-95 group text-center',
                        attachment
                          ? 'border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                      )}
                    >
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                        <Camera className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold block">Сделать фото</span>
                      <span className="text-[10px] opacity-75 font-medium block">Камера устройства</span>
                    </button>
                  </div>

                  {/* Hidden Inputs */}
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

                {/* Selected File Status Bar */}
                <AnimatePresence>
                  {attachment && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="flex items-center gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-2xl"
                    >
                      {previewUrl && attachment.type.startsWith('image/') ? (
                        <div className="w-14 h-14 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900">
                          <img
                            src={previewUrl}
                            alt="Bill Preview"
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ) : (
                        <div className="w-14 h-14 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col items-center justify-center shrink-0">
                          <FileText className="w-6 h-6 text-sky-500" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-widest flex items-center gap-1">
                          <Check className="w-3 h-3" /> Выбран файл
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate block mt-0.5">
                          {attachment.name}
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          {formatFileSize(attachment.size)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleClearAttachment}
                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-all cursor-pointer"
                        title="Удалить файл"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Confidential Invoice Amount (only visible to budget-authorized users) */}
                {canViewBudget && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5 text-amber-500" />
                      Сумма по счёту / КП (₽)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={costInput}
                      onChange={(e) => setCostInput(e.target.value)}
                      placeholder="Напр.: 145000 (для контроля сметы)"
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white outline-none focus:border-sky-500 transition-colors"
                    />
                  </div>
                )}

                {/* Optional comment */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                    Комментарий к счету / КП (необязательно)
                  </label>
                  <input
                    type="text"
                    value={docComment}
                    onChange={(e) => setDocComment(e.target.value)}
                    placeholder="Напр.: Поставщик ООО СтройСнаб, срок 3 дня"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-sky-500 transition-colors"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 py-3 text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold text-xs uppercase tracking-wider bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 transition-all active:scale-95 rounded-2xl cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading || !attachment}
                  className="flex-1 py-3 bg-sky-600 text-white rounded-2xl font-bold text-xs uppercase tracking-wider hover:bg-sky-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-sky-600/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Загрузить счет / КП</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Pane: preview if image/pdf selected */}
            {previewUrl && attachment && (
              <div className="w-full md:w-72 bg-slate-50 dark:bg-slate-950/30 p-6 flex flex-col h-[36vh] md:h-auto overflow-hidden">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-3 select-none">
                  Предпросмотр
                </span>

                {attachment.type.startsWith('image/') ? (
                  <div className="flex-1 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 relative shadow-inner">
                    <img
                      src={previewUrl}
                      alt="Bill Document"
                      className="w-full h-full object-contain rounded-xl"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-6 text-center">
                    <FileText className="w-12 h-12 text-sky-500 mb-3" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate w-full px-2">
                      {attachment.name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Файл готов к загрузке и будет доступен во вложениях заявки.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
