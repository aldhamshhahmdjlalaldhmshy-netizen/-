import { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  Users,
  X,
} from 'lucide-react';
import { EmployeeAttendanceEntry } from '../types/pharmacy';

export interface AttendanceExportEmployee {
  id: string;
  name: string;
  roleTitle: string;
  active: boolean;
  attendanceLog: EmployeeAttendanceEntry[];
}

interface AttendancePdfExportModalProps {
  isOpen: boolean;
  pharmacyName: string;
  employees: AttendanceExportEmployee[];
  initialSelectedEmployeeIds: string[];
  onExportSuccess?: (employeeCount: number, rowsCount: number, filename: string) => void;
  onClose: () => void;
}

interface FlattenedAttendanceRow {
  entryId: string;
  employeeId: string;
  employeeName: string;
  roleTitle: string;
  date: string;
  checkInAt: number;
  checkOutAt?: number;
  durationMinutes?: number;
  verificationMethod: EmployeeAttendanceEntry['verificationMethod'];
  note?: string;
}

interface EmployeeHoursSummary {
  id: string;
  name: string;
  roleTitle: string;
  entriesCount: number;
  completedCount: number;
  openCount: number;
  totalMinutes: number;
}

type DateScope = 'all' | 'today' | 'month' | 'custom';

const FIRST_PAGE_ROWS = 9;
const NEXT_PAGE_ROWS = 16;

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatArabicTime12(timestamp: number): string {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(timestamp));
}

function formatArabicDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function formatDurationArabic(minutes?: number): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} دقيقة`;
  return `${hrs} س ${String(mins).padStart(2, '0')} د`;
}

function formatHoursDecimal(totalMinutes: number): string {
  return (totalMinutes / 60).toFixed(2);
}

function chunkDetailRows(rows: FlattenedAttendanceRow[]): FlattenedAttendanceRow[][] {
  if (rows.length === 0) return [[]];
  const pages: FlattenedAttendanceRow[][] = [];
  pages.push(rows.slice(0, FIRST_PAGE_ROWS));
  let offset = FIRST_PAGE_ROWS;
  while (offset < rows.length) {
    pages.push(rows.slice(offset, offset + NEXT_PAGE_ROWS));
    offset += NEXT_PAGE_ROWS;
  }
  return pages;
}

export function AttendancePdfExportModal({
  isOpen,
  pharmacyName,
  employees,
  initialSelectedEmployeeIds,
  onExportSuccess,
  onClose,
}: AttendancePdfExportModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dateScope, setDateScope] = useState<DateScope>('all');
  const [customFromDate, setCustomFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return getLocalDateKey(d);
  });
  const [customToDate, setCustomToDate] = useState(() => getLocalDateKey());
  const [isExporting, setIsExporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportSuccessMessage, setExportSuccessMessage] = useState('');

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (!isOpen) return;
    const validIds = new Set(employees.map((e) => e.id));
    const initial = initialSelectedEmployeeIds.filter((id) => validIds.has(id));
    if (initial.length > 0) {
      setSelectedIds(initial);
    } else if (employees.length > 0) {
      setSelectedIds(employees.map((e) => e.id));
    } else {
      setSelectedIds([]);
    }
    setDateScope('all');
    setIsExporting(false);
    setProgressText('');
    setExportError('');
    setExportSuccessMessage('');
  }, [isOpen, employees, initialSelectedEmployeeIds]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const monthKey = todayKey.slice(0, 7);

  const selectedEmployees = useMemo(() => {
    const idSet = new Set(selectedIds);
    return employees.filter((emp) => idSet.has(emp.id));
  }, [employees, selectedIds]);

  const { detailRows, employeeSummaries, grandTotalMinutes } = useMemo(() => {
    const flattened: FlattenedAttendanceRow[] = [];
    const summaries: EmployeeHoursSummary[] = [];
    let grandMinutes = 0;

    for (const emp of selectedEmployees) {
      const matchingEntries = emp.attendanceLog.filter((entry) => {
        if (dateScope === 'today') return entry.date === todayKey;
        if (dateScope === 'month') return entry.date.startsWith(monthKey);
        if (dateScope === 'custom') {
          if (customFromDate && entry.date < customFromDate) return false;
          if (customToDate && entry.date > customToDate) return false;
        }
        return true;
      });

      let empMinutes = 0;
      let completedCount = 0;
      let openCount = 0;

      for (const entry of matchingEntries) {
        const hasOut = typeof entry.checkOutAt === 'number';
        const mins =
          typeof entry.durationMinutes === 'number'
            ? entry.durationMinutes
            : hasOut
              ? Math.max(0, Math.round(((entry.checkOutAt as number) - entry.checkInAt) / 60000))
              : 0;

        if (hasOut) {
          completedCount += 1;
          empMinutes += mins;
        } else {
          openCount += 1;
        }

        flattened.push({
          entryId: entry.id,
          employeeId: emp.id,
          employeeName: emp.name,
          roleTitle: emp.roleTitle,
          date: entry.date,
          checkInAt: entry.checkInAt,
          checkOutAt: entry.checkOutAt,
          durationMinutes: hasOut ? mins : undefined,
          verificationMethod: entry.verificationMethod,
          note: entry.note,
        });
      }

      grandMinutes += empMinutes;
      summaries.push({
        id: emp.id,
        name: emp.name,
        roleTitle: emp.roleTitle,
        entriesCount: matchingEntries.length,
        completedCount,
        openCount,
        totalMinutes: empMinutes,
      });
    }

    flattened.sort((a, b) => b.checkInAt - a.checkInAt);

    return {
      detailRows: flattened,
      employeeSummaries: summaries,
      grandTotalMinutes: grandMinutes,
    };
  }, [selectedEmployees, dateScope, todayKey, monthKey, customFromDate, customToDate]);

  const pages = useMemo(() => chunkDetailRows(detailRows), [detailRows]);

  if (!isOpen) return null;

  const toggleEmployee = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setExportError('');
    setExportSuccessMessage('');
  };

  const scopeLabel =
    dateScope === 'today'
      ? `اليوم (${formatArabicDateLabel(todayKey)})`
      : dateScope === 'month'
        ? `الشهر الحالي (${monthKey})`
        : dateScope === 'custom'
          ? `من ${customFromDate || '—'} إلى ${customToDate || '—'}`
          : 'جميع السجلات المسجلة';

  const exportDateLabel = new Date().toLocaleDateString('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handleDownloadPdf = async () => {
    if (selectedEmployees.length === 0 || detailRows.length === 0) return;

    setIsExporting(true);
    setExportError('');
    setExportSuccessMessage('');

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const printableWidth = pageWidth - margin * 2;
      const maxPrintableHeight = pageHeight - margin * 2;

      for (let i = 0; i < pages.length; i += 1) {
        const pageNode = pageRefs.current[i];
        if (!pageNode) continue;

        setProgressText(
          `جاري تجهيز الصفحة ${(i + 1).toLocaleString('ar-EG')} من ${pages.length.toLocaleString('ar-EG')}...`
        );

        let dataUrl: string;
        try {
          dataUrl = await toPng(pageNode, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            cacheBust: true,
          });
        } catch {
          dataUrl = await toPng(pageNode, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            skipFonts: true,
          });
        }

        const img = new Image();
        img.src = dataUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('تعذر تحويل صفحة التقرير إلى صورة'));
        });

        let drawWidth = printableWidth;
        let drawHeight = (img.height * drawWidth) / img.width;
        if (drawHeight > maxPrintableHeight) {
          drawHeight = maxPrintableHeight;
          drawWidth = (img.width * drawHeight) / img.height;
        }
        const xOffset = (pageWidth - drawWidth) / 2;

        if (i > 0) {
          pdf.addPage();
        }
        pdf.addImage(dataUrl, 'PNG', xOffset, margin, drawWidth, drawHeight);
      }

      const safePrefix = (pharmacyName || 'pharmacy')
        .trim()
        .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
      const filename = `${safePrefix}-attendance-${todayKey}.pdf`;

      pdf.save(filename);
      setExportSuccessMessage(
        `تم إنشاء وتنزيل ملف PDF (${filename}) لـ ${selectedEmployees.length} موظف (${detailRows.length} سجل حضور).`
      );
      onExportSuccess?.(selectedEmployees.length, detailRows.length, filename);
    } catch {
      setExportError(
        'تعذر إنشاء ملف PDF تلقائيًا في هذا المتصفح. يمكنك استخدام زر «طباعة / حفظ كـ PDF» البديل.'
      );
    } finally {
      setIsExporting(false);
      setProgressText('');
    }
  };

  return (
    <>
      {/* Modal Dialog (hidden during native print) */}
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-900/65 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-pdf-export-title"
        onClick={() => {
          if (!isExporting) onClose();
        }}
      >
        <div
          className="w-full max-w-5xl max-h-[93vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="attendance-pdf-export-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate"
                >
                  تصدير سجل حضور الموظفين إلى PDF
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums truncate">
                  المختارون: {selectedEmployees.length} من {employees.length} · السجلات: {detailRows.length} · إجمالي الساعات: {formatDurationArabic(grandTotalMinutes)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={detailRows.length === 0 || isExporting}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>طباعة / حفظ كـ PDF</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={detailRows.length === 0 || isExporting}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{isExporting ? progressText || 'جاري التصدير...' : 'تحميل ملف PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isExporting) onClose();
                }}
                aria-label="إغلاق نافذة تصدير سجل الحضور"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Selection & Date Filter Controls */}
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-4 shrink-0">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Employee Checkboxes */}
              <div className="lg:col-span-7 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Users className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>تحديد الموظفين المطلوب تضمينهم في التقرير:</span>
                  </span>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(employees.map((e) => e.id))}
                      className="text-teal-700 hover:text-teal-900 cursor-pointer"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      إلغاء الكل
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                  {employees.map((emp) => {
                    const checked = selectedIds.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? 'bg-teal-50 border-teal-500 text-teal-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEmployee(emp.id)}
                          className="w-3.5 h-3.5 accent-teal-700 rounded shrink-0"
                        />
                        <span>{emp.name}</span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          ({emp.attendanceLog.length})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Date Range Selector */}
              <div className="lg:col-span-5 space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Calendar className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>الفترة الزمنية للتقرير:</span>
                </span>

                <div
                  role="tablist"
                  aria-label="نطاق تواريخ التقرير"
                  className="grid grid-cols-4 gap-1 p-1 bg-slate-200/70 rounded-lg"
                >
                  {[
                    { id: 'all' as const, label: 'الكل' },
                    { id: 'today' as const, label: 'اليوم' },
                    { id: 'month' as const, label: 'هذا الشهر' },
                    { id: 'custom' as const, label: 'مخصص' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={dateScope === item.id}
                      onClick={() => setDateScope(item.id)}
                      className={`min-h-[34px] px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        dateScope === item.id
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {dateScope === 'custom' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label htmlFor="att-pdf-from" className="sr-only">
                        من تاريخ
                      </label>
                      <input
                        id="att-pdf-from"
                        type="date"
                        dir="ltr"
                        value={customFromDate}
                        onChange={(e) => setCustomFromDate(e.target.value)}
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="att-pdf-to" className="sr-only">
                        إلى تاريخ
                      </label>
                      <input
                        id="att-pdf-to"
                        type="date"
                        dir="ltr"
                        value={customToDate}
                        onChange={(e) => setCustomToDate(e.target.value)}
                        className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {exportError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium"
              >
                {exportError}
              </div>
            )}

            {exportSuccessMessage && (
              <div
                role="status"
                className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>{exportSuccessMessage}</span>
              </div>
            )}
          </div>

          {/* A4 Pages Preview */}
          <div className="flex-1 overflow-y-auto p-6 bg-slate-200/70 space-y-6">
            {selectedEmployees.length === 0 ? (
              <div className="p-10 text-center bg-white border border-slate-200 rounded-xl text-sm text-slate-600">
                يرجى تحديد موظف واحد على الأقل من الأعلى لمعاينة وتصدير التقرير.
              </div>
            ) : detailRows.length === 0 ? (
              <div className="p-10 text-center bg-white border border-slate-200 rounded-xl text-sm text-slate-600">
                لا توجد سجلات حضور مسجلة للموظفين المختارين ضمن الفترة الزمنية المحددة ({scopeLabel}).
              </div>
            ) : (
              pages.map((pageRows, pageIndex) => {
                const startRowOffset =
                  pageIndex === 0 ? 0 : FIRST_PAGE_ROWS + (pageIndex - 1) * NEXT_PAGE_ROWS;
                const isLastPage = pageIndex === pages.length - 1;

                return (
                  <div
                    key={`att-pdf-page-${pageIndex}`}
                    ref={(el) => {
                      pageRefs.current[pageIndex] = el;
                    }}
                    dir="rtl"
                    className="mx-auto w-full max-w-[794px] bg-white border border-slate-300 shadow-md p-6 sm:p-8 text-slate-900 space-y-5"
                  >
                    {/* Page Header */}
                    {pageIndex === 0 ? (
                      <>
                        <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-teal-800">
                              نظام البصمة وسجل الدوام
                            </p>
                            <h3 className="font-display text-xl font-bold text-slate-950">
                              {pharmacyName}
                            </h3>
                            <p className="text-xs text-slate-600">
                              تقرير مفصل بمواعيد الحضور والانصراف وإجمالي ساعات العمل
                            </p>
                          </div>
                          <div className="text-left text-xs space-y-1 text-slate-600 shrink-0">
                            <p className="font-bold text-slate-900">تاريخ التقرير: {exportDateLabel}</p>
                            <p>الفترة: {scopeLabel}</p>
                            <p className="tabular-nums">
                              صفحة {(pageIndex + 1).toLocaleString('ar-EG')} من{' '}
                              {pages.length.toLocaleString('ar-EG')}
                            </p>
                          </div>
                        </div>

                        {/* Overall KPI Strip */}
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                            <span className="block text-slate-500">الموظفون المختارون</span>
                            <strong className="block text-base text-slate-900 tabular-nums mt-0.5">
                              {selectedEmployees.length.toLocaleString('ar-EG')} موظف
                            </strong>
                          </div>
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                            <span className="block text-slate-500">إجمالي المناوبات المسجلة</span>
                            <strong className="block text-base text-slate-900 tabular-nums mt-0.5">
                              {detailRows.length.toLocaleString('ar-EG')} سجل
                            </strong>
                          </div>
                          <div className="p-3 bg-teal-50/80 border border-teal-200 rounded-lg">
                            <span className="block text-teal-800">إجمالي ساعات العمل الكلي</span>
                            <strong className="block text-base text-teal-900 tabular-nums mt-0.5">
                              {formatDurationArabic(grandTotalMinutes)} ({formatHoursDecimal(grandTotalMinutes)} س)
                            </strong>
                          </div>
                        </div>

                        {/* Per-Employee Total Worked Hours Summary Table */}
                        <div className="space-y-2">
                          <h4 className="font-display text-sm font-bold text-slate-900">
                            أولًا: ملخص إجمالي ساعات العمل للموظفين المختارين
                          </h4>
                          <table className="w-full border-collapse border border-slate-300 text-xs">
                            <thead>
                              <tr className="bg-slate-100 text-slate-800">
                                <th className="p-2 border border-slate-300 text-right">اسم الموظف</th>
                                <th className="p-2 border border-slate-300 text-right">المسمى الوظيفي</th>
                                <th className="p-2 border border-slate-300 text-center">مرات الحضور</th>
                                <th className="p-2 border border-slate-300 text-center">مكتملة / جارية</th>
                                <th className="p-2 border border-slate-300 text-right">إجمالي ساعات العمل</th>
                              </tr>
                            </thead>
                            <tbody>
                              {employeeSummaries.map((empSum) => (
                                <tr key={`sum-${empSum.id}`} className="even:bg-slate-50/50">
                                  <td className="p-2 border border-slate-300 font-bold text-slate-900">
                                    {empSum.name}
                                  </td>
                                  <td className="p-2 border border-slate-300 text-slate-700">
                                    {empSum.roleTitle}
                                  </td>
                                  <td className="p-2 border border-slate-300 text-center tabular-nums">
                                    {empSum.entriesCount.toLocaleString('ar-EG')}
                                  </td>
                                  <td className="p-2 border border-slate-300 text-center tabular-nums">
                                    {empSum.completedCount.toLocaleString('ar-EG')} مكتملة
                                    {empSum.openCount > 0
                                      ? ` · ${empSum.openCount.toLocaleString('ar-EG')} قيد الدوام`
                                      : ''}
                                  </td>
                                  <td className="p-2 border border-slate-300 font-bold text-teal-800 tabular-nums whitespace-nowrap">
                                    {formatDurationArabic(empSum.totalMinutes)} ({formatHoursDecimal(empSum.totalMinutes)} س)
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <h4 className="font-display text-sm font-bold text-slate-900 pt-1">
                          ثانيًا: الجدول المفصل لمواعيد الحضور والانصراف
                        </h4>
                      </>
                    ) : (
                      <div className="flex items-center justify-between border-b border-slate-300 pb-2 text-xs text-slate-600">
                        <span className="font-bold text-slate-900">
                          {pharmacyName} — تابع الجدول المفصل للحضور والانصراف
                        </span>
                        <span className="tabular-nums">
                          صفحة {(pageIndex + 1).toLocaleString('ar-EG')} من{' '}
                          {pages.length.toLocaleString('ar-EG')}
                        </span>
                      </div>
                    )}

                    {/* Detailed Attendance Table */}
                    <table className="w-full border-collapse border border-slate-300 text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-800">
                          <th className="p-2 border border-slate-300 text-center w-9">#</th>
                          <th className="p-2 border border-slate-300 text-right">الموظف</th>
                          <th className="p-2 border border-slate-300 text-right">التاريخ</th>
                          <th className="p-2 border border-slate-300 text-right">وقت الحضور</th>
                          <th className="p-2 border border-slate-300 text-right">وقت الانصراف</th>
                          <th className="p-2 border border-slate-300 text-right">ساعات العمل</th>
                          <th className="p-2 border border-slate-300 text-right">وسيلة التحقق</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((row, idx) => {
                          const hasOut = typeof row.checkOutAt === 'number';
                          return (
                            <tr
                              key={`pdf-row-${row.employeeId}-${row.entryId}`}
                              className="even:bg-slate-50/50 align-top"
                            >
                              <td className="p-2 border border-slate-300 text-center text-slate-600 tabular-nums">
                                {(startRowOffset + idx + 1).toLocaleString('ar-EG')}
                              </td>
                              <td className="p-2 border border-slate-300">
                                <p className="font-bold text-slate-900">{row.employeeName}</p>
                                <p className="text-[10px] text-slate-500">{row.roleTitle}</p>
                              </td>
                              <td className="p-2 border border-slate-300 whitespace-nowrap">
                                <p className="font-medium text-slate-900">
                                  {formatArabicDateLabel(row.date)}
                                </p>
                                {row.note && (
                                  <p className="text-[10px] text-slate-500 mt-0.5">{row.note}</p>
                                )}
                              </td>
                              <td className="p-2 border border-slate-300 font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                                {formatArabicTime12(row.checkInAt)}
                              </td>
                              <td className="p-2 border border-slate-300 font-mono tabular-nums whitespace-nowrap">
                                {hasOut ? (
                                  <span className="font-semibold text-slate-900">
                                    {formatArabicTime12(row.checkOutAt as number)}
                                  </span>
                                ) : (
                                  <span className="font-sans font-semibold text-amber-700">
                                    قيد الدوام الآن
                                  </span>
                                )}
                              </td>
                              <td className="p-2 border border-slate-300 tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                                {hasOut ? formatDurationArabic(row.durationMinutes) : '—'}
                              </td>
                              <td className="p-2 border border-slate-300 text-slate-700">
                                {row.verificationMethod === 'webauthn'
                                  ? 'بصمة الجهاز (WebAuthn)'
                                  : 'بصمة الشاشة'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      {isLastPage && (
                        <tfoot>
                          <tr className="bg-teal-50 font-bold text-slate-900">
                            <td colSpan={5} className="p-2.5 border border-slate-300 text-right">
                              إجمالي ساعات العمل الكلي ({selectedEmployees.length.toLocaleString('ar-EG')} موظف · {detailRows.length.toLocaleString('ar-EG')} سجل)
                            </td>
                            <td
                              colSpan={2}
                              className="p-2.5 border border-slate-300 text-right text-teal-900 tabular-nums"
                            >
                              {formatDurationArabic(grandTotalMinutes)} ({formatHoursDecimal(grandTotalMinutes)} ساعة)
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>

                    {/* Page Footer */}
                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{pharmacyName} — تقرير الحضور والانصراف</span>
                      <span className="tabular-nums">
                        {(pageIndex + 1).toLocaleString('ar-EG')} /{' '}
                        {pages.length.toLocaleString('ar-EG')}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Native Browser Print View Fallback */}
      {selectedEmployees.length > 0 && detailRows.length > 0 && (
        <section
          dir="rtl"
          aria-label="نسخة طباعة سجل حضور الموظفين"
          className="hidden print:block bg-white text-slate-900 p-2 space-y-4"
        >
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-3">
            <div>
              <h1 className="font-display text-xl font-bold">{pharmacyName}</h1>
              <p className="text-xs text-slate-600">
                تقرير مفصل بمواعيد الحضور والانصراف وإجمالي ساعات العمل
              </p>
            </div>
            <div className="text-left text-xs">
              <p className="font-bold">تاريخ التقرير: {exportDateLabel}</p>
              <p>الفترة: {scopeLabel}</p>
              <p className="font-bold text-teal-800 tabular-nums">
                إجمالي الساعات: {formatDurationArabic(grandTotalMinutes)}
              </p>
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="p-2 border border-slate-300 text-right">الموظف</th>
                <th className="p-2 border border-slate-300 text-center">مرات الحضور</th>
                <th className="p-2 border border-slate-300 text-right">إجمالي ساعات العمل</th>
              </tr>
            </thead>
            <tbody>
              {employeeSummaries.map((s) => (
                <tr key={`print-sum-${s.id}`}>
                  <td className="p-2 border border-slate-300 font-bold">
                    {s.name} ({s.roleTitle})
                  </td>
                  <td className="p-2 border border-slate-300 text-center tabular-nums">
                    {s.entriesCount}
                  </td>
                  <td className="p-2 border border-slate-300 font-bold tabular-nums">
                    {formatDurationArabic(s.totalMinutes)} ({formatHoursDecimal(s.totalMinutes)} س)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="p-2 border border-slate-300 text-center">#</th>
                <th className="p-2 border border-slate-300 text-right">الموظف</th>
                <th className="p-2 border border-slate-300 text-right">التاريخ</th>
                <th className="p-2 border border-slate-300 text-right">الحضور</th>
                <th className="p-2 border border-slate-300 text-right">الانصراف</th>
                <th className="p-2 border border-slate-300 text-right">المدة</th>
                <th className="p-2 border border-slate-300 text-right">التحقق</th>
              </tr>
            </thead>
            <tbody>
              {detailRows.map((row, idx) => {
                const hasOut = typeof row.checkOutAt === 'number';
                return (
                  <tr key={`print-row-${row.employeeId}-${row.entryId}`}>
                    <td className="p-2 border border-slate-300 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="p-2 border border-slate-300 font-semibold">
                      {row.employeeName}
                    </td>
                    <td className="p-2 border border-slate-300">{row.date}</td>
                    <td className="p-2 border border-slate-300 font-mono tabular-nums">
                      {formatArabicTime12(row.checkInAt)}
                    </td>
                    <td className="p-2 border border-slate-300 font-mono tabular-nums">
                      {hasOut ? formatArabicTime12(row.checkOutAt as number) : 'قيد الدوام'}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {hasOut ? formatDurationArabic(row.durationMinutes) : '—'}
                    </td>
                    <td className="p-2 border border-slate-300">
                      {row.verificationMethod === 'webauthn' ? 'بصمة الجهاز' : 'بصمة الشاشة'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
