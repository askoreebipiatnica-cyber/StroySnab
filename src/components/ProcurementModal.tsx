import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Check, 
  Upload, 
  Camera, 
  FileText,
  Package2
} from 'lucide-react';
import { db, storage } from '../lib/firebase';
import { collection, addDoc, doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { toast } from 'react-hot-toast';
import { cn, isAllowedUploadFile, SAFE_FILE_ACCEPT } from '../lib/utils';

interface ProcurementModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: { id: string; status: string; number?: string };
  profile: any;
  onSuccess?: () => void;
}

export default function ProcurementModal({ isOpen, onClose, request, profile, onSuccess }: ProcurementModalProps) {
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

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
    setLoading(true);
    try {
      // 1. Update Request Status & Assign Procurement Specialist
      const nowIso = new Date().toISOString();
      const requestRef = doc(db, 'requests', request.id);
      const updatePayload: any = {
        status: 'working',
        workingAt: nowIso,
        updatedAt: nowIso,
        procurementUserId: profile?.uid || 'unknown',
        procurementUserName: profile?.fullName || 'Снабженец',
        procurementUserEmail: profile?.email || '',
        workingById: profile?.uid || 'unknown',
        workingByName: profile?.fullName || 'Снабженец'
      };
      
      await updateDoc(requestRef, updatePayload);

      // 2. Add Audit Log
      await addDoc(collection(db, `requests/${request.id}/logs`), {
        userId: profile?.uid || 'unknown',
        userName: profile?.fullName || 'Снабженец',
        action: 'снабжение',
        details: attachment 
          ? `Заявка взята в работу снабжения. Прикреплен счет/КП: ${attachment.name}` 
          : 'Заявка взята в работу снабжения без вложения',
        createdAt: new Date().toISOString()
      });

      // 3. Upload file to Firebase/Google Cloud Storage (if attachment exists)
      if (attachment) {
        const fileToBase64 = (f: File): Promise<string> => {
          return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
        };

        const compressImage = async (f: File): Promise<string> => {
          return new Promise((resolve, reject) => {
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
                const compressed = canvas.toDataURL('image/jpeg', 0.7);
                resolve(compressed);
              };
              img.onerror = () => resolve(event.target?.result as string);
            };
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
        };

        let finalFileUrl = '';
        try {
          const fileRef = ref(storage, `requests/${request.id}/bill_${Date.now()}_${attachment.name}`);
          const uploadResult = await Promise.race([
            uploadBytes(fileRef, attachment),
            new Promise<any>((_, reject) => 
              setTimeout(() => reject(new Error('Время ожидания загрузки истекло')), 3000)
            )
          ]);
          finalFileUrl = await Promise.race([
            getDownloadURL(uploadResult.ref),
            new Promise<string>((_, reject) => 
              setTimeout(() => reject(new Error('Время ожидания получения ссылки истекло')), 1500)
            )
          ]);
        } catch (uploadError: any) {
          console.warn('Error uploading bill file to storage, fallback placeholder or Base64 url used:', uploadError);
          if (attachment.type.startsWith('image/')) {
            try {
              finalFileUrl = await compressImage(attachment);
              if (finalFileUrl.length > 950 * 1024) {
                throw new Error('Размер изображения слишком велик даже после сжатия (максимум 700 KB).');
              }
            } catch (compressErr: any) {
              console.error('Image compression failed', compressErr);
              if (attachment.size < 700 * 1024) {
                finalFileUrl = await fileToBase64(attachment);
              } else {
                throw new Error(compressErr.message || 'Размер изображения слишком велик (максимум 700 KB).');
              }
            }
          } else {
            if (attachment.size < 700 * 1024) {
              finalFileUrl = await fileToBase64(attachment);
            } else {
              throw new Error('Размер файла превышает лимит 700 KB. Пожалуйста, сожмите или выберите файл меньшего размера.');
            }
          }
        }

        // 4. Save attachment details
        await addDoc(collection(db, `requests/${request.id}/attachments`), {
          name: attachment.name,
          type: attachment.type,
          size: attachment.size,
          url: finalFileUrl,
          fileUrl: finalFileUrl,
          uploadedBy: profile?.fullName || 'Снабженец',
          uploadedById: profile?.uid || 'unknown',
          createdAt: new Date().toISOString(),
          category: 'bill'
        });
      }

      toast.success('Заявка успешно передана в работу снабжения!');
      if (onSuccess) onSuccess();
      handleClose();
    } catch (error: any) {
      console.error(error);
      toast.error('Произошла ошибка при передаче в снабжение: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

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
          {/* Main Content Area */}
          <div className="flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800 flex-1 overflow-y-auto">
            {/* Left Pane: Details & Selector */}
            <div className="flex-1 p-6 md:p-8 space-y-6 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 bg-sky-50 dark:bg-sky-950/20 text-sky-600 rounded-2xl flex items-center justify-center">
                      <Package2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-black text-slate-900 dark:text-white leading-none">В снабжение</h3>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-1">
                        Заявка {request.number ? `№ ${request.number}` : ''}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={handleClose}
                    className="p-1 px-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-all"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5 bg-slate-50 dark:bg-slate-950/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-850/20">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Хотите взять заявку в работу снабжения?
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">
                    ФИО ({profile?.fullName || ''}) будет зафиксировано в системе, и другие увидят, что данной заявкой занимаетесь именно вы. Прикрепите счет или коммерческое предложение (КП) при наличии.
                  </p>
                </div>

                {/* Upload Buttons */}
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">Прикрепить счет или КП</span>
                  <div className="grid grid-cols-2 gap-4">
                    <button 
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={cn(
                        "p-6 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-3 transition-all cursor-pointer active:scale-95 group text-center",
                        previewUrl
                          ? "border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm"
                          : "border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                      )}
                    >
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                        <Upload className="w-5 h-5" />
                      </div>
                      <span className="text-sm font-bold block">Загрузить файл</span>
                      <span className="text-[10px] opacity-75 font-medium block">PDF, изображения, Скан документов</span>
                    </button>

                    <button 
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className={cn(
                        "p-6 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-3 transition-all cursor-pointer active:scale-95 group text-center",
                        previewUrl
                          ? "border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm"
                          : "border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                      )}
                    >
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                        <Camera className="w-5 h-5" />
                      </div>
                      <span className="text-sm font-bold block">Сделать фото</span>
                      <span className="text-[10px] opacity-75 font-medium block">Использовать камеру телефона</span>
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

                {/* File Attachment Status Bar */}
                <AnimatePresence>
                  {attachment && (
                    <motion.div 
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="flex flex-col md:flex-row gap-4 p-4 bg-slate-50 dark:bg-slate-850/40 border border-slate-100 dark:border-slate-800 rounded-2xl"
                    >
                      {/* Thumbnail Previews */}
                      {previewUrl && attachment && attachment.type.startsWith('image/') ? (
                        <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900 flex items-center justify-center relative shadow-inner">
                          <img 
                            src={previewUrl} 
                            alt="Bill Preview" 
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ) : previewUrl && attachment && (attachment.type === 'application/pdf' || attachment.name.toLowerCase().endsWith('.pdf')) ? (
                        <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 flex flex-col items-center justify-center relative select-none">
                          <FileText className="w-7 h-7 shrink-0 text-red-500 dark:text-red-400" />
                          <span className="text-[8px] font-black uppercase mt-1 tracking-wider px-1 bg-red-100/80 dark:bg-red-950/50 rounded">PDF</span>
                        </div>
                      ) : (
                        <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0">
                          <FileText className="w-8 h-8 text-slate-400" />
                        </div>
                      )}

                      {/* File details */}
                      <div className="flex-1 min-w-0 flex flex-col justify-center">
                        <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-widest flex items-center gap-1.5 mb-1">
                          <Check className="w-3.5 h-3.5" /> Файл прикреплен
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate block">
                          {attachment.name}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-1">
                          Размер: {formatFileSize(attachment.size)}
                        </span>
                      </div>

                      <div className="flex items-center justify-end">
                        <button 
                          type="button"
                          onClick={handleClearAttachment}
                          className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-all cursor-pointer"
                          title="Удалить файл"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 mt-6">
                <button 
                  type="button"
                  onClick={handleClose}
                  className="flex-1 py-3 text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold text-xs uppercase tracking-wider bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 transition-all active:scale-95 rounded-2xl cursor-pointer"
                >
                  Отмена
                </button>
                <button 
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading}
                  className="flex-1 py-3 bg-sky-600 text-white rounded-2xl font-bold hover:bg-sky-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xl shadow-sky-600/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Взять в работу</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right Pane: document view block (only if file chosen) */}
            {previewUrl && attachment && (
              <div className="w-full md:w-80 bg-slate-50 dark:bg-slate-950/20 p-6 flex flex-col h-[40vh] md:h-auto overflow-hidden">
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-3 animate-pulse select-none">
                  Предпросмотр документа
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
                    <FileText className="w-14 h-14 text-slate-400 mb-3" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300 truncate w-full px-2">{attachment.name}</p>
                    <p className="text-xs text-slate-400 mt-1">Формат PDF не поддерживает прямой просмотр в браузере, но он будет успешно отправлен.</p>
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
