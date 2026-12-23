import { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Calendar,
  Download,
  FileText,
  Fingerprint,
  Loader2,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  SystemSettings,
  User,
} from '../types/attendance';
import {
  buildEmployeeMonthlyDetailReport,
  formatArabicDate,
  formatMinutesToArabicTime,
  formatWorkedHoursArabic,
  getLocalDateString,
  getShiftLabel,
} from '../utils/attendanceLogic';

interface EmployeePdfReportModalProps {
  employee: User;
  allUsers: User[];
  records: AttendanceRecord[];
  settings: SystemSettings;
  initialMonth?: string;
  onClose: () => void;
}

const STATUS_BAR_COLOR: Record<AttendanceStatus, string> = {
  on_time: '#10B981',
  late: '#F59E0B',
  early_leave: '#FB923C',
  absent: '#F43F5E',
};

const STATUS_BADGE_CLASSES: Record<AttendanceStatus, string> = {
  on_time: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  late: 'bg-amber-50 text-amber-800 border-amber-200',
  early_leave: 'bg-orange-50 text-orange-800 border-orange-200',
  absent: 'bg-rose-50 text-rose-800 border-rose-200',
};

export function EmployeePdfReportModal({
  employee,
  allUsers,
  records,
  settings,
  initialMonth,
  onClose,
}: EmployeePdfReportModalProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => initialMonth || getLocalDateString().slice(0, 7)
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const reportSheetRef = useRef<HTMLDivElement>(null);

  const report = useMemo(
    () =>
      buildEmployeeMonthlyDetailReport(
        employee,
        allUsers,
        records,
        selectedMonth,
        settings
      ),
    [employee, allUsers, records, selectedMonth, settings]
  );

  const monthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return selectedMonth;
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
      year: 'numeric',
      month: 'long',
    }).format(new Date(y, m - 1, 1));
  }, [selectedMonth]);

  const shiftSchedule = settings.shifts[employee.shift];

  const handleDownloadPdf = async () => {
    const node = reportSheetRef.current;
    if (!node) return;

    setIsExporting(true);
    setExportError(null);

    try {
      let dataUrl: string;
      try {
        dataUrl = await toPng(node, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          cacheBust: true,
        });
      } catch {
        // Fallback if remote stylesheet font embedding is blocked by browser CORS policy
        dataUrl = await toPng(node, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          skipFonts: true,
        });
      }

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('تعذر تحميل صورة التقرير'));
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const printableWidth = pageWidth - margin * 2;
      const printableHeight = pageHeight - margin * 2;
      const imgHeightMm = (img.height * printableWidth) / img.width;

      let heightLeft = imgHeightMm;
      let yOffset = margin;

      pdf.addImage(dataUrl, 'PNG', margin, yOffset, printableWidth, imgHeightMm);
      heightLeft -= printableHeight;

      while (heightLeft > 1) {
        yOffset -= printableHeight;
        pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', margin, yOffset, printableWidth, imgHeightMm);
        heightLeft -= printableHeight;
      }

      const safeName = employee.name.trim().replace(/\s+/g, '-');
      pdf.save(`تقرير-أداء-${safeName}-${selectedMonth}.pdf`);
    } catch {
      setExportError(
        'تعذر إنشاء ملف PDF تلقائياً في هذا المتصفح. يمكنك المحاولة مرة أخرى.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-report-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Modal Controls */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" aria-hidden="true" />
            <h2
              id="pdf-report-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              تقرير أداء الموظف الفردي (PDF)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Calendar
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="اختيار شهر التقرير"
                className="h-9 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting}
              className="h-9 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isExporting ? 'جاري التصدير...' : 'تصدير PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المعاينة"
              className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {exportError && (
          <div
            role="alert"
            className="mx-6 mt-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300 shrink-0"
          >
            {exportError}
          </div>
        )}

        {/* Printable Light-Surface A4 Preview Area */}
        <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-6">
          <div
            ref={reportSheetRef}
            dir="rtl"
            className="mx-auto bg-white text-slate-900 border border-slate-200 rounded-xl shadow-xs p-6 sm:p-8 max-w-[780px] space-y-6"
          >
            {/* PDF Header */}
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Fingerprint className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-slate-900">
                    نظام بصمة — تقرير الأداء الشهري للموظف
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    الفترة المشمولة بالتقرير:{' '}
                    <span className="font-semibold text-slate-800">{monthLabel}</span>
                  </p>
                </div>
              </div>

              <div className="text-left text-xs text-slate-500 tabular-nums shrink-0">
                <div>تاريخ الإصدار</div>
                <div className="font-semibold text-slate-800 mt-0.5">
                  {formatArabicDate(getLocalDateString())}
                </div>
              </div>
            </div>

            {/* Employee Metadata Card */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs">
              <div>
                <div className="text-slate-500">اسم الموظف</div>
                <div className="font-bold text-slate-900 text-sm mt-0.5">
                  {employee.name}
                </div>
              </div>
              <div>
                <div className="text-slate-500">البريد الإلكتروني</div>
                <div className="font-mono text-slate-800 mt-1 truncate" dir="ltr">
                  {employee.email}
                </div>
              </div>
              <div>
                <div className="text-slate-500">القسم والمسمى</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {employee.department}
                </div>
                <div className="text-slate-500">{employee.jobTitle}</div>
              </div>
              <div>
                <div className="text-slate-500">الوردية المعتمدة</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {getShiftLabel(employee.shift)}
                </div>
                <div className="font-mono text-slate-600 tabular-nums">
                  {formatMinutesToArabicTime(shiftSchedule.startTime)} -{' '}
                  {formatMinutesToArabicTime(shiftSchedule.endTime)}
                </div>
              </div>
            </div>

            {/* Monthly Evaluation & KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] text-slate-500">إجمالي ساعات العمل</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {formatWorkedHoursArabic(report.summary.totalWorkedMinutes)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] text-slate-500">أيام الحضور / الغياب</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                  <span className="text-emerald-700">{report.summary.presentDays}</span>
                  <span className="text-slate-400 mx-1">/</span>
                  <span className="text-rose-700">{report.summary.absentCount}</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-[11px] text-slate-500">نسبة الالتزام بالموعد</div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                  {report.punctualityRate}%
                </div>
              </div>

              <div className="rounded-xl border border-slate-900 bg-slate-900 text-white p-3.5">
                <div className="text-[11px] text-slate-300 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>التقييم الشهري</span>
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-lg font-bold font-mono tabular-nums">
                    {report.performanceScore}%
                  </span>
                  <span className="text-xs font-semibold text-emerald-300">
                    ({report.evaluationGrade})
                  </span>
                </div>
              </div>
            </div>

            {/* Monthly Evaluation Narrative Box */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-900">
                  ملخص التقييم الشهري للأداء والانضباط
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {report.evaluationNotes}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs shrink-0 tabular-nums">
                <div>
                  <span className="text-slate-500">في الموعد: </span>
                  <strong className="font-mono text-emerald-700">
                    {report.summary.onTimeCount}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">تأخير: </span>
                  <strong className="font-mono text-amber-700">
                    {report.summary.lateCount} ({report.summary.totalLateMinutes} د)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">انصراف مبكر: </span>
                  <strong className="font-mono text-orange-700">
                    {report.summary.earlyLeaveCount}
                  </strong>
                </div>
              </div>
            </div>

            {/* Embedded Daily Hours & Status Chart */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    الرسم البياني لساعات العمل اليومية وحالة الانضباط
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    توزيع ساعات العمل الفعلية خلال أيام الشهر المقيّمة
                  </p>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                    في الموعد
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    متأخر
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-orange-400 inline-block" />
                    انصراف مبكر
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                    غائب
                  </span>
                </div>
              </div>

              {report.dailyLogs.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-slate-400">
                  لا توجد سجلات حضور مسجلة لهذا الموظف في الشهر المحدد.
                </div>
              ) : (
                <div className="overflow-x-auto flex justify-center" dir="ltr">
                  <BarChart
                    width={660}
                    height={200}
                    data={report.dailyLogs}
                    margin={{ top: 10, right: 16, left: -10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis
                      dataKey="dayLabel"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                      unit="h"
                    />
                    <Bar
                      dataKey="workedHours"
                      isAnimationActive={false}
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    >
                      {report.dailyLogs.map((entry) => (
                        <Cell
                          key={entry.date}
                          fill={STATUS_BAR_COLOR[entry.status]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </div>
              )}
            </div>

            {/* Individual Attendance Log Table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  سجل الحضور والانصراف التفصيلي للشهر
                </h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {report.dailyLogs.length} يوم مقيّم
                </span>
              </div>

              {report.dailyLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  لا توجد أيام مسجلة في هذا الشهر.
                </div>
              ) : (
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-white">
                      <th className="py-2.5 px-3">التاريخ</th>
                      <th className="py-2.5 px-3">الحضور</th>
                      <th className="py-2.5 px-3">الانصراف</th>
                      <th className="py-2.5 px-3">ساعات العمل</th>
                      <th className="py-2.5 px-3">التأخير / المبكر</th>
                      <th className="py-2.5 px-3">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {report.dailyLogs.map((log) => (
                      <tr key={log.date}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 tabular-nums">
                          {formatArabicDate(log.date)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                          {log.checkInDisplay
                            ? formatMinutesToArabicTime(log.checkInDisplay)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                          {log.checkOutDisplay
                            ? formatMinutesToArabicTime(log.checkOutDisplay)
                            : log.status === 'absent'
                              ? '—'
                              : 'قيد الدوام'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-slate-900">
                          {log.workedMinutes > 0
                            ? formatWorkedHoursArabic(log.workedMinutes)
                            : '0 س 00 د'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                          {log.lateMinutes > 0
                            ? `تأخير ${log.lateMinutes} د`
                            : log.earlyLeaveMinutes > 0
                              ? `مبكر ${log.earlyLeaveMinutes} د`
                              : '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${STATUS_BADGE_CLASSES[log.status]}`}
                          >
                            {log.statusLabel}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Official Footer */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
              <span>تقرير إلكتروني صادر عن نظام بصمة لإدارة الحضور والانصراف</span>
              <span>نسبة الحضور الشهرية: {report.attendanceRate}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
