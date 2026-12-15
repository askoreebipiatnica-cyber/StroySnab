import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Check, 
  Upload, 
  Camera, 
  FileCheck2,
  FileText,
  Truck
} from 'lucide-react';
import { db, storage } from '../lib/firebase';
import { collection, addDoc, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { toast } from 'react-hot-toast';
import { cn, isAllowedUploadFile, SAFE_FILE_ACCEPT } from '../lib/utils';

interface DeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: any;
  items: any[];
  profile: any;
}

export default function DeliveryModal({ isOpen, onClose, request, items, profile }: DeliveryModalProps) {
  const [mode, setMode] = useState<'full' | 'partial'>('full');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Initialize quantities for partial delivery
  useEffect(() => {
    if (items) {
      const qs: Record<string, number> = {};
      const ids: string[] = [];
      items.forEach(item => {
        qs[item.id] = item.quantity;
        ids.push(item.id);
      });
      setItemQuantities(qs);
      setSelectedItemIds(ids);
    }
  }, [items]);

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
      
      // If previous preview exists, revoke it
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
    onClose();
  };

  const handleSubmit = async () => {
    if (!attachment && profile?.role !== 'super_admin') {
      toast.error('Пожалуйста, загрузите подтверждающий документ (УПД)');
      return;
    }

    setLoading(true);
    try {
      // 1. Update Request Status
      const nowIso = new Date().toISOString();
      const requestRef = doc(db, 'requests', request.id);
      await updateDoc(requestRef, {
        status: 'delivered',
        deliveredAt: nowIso,
        updatedAt: nowIso,
        deliveryType: mode,
        deliveredBy: profile?.fullName || 'Супер Админ',
        deliveredById: profile?.uid || 'super_admin'
      });

      // 2. Add Audit Log
      await addDoc(collection(db, `requests/${request.id}/logs`), {
        userId: profile?.uid || 'super_admin',
        userName: profile?.fullName || 'Супер Админ',
        action: 'поставка',
        details: mode === 'full' ? 'Полная поставка (100% УПД)' : 'Частичная поставка УПД',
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
          const fileRef = ref(storage, `requests/${request.id}/upd_${Date.now()}_${attachment.name}`);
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
          console.warn('Error uploading UPD to storage, fallback placeholder or Base64 url used:', uploadError);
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
          uploadedBy: profile?.fullName || 'Пользователь',
          uploadedById: profile?.uid || 'user',
          createdAt: new Date().toISOString(),
          category: 'upd'
        });
      } else {
        // Super Admin confirmed without attachment
        await addDoc(collection(db, `requests/${request.id}/attachments`), {
          name: 'УПД_Подтверждено_Супер_Админом (Тест).txt',
          type: 'text/plain',
          size: 0,
          url: '',
          fileUrl: '',
          uploadedBy: profile?.fullName || 'Супер Админ',
          uploadedById: profile?.uid || 'super_admin',
          createdAt: new Date().toISOString(),
          category: 'upd'
        });
      }

      // 5. Update items if partial
      if (mode === 'partial') {
        const batch = writeBatch(db);
        items.forEach(item => {
          const itemRef = doc(db, `requests/${request.id}/items`, item.id);
          const rawQty = itemQuantities[item.id];
          const safeQty = Number.isFinite(rawQty) ? Math.max(0, rawQty) : 0;
          batch.update(itemRef, {
            actualDeliveredQuantity: safeQty,
            isDelivered: selectedItemIds.includes(item.id)
          });
        });
        await batch.commit();
      }

      toast.success(mode === 'full' ? 'Заявка принята 100%' : 'Заявка принята частично');
      handleClose();
    } catch (e: any) {
      toast.error('Ошибка сохранения: ' + e.message);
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

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className={cn(
          "bg-white dark:bg-slate-900 w-full rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-100 dark:border-slate-800 transition-all duration-300",
          previewUrl ? "max-w-5xl" : "max-w-2xl"
        )}
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-850/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-sky-100 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 rounded-xl">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-wider">Подтверждение поставки</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Заявка №{request?.number || ''}</p>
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
        <div className={cn("flex flex-col md:flex-row flex-1 overflow-hidden min-h-0", previewUrl ? "divide-y md:divide-y-0 md:divide-x divide-slate-150-none md:divide-slate-200 dark:md:divide-slate-800" : "")}>
          
          {/* Left Pane: Scrollable Form Controls */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Main action block: Upload UPD or Take Photo */}
            <div className="space-y-3">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                Загрузить УПД (Подтверждающий документ) <span className="text-red-500">*</span>
              </span>
              
              <div className="grid grid-cols-2 gap-4">
                {/* PC Upload Button */}
                <button 
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "p-6 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-3 transition-all cursor-pointer active:scale-95 group text-center",
                    attachment && !previewUrl
                      ? "border-emerald-500 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400 shadow-sm"
                      : "border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-600 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                  )}
                >
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-sky-50 dark:group-hover:bg-sky-950/40 text-slate-500 group-hover:text-sky-600 dark:text-slate-400 dark:group-hover:text-sky-400 transition-colors">
                    <Upload className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold block">С ПК</span>
                  <span className="text-[10px] opacity-75 font-medium block">Выберите PDF или изображение</span>
                </button>

                {/* Camera Upload Button */}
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
                  <span className="text-[10px] opacity-75 font-medium block">Открыть камеру со смартфона</span>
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

            {/* Uploaded File Details with Previews */}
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
                    <div className="w-24 h-24 rounded-xl border border-slate-200 dark:border-slate-705 overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-900 flex items-center justify-center relative shadow-inner">
                      <img 
                        src={previewUrl} 
                        alt="UPD Snapshot" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute top-1 right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
                        <Check className="w-3.5 h-3.5 font-bold" />
                      </div>
                    </div>
                  ) : previewUrl && attachment && (attachment.type === 'application/pdf' || attachment.name.toLowerCase().endsWith('.pdf')) ? (
                    <div className="w-24 h-24 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 flex flex-col items-center justify-center relative select-none shadow-sm">
                      <FileText className="w-8 h-8 shrink-0 text-red-500 dark:text-red-400" />
                      <span className="text-[10px] font-black uppercase mt-1 tracking-wider px-1 bg-red-100/80 dark:bg-red-950/50 rounded">PDF Doc</span>
                      <div className="absolute top-1 right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
                        <Check className="w-3.5 h-3.5 font-bold" />
                      </div>
                    </div>
                  ) : (
                    <div className="w-24 h-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0">
                      <FileText className="w-10 h-10 text-slate-400" />
                    </div>
                  )}

                  {/* File details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-widest flex items-center gap-1.5 mb-1">
                      <Check className="w-3.5 h-3.5 animate-bounce" /> Файл успешно прикреплен
                    </span>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate block">
                      {attachment.name}
                    </span>
                    <span className="text-xs text-slate-400 mt-1">
                      Размер: {formatFileSize(attachment.size)} • Формат: {attachment.type.split('/')[1]?.toUpperCase() || 'DOCUMENT'}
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

            {/* Toggle Choice of Delivery Volume */}
            <div className="space-y-3">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">Объем поставки</span>
              <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setMode('full')}
                  className={cn(
                    "py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer",
                    mode === 'full' 
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm font-black" 
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  Полная (100%)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('partial')}
                  className={cn(
                    "py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer",
                    mode === 'partial' 
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm font-black" 
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  Частичная поставка
                </button>
              </div>
            </div>

            {/* Partial items list container */}
            <AnimatePresence>
              {mode === 'partial' && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden space-y-3"
                >
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                    Список материалов в поставке ({items.length})
                  </span>
                  <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1.5 custom-scrollbar">
                    {items.map(item => (
                      <div 
                        key={item.id} 
                        className={cn(
                          "flex flex-col p-4 border rounded-2xl transition-all",
                          selectedItemIds.includes(item.id)
                            ? "bg-sky-50/40 dark:bg-sky-950/10 border-sky-100 dark:border-sky-900/50 shadow-sm"
                            : "bg-slate-50 dark:bg-slate-800/10 border-slate-100 dark:border-slate-800"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200 block">{item.materialName}</span>
                            <span className="text-[10px] text-slate-450 dark:text-slate-400 mt-1 block">Заказано: <span className="font-bold">{item.quantity}</span> {item.unit || 'шт'}</span>
                          </div>
                          <input 
                            type="checkbox"
                            checked={selectedItemIds.includes(item.id)}
                            onChange={(e) => {
                              if (e.target.checked) setSelectedItemIds(prev => [...prev, item.id]);
                              else setSelectedItemIds(prev => prev.filter(i => i !== item.id));
                            }}
                            className="w-5 h-5 rounded-md border-slate-300 dark:border-slate-700 text-sky-600 focus:ring-sky-500 cursor-pointer"
                          />
                        </div>
                        
                        {selectedItemIds.includes(item.id) && (
                          <motion.div 
                            initial={{ opacity: 0, y: -5 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between"
                          >
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Принято кол-во:</span>
                            <div className="flex items-center gap-2">
                              <input 
                                type="number"
                                min="0"
                                step="any"
                                value={itemQuantities[item.id] ?? item.quantity}
                                onChange={(e) => {
                                  const parsed = parseFloat(e.target.value);
                                  setItemQuantities(prev => ({
                                    ...prev,
                                    [item.id]: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                                  }));
                                }}
                                className="w-24 px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-right font-black text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
                              />
                              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{item.unit || 'шт'}</span>
                            </div>
                          </motion.div>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Pane: Live Document View Block */}
          {previewUrl && attachment && (
            <div className="w-full md:w-1/2 bg-slate-50 dark:bg-slate-950/20 p-6 flex flex-col h-[45vh] md:h-auto overflow-hidden">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-3.5 select-none">
                Интерактивный предпросмотр УПД (PDF / Изображение)
              </span>
              
              <div className="flex-1 min-h-0 w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-inner relative">
                {attachment.type === 'application/pdf' || attachment.name.toLowerCase().endsWith('.pdf') ? (
                  <iframe 
                    src={previewUrl} 
                    className="w-full h-full rounded-2xl border-0" 
                    title="УПД PDF предпросмотр"
                  />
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
            disabled={loading || (!attachment && profile?.role !== 'super_admin')}
            className="px-8 py-3 bg-sky-600 text-white rounded-2xl font-bold hover:bg-sky-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xl shadow-sky-600/20 active:scale-95 flex items-center gap-2 cursor-pointer"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Check className="w-4 h-4 font-bold animate-pulse" />
                <span>Подтвердить доставку</span>
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
