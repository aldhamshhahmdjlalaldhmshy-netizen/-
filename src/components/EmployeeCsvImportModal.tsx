import { ChangeEvent, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { User } from '../types/attendance';
import { getShiftLabel } from '../utils/attendanceLogic';
import {
  downloadEmployeeCsvTemplate,
  ParsedEmployeeRow,
  parseEmployeesCsv,
} from '../utils/csvEmployeeParser';

interface EmployeeCsvImportModalProps {
  existingUsers: User[];
  onClose: () => void;
  onConfirmImport: (rows: ParsedEmployeeRow[], updateExisting: boolean) => void;
}

export function EmployeeCsvImportModal({
  existingUsers,
  onClose,
  onConfirmImport,
}: EmployeeCsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedEmployeeRow[]>([]);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setHeaderError(null);

    try {
      const text = await file.text();
      const result = parseEmployeesCsv(text, existingUsers);
      if (result.headerError) {
        setHeaderError(result.headerError);
        setParsedRows([]);
      } else if (result.rows.length === 0) {
        setHeaderError('لم يتم العثور على صفوف موظفين داخل الملف.');
        setParsedRows([]);
      } else {
        setParsedRows(result.rows);
      }
    } catch {
      setHeaderError('تعذر قراءة الملف. تأكد من أنه ملف CSV بترميز UTF-8.');
      setParsedRows([]);
    }
  };

  const summary = useMemo(() => {
    const newCount = parsedRows.filter((r) => r.validationStatus === 'new').length;
    const duplicateExistingCount = parsedRows.filter(
      (r) => r.validationStatus === 'duplicate_existing'
    ).length;
    const invalidCount = parsedRows.filter(
      (r) =>
        r.validationStatus === 'invalid' || r.validationStatus === 'duplicate_csv'
    ).length;
    const actionableCount = updateExisting
      ? newCount + duplicateExistingCount
      : newCount;

    return { newCount, duplicateExistingCount, invalidCount, actionableCount };
  }, [parsedRows, updateExisting]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="csv-import-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                استيراد الموظفين من ملف CSV
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ارفع قائمة الموظفين دفعة واحدة مع التحقق التلقائي من صحة البريد الإلكتروني وعدم التكرار.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الاستيراد"
            className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Instructions & Sample Template Download */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="font-bold text-slate-900 dark:text-slate-100">
                الأعمدة المدعومة في الملف:
              </div>
              <p className="leading-relaxed">
                <span className="font-semibold">الاسم الكامل</span>،{' '}
                <span className="font-semibold">البريد الإلكتروني</span>، القسم، المسمى الوظيفي،
                الوردية (صباحية / مسائية)، الحالة (نشط / موقوف).
              </p>
            </div>
            <button
              type="button"
              onClick={downloadEmployeeCsvTemplate}
              className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تحميل نموذج CSV</span>
            </button>
          </div>

          {/* File Picker Zone */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-500 dark:hover:border-slate-500 bg-slate-50/70 dark:bg-slate-800/40 p-6 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
            >
              <Upload className="w-7 h-7 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {fileName ? `الملف المحدد: ${fileName}` : 'اضغط لاختيار ملف CSV من جهازك'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                يدعم الفاصلة (,) أو الفاصلة المنقوطة (;) بترميز UTF-8
              </div>
            </button>
          </div>

          {headerError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{headerError}</span>
            </div>
          )}

          {/* Parsed Preview & Duplicate Policy */}
          {parsedRows.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">موظفون جدد</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {summary.newCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">مسجلون مسبقاً</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                    {summary.duplicateExistingCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">صفوف غير صالحة</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
                    {summary.invalidCount}
                  </div>
                </div>
              </div>

              {summary.duplicateExistingCount > 0 && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateExisting}
                    onChange={(e) => setUpdateExisting(e.target.checked)}
                    className="w-4 h-4 accent-slate-900 dark:accent-emerald-500"
                  />
                  <span>
                    تحديث بيانات الموظفين المسجلين مسبقاً (بدلاً من تخطيهم)
                  </span>
                </label>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <th className="py-2.5 px-3 whitespace-nowrap">#</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">الاسم</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">البريد الإلكتروني</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">القسم</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">الوردية</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">حالة الصف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {parsedRows.map((row) => (
                        <tr key={`${row.rowNumber}-${row.email}`}>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {row.rowNumber}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {row.name || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap" dir="ltr">
                            {row.email || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {row.department}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {getShiftLabel(row.shift)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.validationStatus === 'new' && (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>جديد — جاهز للإضافة</span>
                              </span>
                            )}
                            {row.validationStatus === 'duplicate_existing' && (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {updateExisting ? 'موجود — سيتم تحديثه' : 'موجود — سيتم تخطيه'}
                                </span>
                              </span>
                            )}
                            {(row.validationStatus === 'invalid' ||
                              row.validationStatus === 'duplicate_csv') && (
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{row.errorReason || 'صف غير صالح'}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={summary.actionableCount === 0}
            onClick={() => onConfirmImport(parsedRows, updateExisting)}
            className="h-10 px-5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              تأكيد استيراد ({summary.actionableCount}) موظف
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
