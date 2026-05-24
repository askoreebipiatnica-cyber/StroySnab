import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Printer, FileText } from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  requestNumber: string;
  title: string;
  projectName: string;
  budgetCode: string;
  deliveryDate: string;
  comment: string;
  status: string;
  pmApproved: boolean;
  pmApproverName: string;
  adminApproved: boolean;
  adminApproverName: string;
  authorName: string;
  items: any[];
  companyName: string;
  createdAt?: string;
  logs?: any[];
  triggerDownloadOnOpen?: boolean;
}

// Hand-drawn vector signature approximations
const AuthorSignature = () => (
  <svg viewBox="0 0 100 40" className="w-24 h-10 text-blue-800 opacity-80 select-none pointer-events-none transform -rotate-3">
    <path
      d="M10,25 C20,20 30,12 35,22 C40,32 45,15 50,18 C55,21 58,30 65,15 C72,0 80,35 88,20 Q92,15 95,22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const PMSignature = () => (
  <svg viewBox="0 0 100 40" className="w-28 h-10 text-sky-800 opacity-85 select-none pointer-events-none transform rotate-2">
    <path
      d="M15,20 C25,25 32,10 40,12 C48,14 42,30 50,28 C58,26 62,15 68,18 C74,21 78,5 82,25 T90,15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const AdminSignature = () => (
  <svg viewBox="0 0 100 40" className="w-32 h-10 text-indigo-900 opacity-95 select-none pointer-events-none transform -rotate-1">
    <path
      d="M5,15 Q25,30 35,10 T55,25 T75,10 T85,25 T95,15"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// High fidelity stamps
const PMStamp = ({ date }: { date?: string }) => (
  <div className="absolute -top-3 -right-6 w-24 h-24 border-4 border-double border-blue-600 rounded-full flex flex-col items-center justify-center p-1 select-none pointer-events-none opacity-80 transform rotate-12 bg-white/40 backdrop-blur-[0.5px]">
    <div className="text-[6px] font-black tracking-widest text-blue-600 text-center uppercase leading-none px-0.5 mb-0.5">
      РП • СОГЛАСОВАНО
    </div>
    <div className="w-full border-t border-b border-dashed border-blue-600 my-0.5 text-center py-0.5">
      <span className="text-[10px] font-black tracking-widest text-blue-600 block leading-none">ОДОБРЕНО</span>
    </div>
    <div className="text-[5px] font-bold text-blue-600">
      {date ? date.split('T')[0] : 'СТРОЙПРОЕКТ'}
    </div>
  </div>
);

const AdminStamp = ({ companyName, date }: { companyName: string; date?: string }) => (
  <div className="absolute -top-4 -right-1 px-3 py-1.5 border-4 border-double border-emerald-600 text-emerald-600 font-bold uppercase rounded-lg select-none pointer-events-none opacity-85 transform -rotate-3 bg-white/40 backdrop-blur-[0.5px] max-w-[170px] text-center">
    <div className="text-[7px] font-black tracking-wider leading-none mb-0.5">
      УТВЕРЖДЕНО
    </div>
    <div className="text-[5px] font-extrabold tracking-tight leading-none mb-1 text-slate-700 max-w-[160px] truncate">
      ООО «{companyName.toUpperCase() || 'СПЕЦСТРОЙ'}»
    </div>
    <div className="border-t border-dashed border-emerald-600 my-0.5"></div>
    <div className="text-[6px] font-bold tracking-widest leading-none">
      ОТДЕЛ СНАБЖЕНИЯ
    </div>
    <div className="text-[5px] mt-0.5 opacity-80">
      {date ? date.split('T')[0] : 'ЦБ РФ'}
    </div>
  </div>
);

export default function PrintModal({
  isOpen,
  onClose,
  requestNumber,
  title,
  projectName,
  budgetCode,
  deliveryDate,
  comment,
  status,
  pmApproved,
  pmApproverName,
  adminApproved,
  adminApproverName,
  authorName,
  items,
  companyName,
  createdAt,
  logs,
  triggerDownloadOnOpen = false
}: PrintModalProps) {

  const printRef = useRef<HTMLDivElement>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    if (!printRef.current) return;
    setGeneratingPdf(true);
    try {
      const element = printRef.current;
      
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false
      });
      
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4'
      });
      
      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      let heightLeft = imgHeight;
      let position = 0;
      
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      
      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      
      const fileName = `Zayavka_${requestNumber || 'draft'}_${new Date().toISOString().split('T')[0]}.pdf`;
      pdf.save(fileName);
    } catch (error) {
      console.error('Error generating PDF:', error);
    } finally {
      setGeneratingPdf(false);
    }
  };

  useEffect(() => {
    if (isOpen && triggerDownloadOnOpen) {
      const timer = setTimeout(() => {
        handleDownloadPDF();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isOpen, triggerDownloadOnOpen]);

  const formatDateString = (dt?: string) => {
    if (!dt) return '';
    try {
      const parts = dt.split('T')[0].split('-');
      if (parts.length === 3) {
        return `${parts[2]}.${parts[1]}.${parts[0]}`;
      }
      return dt;
    } catch {
      return dt;
    }
  };

  const printableDate = formatDateString(createdAt || new Date().toISOString());
  const deliveryFormatted = formatDateString(deliveryDate);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col items-center bg-slate-900/75 backdrop-blur-md overflow-y-auto p-4 md:p-8 no-print">
          
          {/* Dynamic print stylesheet overriding screen CSS purely on action */}
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              html, body {
                background: white !important;
                color: black !important;
                margin: 0 !important;
                padding: 0 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              #root, .no-print, header, nav, footer, sidebar, aside, button, select {
                display: none !important;
              }
              .printable-modal {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 15mm 15mm 15mm 15mm !important;
                box-shadow: none !important;
                border: none !important;
                background: white !important;
                color: black !important;
                display: block !important;
                font-size: 11pt !important;
                line-height: 1.4 !important;
                box-sizing: border-box !important;
              }
              .printable-table th {
                background-color: #f1f5f9 !important;
                color: #0f172a !important;
                font-weight: bold !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .row-stripes:nth-child(even) {
                background-color: #f8fafc !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
            }
          `}} />

          {/* Controls Bar on Screen */}
          <div className="w-full max-w-4xl bg-slate-800 text-white px-6 py-4 rounded-t-3xl border-b border-slate-700/50 flex justify-between items-center shadow-2xl shrink-0">
            <div className="flex items-center gap-2">
              <Printer className="w-5 h-5 text-sky-400" />
              <div>
                <h3 className="text-sm font-bold">Печатная форма заявки</h3>
                <p className="text-[10px] text-slate-400">Нажмите "Печать", чтобы сохранить её в формате PDF через диалог принтера</p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <button 
                onClick={handleDownloadPDF}
                disabled={generatingPdf}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-600 disabled:opacity-50 active:scale-95 text-xs text-white uppercase tracking-wider font-extrabold rounded-xl transition-all shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4" />
                <span>{generatingPdf ? 'Загрузка...' : 'Скачать PDF'}</span>
              </button>
              <button 
                onClick={handlePrint}
                className="px-5 py-2 bg-sky-500 hover:bg-sky-600 active:scale-95 text-xs text-white uppercase tracking-wider font-extrabold rounded-xl transition-all shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Печать</span>
              </button>
              <button 
                onClick={onClose}
                className="p-2 hover:bg-slate-700/50 rounded-xl text-slate-400 hover:text-white transition-all cursor-pointer"
                title="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Paper Sheet Container (Visual A4 Card on Screen, full page flow on printer) */}
          <div ref={printRef} className="w-full max-w-4xl bg-white text-slate-900 rounded-b-3xl shadow-2xl p-8 sm:p-12 md:p-16 printable-modal relative border-t-0 border border-slate-200/40 flex flex-col justify-between min-h-[1123px] mb-12">
            
            <div>
              {/* Document Header (Logo, Company, Stamp context) */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b-2 border-slate-900 pb-6 mb-8">
                {/* Logo and Company Details */}
                <div className="flex items-center gap-3.5">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1">
                      {/* Logo Icon */}
                      <svg viewBox="0 0 24 24" className="w-8 h-8 text-slate-950 fill-none stroke-current" strokeWidth="2.5">
                        <polygon points="12,2 22,8.5 22,15.5 12,22 2,15.5 2,8.5" />
                        <line x1="12" y1="2" x2="12" y2="22" />
                        <line x1="12" y1="12" x2="2" y2="8.5" />
                        <line x1="12" y1="12" x2="22" y2="8.5" />
                      </svg>
                      <span className="font-extrabold text-2xl tracking-tighter text-slate-950">
                        {companyName ? companyName.toUpperCase() : 'ЗАКАЗЧИК-СНАБ'}
                      </span>
                    </div>
                    <span className="text-[9px] uppercase font-black text-slate-450 tracking-widest mt-1">
                      Департамент материально-технического обеспечения
                    </span>
                  </div>
                </div>

                {/* Requisition Number and Date */}
                <div className="text-left sm:text-right">
                  <h1 className="text-xl sm:text-2xl font-black tracking-tighter text-slate-900 uppercase">
                    Заявка на закупку
                  </h1>
                  <p className="text-sm font-extrabold text-slate-600 mt-0.5">
                    Регистрационный № {requestNumber || 'ЧЕРНОВИК'}
                  </p>
                  <p className="text-[10px] uppercase font-black tracking-wider text-slate-400 mt-2">
                    Дата создания: {printableDate}
                  </p>
                </div>
              </div>

              {/* Grid of Key Properties */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 bg-slate-50 border border-slate-200 p-5 rounded-2xl mb-8 text-sm">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Строительный объект (Проект)</span>
                  <span className="font-bold text-slate-900">{projectName || 'Не указан'}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Шифр бюджета / Раздел</span>
                  <span className="font-mono font-bold text-slate-900">{budgetCode || 'Не указан'}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Желаемый срок поставки</span>
                  <span className="font-bold text-slate-900 text-red-700">{deliveryFormatted || 'Срочно'}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Назначение / Заголовок</span>
                  <span className="font-bold text-slate-900">{title || 'Без названия'}</span>
                </div>
                {comment && (
                  <div className="col-span-1 sm:col-span-2 space-y-1 pt-2 border-t border-slate-200">
                    <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Комментарий / Примечание</span>
                    <p className="font-medium text-slate-700 italic">«{comment}»</p>
                  </div>
                )}
              </div>

              {/* Specification Table */}
              <div className="mb-10">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Перечень необходимых материалов и ТМЦ</h4>
                <table className="w-full border-collapse text-xs text-left printable-table">
                  <thead>
                    <tr className="border-t-2 border-b-2 border-slate-900 text-slate-900">
                      <th className="py-2.5 px-2 text-center font-bold w-10">№</th>
                      <th className="py-2.5 px-3 font-bold">Наименование</th>
                      <th className="py-2.5 px-3 text-center w-16">Ед. изм.</th>
                      <th className="py-2.5 px-3 text-center w-20">Кол-во</th>
                      <th className="py-2.5 px-3">Реком. поставщик</th>
                      <th className="py-2.5 px-3">Артикул / Код</th>
                      <th className="py-2.5 px-2">Примечание</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items && items.length > 0 ? (
                      items.map((item, idx) => (
                        <tr key={item.id || idx} className="border-b border-slate-200 row-stripes">
                          <td className="py-3 px-2 text-center font-bold text-slate-500">{item.index || idx + 1}</td>
                          <td className="py-3 px-3 font-bold text-slate-950 max-w-[200px] break-words">{item.materialName || '—'}</td>
                          <td className="py-3 px-3 text-center text-slate-600 font-semibold">{item.unit || 'шт'}</td>
                          <td className="py-3 px-3 text-center font-black text-slate-900 text-[13px]">{item.quantity ?? 0}</td>
                          <td className="py-3 px-3 font-medium text-slate-600 truncate max-w-[120px]">{item.supplierName || '—'}</td>
                          <td className="py-3 px-3 font-mono text-[10px] text-slate-500">{item.article || '—'}</td>
                          <td className="py-3 px-2 font-medium text-slate-500 italic max-w-[150px] break-words">{item.note || '—'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-bold italic border-b border-slate-200">
                          Материалы не внесены в спецификацию заявки
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* История согласований и изменений */}
              {logs && logs.length > 0 && (
                <div className="mb-8 border border-slate-250 rounded-2xl p-4 bg-slate-50/50">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-450 mb-2.5">История согласований и изменений</h4>
                  <div className="space-y-2">
                    {logs.map((log, idx) => (
                      <div key={log.id || idx} className="flex justify-between items-center text-[10px] text-slate-700 border-b border-dashed border-slate-150 last:border-0 pb-2 last:pb-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-950">{log.userName}</span>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-600 font-semibold">{log.action}</span>
                          {log.details && (
                            <>
                              <span className="text-slate-300">|</span>
                              <span className="text-slate-500 italic max-w-sm sm:max-w-lg truncate">{log.details}</span>
                            </>
                          )}
                        </div>
                        <span className="text-slate-450 font-mono text-[9px] shrink-0">
                          {new Date(log.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>

            {/* Approvals and Seals Blocks (Bottom of Document) */}
            <div className="border-t border-slate-200 pt-8 mt-auto shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 text-[11px] relative">
                
                {/* 1. Creator info */}
                <div className="flex flex-col justify-between min-h-[5.5rem] relative">
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest block mb-0.5">Составитель</span>
                    <p className="font-extrabold text-slate-900">{authorName || 'Черновик'}</p>
                    <p className="text-[10px] text-slate-500">Должность: Инженер-проектировщик</p>
                  </div>
                  
                  {/* Digital Signature line */}
                  <div className="mt-4 border-b border-slate-400 pb-0.5 flex items-end justify-between">
                    <span className="text-[9px] text-slate-400 uppercase tracking-widest leading-none">Подпись</span>
                    <div className="absolute bottom-4 left-6">
                      {authorName ? <AuthorSignature /> : null}
                    </div>
                    <span className="text-[10px] font-medium italic text-slate-400 leading-none">Подписано в системе</span>
                  </div>
                </div>

                {/* 2. PM Approver */}
                <div className="flex flex-col justify-between min-h-[5.5rem] relative">
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest block mb-0.5">Разрешил (рук. проекта)</span>
                    <p className="font-extrabold text-slate-900">{pmApproved ? pmApproverName : 'Не согласовано'}</p>
                    <p className="text-[10px] text-slate-500">Должность: PM (Руководитель проекта)</p>
                  </div>

                  {/* Stamp and signature placeholders */}
                  <div className="mt-4 border-b border-slate-400 pb-0.5 flex items-end justify-between">
                    <span className="text-[9px] text-slate-400 uppercase tracking-widest leading-none">Подпись</span>
                    {pmApproved && (
                      <>
                        <div className="absolute bottom-2 left-6 z-10">
                          <PMSignature />
                        </div>
                        <PMStamp date={createdAt} />
                      </>
                    )}
                    <span className="text-[10px] font-medium italic text-slate-400 leading-none">
                      {pmApproved ? 'Согласовано МП' : 'Ожидает'}
                    </span>
                  </div>
                </div>

                {/* 3. Admin / Director Approver */}
                <div className="flex flex-col justify-between min-h-[5.5rem] relative">
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest block mb-0.5">Утвердил (Директор)</span>
                    <p className="font-extrabold text-slate-900">{adminApproved ? adminApproverName : 'Не утверждено'}</p>
                    <p className="text-[10px] text-slate-500">Должность: Директор по строительству</p>
                  </div>

                  {/* Stamp and signature placeholders */}
                  <div className="mt-4 border-b border-slate-400 pb-0.5 flex items-end justify-between">
                    <span className="text-[9px] text-slate-400 uppercase tracking-widest leading-none">Подпись</span>
                    {adminApproved && (
                      <>
                        <div className="absolute bottom-2 left-6 z-10">
                          <AdminSignature />
                        </div>
                        <AdminStamp companyName={companyName} date={createdAt} />
                      </>
                    )}
                    <span className="text-[10px] font-medium italic text-slate-400 leading-none">
                      {adminApproved ? 'Утверждено снаб.' : 'Ожидает'}
                    </span>
                  </div>
                </div>

              </div>
              
              {/* Document Disclaimer Fine Print */}
              <div className="flex justify-between items-center text-[7.5px] text-slate-400 border-t border-slate-150 pt-5 mt-8 select-none">
                <span>ЭЛЕКТРОННЫЙ ДОКУМЕНТ С ВЕРИФИЦИРОВАННЫМИ ПОДПИСЯМИ. ОТМЕНЕ НЕ ПОДЛЕЖИТ.</span>
                <span>ИД ЗАЯВКИ: {requestNumber || 'НОВАЯ СЕССИЯ'}</span>
              </div>

            </div>

          </div>

        </div>
      )}
    </AnimatePresence>
  );
}
