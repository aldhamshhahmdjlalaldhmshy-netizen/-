import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileDown,
  Fingerprint,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminFingerprintConfig,
  DEFAULT_ADMIN_PIN,
  ROLE_PERMISSION_PRESETS,
} from '../data/pharmacyDefaults';
import {
  isWebAuthnSupported,
  registerWebAuthnPasskey,
  verifyWebAuthnPasskey,
} from '../services/biometricService';
import {
  ActiveAuthSession,
  EmployeeAttendanceEntry,
  PharmacistAccount,
} from '../types/pharmacy';
import { AttendancePdfExportModal } from './AttendancePdfExportModal';
import { InScreenFingerprintPad } from './InScreenFingerprintPad';

interface StaffEmployeeView {
  id: string;
  isOwner: boolean;
  name: string;
  roleTitle: string;
  pin: string;
  active: boolean;
  webAuthnCredentialId?: string;
  attendanceLog: EmployeeAttendanceEntry[];
}

interface FingerprintAttendanceModalProps {
  isOpen: boolean;
  pharmacyName: string;
  subAccounts: PharmacistAccount[];
  adminPin: string;
  fingerprintConfig: AdminFingerprintConfig;
  authSession: ActiveAuthSession | null;
  canManageEmployees: boolean;
  onUpdateSubAccounts: (nextAccounts: PharmacistAccount[]) => void;
  onUpdateOwnerFingerprint: (nextConfig: AdminFingerprintConfig) => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
  onClose: () => void;
}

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

function exportAttendanceLogCsv(employees: StaffEmployeeView[], pharmacyName: string): void {
  const headers = [
    'اسم الموظف',
    'المسمى الوظيفي',
    'التاريخ',
    'وقت الدخول',
    'وقت الخروج',
    'مدة الدوام (بالدقائق)',
    'طريقة التحقق',
    'ملاحظة',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows: string[] = [];
  for (const emp of employees) {
    for (const entry of emp.attendanceLog) {
      rows.push(
        [
          emp.name,
          emp.roleTitle,
          entry.date,
          formatArabicTime12(entry.checkInAt),
          entry.checkOutAt ? formatArabicTime12(entry.checkOutAt) : 'لم يسجل خروج بعد',
          typeof entry.durationMinutes === 'number' ? entry.durationMinutes : '-',
          entry.verificationMethod === 'webauthn' ? 'بصمة الجهاز (WebAuthn)' : 'بصمة الشاشة',
          entry.note || '-',
        ]
          .map(escapeCell)
          .join(',')
      );
    }
  }

  const csvContent = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (pharmacyName || 'pharmacy').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
  link.href = url;
  link.download = `${safeName}-attendance-${getLocalDateKey()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FingerprintAttendanceModal({
  isOpen,
  pharmacyName,
  subAccounts,
  adminPin,
  fingerprintConfig,
  authSession,
  canManageEmployees,
  onUpdateSubAccounts,
  onUpdateOwnerFingerprint,
  onNotify,
  onClose,
}: FingerprintAttendanceModalProps) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('owner');
  const [exportEmployeeIds, setExportEmployeeIds] = useState<string[]>([]);
  const [isPdfExportOpen, setIsPdfExportOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [logFilter, setLogFilter] = useState<'all' | 'today' | 'month'>('all');
  const [scanPadKey, setScanPadKey] = useState(0);
  const [isWebAuthnBusy, setIsWebAuthnBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');

  // Quick add employee inline form (for managers)
  const [showQuickAddForm, setShowQuickAddForm] = useState(false);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpRole, setNewEmpRole] = useState('صيدلي مناوب');
  const [newEmpPin, setNewEmpPin] = useState('');

  const webAuthnSupported = useMemo(() => isWebAuthnSupported(), []);

  const employees: StaffEmployeeView[] = useMemo(() => {
    const ownerEntry: StaffEmployeeView = {
      id: 'owner',
      isOwner: true,
      name: 'المدير العام',
      roleTitle: 'صاحب الصيدلية',
      pin: adminPin,
      active: true,
      webAuthnCredentialId: fingerprintConfig.webAuthnCredentialId,
      attendanceLog: fingerprintConfig.attendanceLog || [],
    };

    const staffEntries: StaffEmployeeView[] = subAccounts.map((acc) => ({
      id: acc.id,
      isOwner: false,
      name: acc.name,
      roleTitle: acc.roleTitle,
      pin: acc.pin,
      active: acc.active,
      webAuthnCredentialId: acc.webAuthnCredentialId,
      attendanceLog: acc.attendanceLog || [],
    }));

    return [ownerEntry, ...staffEntries];
  }, [adminPin, fingerprintConfig, subAccounts]);

  const selectedEmployee = useMemo(
    () => employees.find((emp) => emp.id === selectedEmployeeId) || employees[0],
    [employees, selectedEmployeeId]
  );

  // Sync default selected employee on open
  useEffect(() => {
    if (!isOpen) return;
    setPinInput('');
    setNoteInput('');
    setErrorMsg('');
    setStatusFeedback('');
    setShowQuickAddForm(false);
    setIsPdfExportOpen(false);
    setScanPadKey((k) => k + 1);

    let defaultId = 'owner';
    if (authSession?.role === 'pharmacist' && authSession.accountId) {
      defaultId = authSession.accountId;
    } else if (subAccounts.length > 0 && authSession?.role !== 'owner') {
      const firstActive = subAccounts.find((a) => a.active);
      defaultId = firstActive ? firstActive.id : 'owner';
    }
    setSelectedEmployeeId(defaultId);
    setExportEmployeeIds([defaultId]);
  }, [isOpen, authSession, subAccounts]);

  // Live clock tick while open
  useEffect(() => {
    if (!isOpen) return;
    setNowTick(Date.now());
    const interval = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  // Close on Escape (only when nested PDF modal isn't open)
  useEffect(() => {
    if (!isOpen || isPdfExportOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isPdfExportOpen, onClose]);

  if (!isOpen || !selectedEmployee) return null;

  const currentOpenSession =
    selectedEmployee.attendanceLog.find((entry) => typeof entry.checkOutAt !== 'number') || null;
  const actionType: 'check_in' | 'check_out' = currentOpenSession ? 'check_out' : 'check_in';

  const commitAttendanceAction = (method: 'webauthn' | 'inscreen_fingerprint') => {
    const now = Date.now();
    const todayStr = getLocalDateKey(new Date(now));
    const cleanNote = noteInput.trim();
    const currentLog = selectedEmployee.attendanceLog;

    let nextLog: EmployeeAttendanceEntry[];
    let feedbackText = '';

    if (currentOpenSession) {
      const durationMinutes = Math.max(
        0,
        Math.round((now - currentOpenSession.checkInAt) / 60000)
      );
      nextLog = currentLog.map((entry) =>
        entry.id === currentOpenSession.id
          ? {
              ...entry,
              checkOutAt: now,
              durationMinutes,
              note: cleanNote ? (entry.note ? `${entry.note} · ${cleanNote}` : cleanNote) : entry.note,
            }
          : entry
      );
      feedbackText = `تم تسجيل وقت خروج «${selectedEmployee.name}» بنجاح (${formatArabicTime12(now)} — مدة العمل: ${formatDurationArabic(durationMinutes)}).`;
    } else {
      const newEntry: EmployeeAttendanceEntry = {
        id: `att-${now}-${Math.random().toString(36).slice(2, 6)}`,
        date: todayStr,
        checkInAt: now,
        verificationMethod: method,
        note: cleanNote || undefined,
      };
      nextLog = [newEntry, ...currentLog];
      feedbackText = `تم تسجيل وقت دخول «${selectedEmployee.name}» بنجاح (${formatArabicTime12(now)}).`;
    }

    if (selectedEmployee.isOwner) {
      onUpdateOwnerFingerprint({
        ...fingerprintConfig,
        attendanceLog: nextLog,
      });
    } else {
      const nextAccounts = subAccounts.map((acc) =>
        acc.id === selectedEmployee.id ? { ...acc, attendanceLog: nextLog } : acc
      );
      onUpdateSubAccounts(nextAccounts);
    }

    setPinInput('');
    setNoteInput('');
    setErrorMsg('');
    setStatusFeedback(feedbackText);
    setScanPadKey((k) => k + 1);
    onNotify?.(feedbackText, 'success');
  };

  const handleBeforeInScreenScan = (): boolean => {
    setErrorMsg('');
    setStatusFeedback('');
    if (!selectedEmployee.active) {
      setErrorMsg('تم إيقاف هذا الموظف مؤقتًا ولا يمكنه تسجيل الحضور.');
      return false;
    }
    if (pinInput.trim() !== selectedEmployee.pin) {
      setErrorMsg('يرجى إدخال رمز التحقق الشخصي (PIN) الصحيح للموظف المحدد قبل مسح البصمة.');
      return false;
    }
    return true;
  };

  const handleRegisterWebAuthnForEmployee = async () => {
    setErrorMsg('');
    setStatusFeedback('');
    if (!selectedEmployee.active) {
      setErrorMsg('حساب الموظف موقوف حاليًا.');
      return;
    }
    if (pinInput.trim() !== selectedEmployee.pin) {
      setErrorMsg('أدخل رمز التحقق (PIN) الصحيح للموظف أولًا لربط بصمة الجهاز.');
      return;
    }

    setIsWebAuthnBusy(true);
    try {
      const safeEmail = `${selectedEmployee.id}@pharmacy.local`;
      const res = await registerWebAuthnPasskey(
        selectedEmployee.id,
        safeEmail,
        selectedEmployee.name
      );
      if (!res.ok || !res.credentialId) {
        setErrorMsg(res.error || 'تعذر ربط بصمة الجهاز.');
        return;
      }

      if (selectedEmployee.isOwner) {
        onUpdateOwnerFingerprint({
          ...fingerprintConfig,
          webAuthnCredentialId: res.credentialId,
        });
      } else {
        const nextAccounts = subAccounts.map((acc) =>
          acc.id === selectedEmployee.id
            ? { ...acc, webAuthnCredentialId: res.credentialId }
            : acc
        );
        onUpdateSubAccounts(nextAccounts);
      }
      setPinInput('');
      setStatusFeedback(`تم ربط بصمة الجهاز (WebAuthn) بالموظف «${selectedEmployee.name}» بنجاح.`);
    } finally {
      setIsWebAuthnBusy(false);
    }
  };

  const handleVerifyWithWebAuthn = async () => {
    setErrorMsg('');
    setStatusFeedback('');
    if (!selectedEmployee.active) {
      setErrorMsg('تم إيقاف هذا الموظف مؤقتًا.');
      return;
    }
    if (!selectedEmployee.webAuthnCredentialId) {
      setErrorMsg('لم يتم ربط بصمة الجهاز لهذا الموظف بعد.');
      return;
    }

    setIsWebAuthnBusy(true);
    try {
      const res = await verifyWebAuthnPasskey(selectedEmployee.webAuthnCredentialId);
      if (!res.ok) {
        setErrorMsg(
          res.error || 'تعذر التحقق عبر بصمة الجهاز؛ يمكنك استخدام ماسح بصمة الشاشة مع الرمز.'
        );
        return;
      }
      commitAttendanceAction('webauthn');
    } finally {
      setIsWebAuthnBusy(false);
    }
  };

  const handleDeleteAttendanceEntry = (entryId: string) => {
    if (!canManageEmployees) return;
    const nextLog = selectedEmployee.attendanceLog.filter((item) => item.id !== entryId);
    if (selectedEmployee.isOwner) {
      onUpdateOwnerFingerprint({
        ...fingerprintConfig,
        attendanceLog: nextLog,
      });
    } else {
      onUpdateSubAccounts(
        subAccounts.map((acc) =>
          acc.id === selectedEmployee.id ? { ...acc, attendanceLog: nextLog } : acc
        )
      );
    }
    setStatusFeedback('تم حذف سجل الحضور المحدد.');
  };

  const handleQuickAddEmployee = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanName = newEmpName.trim();
    const cleanRole = newEmpRole.trim() || 'صيدلي مناوب';
    const cleanPin = newEmpPin.trim();
    if (!cleanName) {
      setErrorMsg('يرجى إدخال اسم الموظف.');
      return;
    }
    if (cleanPin.length < 4) {
      setErrorMsg('يجب أن يتكون رمز الموظف (PIN) من 4 أحرف أو أرقام على الأقل.');
      return;
    }

    const newEmployee: PharmacistAccount = {
      id: `pharm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      roleTitle: cleanRole,
      pin: cleanPin,
      active: true,
      permissions: { ...ROLE_PERMISSION_PRESETS[0].permissions },
      createdAt: Date.now(),
      attendanceLog: [],
    };

    onUpdateSubAccounts([newEmployee, ...subAccounts]);
    setSelectedEmployeeId(newEmployee.id);
    setNewEmpName('');
    setNewEmpRole('صيدلي مناوب');
    setNewEmpPin('');
    setShowQuickAddForm(false);
    setStatusFeedback(`تمت إضافة الموظف «${cleanName}» وتجهيز مصفوفة سجل حضوره بنجاح.`);
  };

  const todayKey = getLocalDateKey(new Date(nowTick));
  const currentMonthKey = todayKey.slice(0, 7);

  const filteredLogs = selectedEmployee.attendanceLog.filter((entry) => {
    if (logFilter === 'today') return entry.date === todayKey;
    if (logFilter === 'month') return entry.date.startsWith(currentMonthKey);
    return true;
  });

  const totalWorkedMinutes = filteredLogs.reduce(
    (sum, item) => sum + (item.durationMinutes || 0),
    0
  );
  const completedShiftsCount = filteredLogs.filter((item) => typeof item.checkOutAt === 'number').length;
  const activeCheckedInCount = employees.filter((emp) =>
    emp.attendanceLog.some((e) => typeof e.checkOutAt !== 'number')
  ).length;
  const totalAllLogsCount = employees.reduce((sum, emp) => sum + emp.attendanceLog.length, 0);

  const liveClockStr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(nowTick));

  const liveDateStr = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(nowTick));

  const toggleExportSelection = (empId: string) => {
    setExportEmployeeIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleOpenPdfExport = () => {
    if (exportEmployeeIds.length === 0) {
      setExportEmployeeIds([selectedEmployee.id]);
    }
    setIsPdfExportOpen(true);
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px] ${
          isPdfExportOpen ? 'print:hidden' : ''
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fingerprint-attendance-title"
        onClick={onClose}
      >
        <div
          className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                <Fingerprint className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="fingerprint-attendance-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate"
                >
                  نظام البصمة — حضور وانصراف الموظفين
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 truncate">
                  {liveDateStr} · <span className="font-mono tabular-nums text-teal-800 font-semibold">{liveClockStr}</span> · متواجدون الآن: <strong className="text-slate-800 tabular-nums">{activeCheckedInCount}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenPdfExport}
                disabled={totalAllLogsCount === 0}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  تصدير PDF
                  {exportEmployeeIds.length > 0 ? ` (${exportEmployeeIds.length})` : ''}
                </span>
              </button>

              {totalAllLogsCount > 0 && (
                <button
                  type="button"
                  onClick={() => exportAttendanceLogCsv(employees, pharmacyName)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>تصدير CSV</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق نظام البصمة"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {statusFeedback && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{statusFeedback}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Right Column: Employee Roster & Biometric Verification */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>اختر الموظف للتحقق ({employees.length})</span>
                </h3>
                {canManageEmployees && (
                  <button
                    type="button"
                    onClick={() => setShowQuickAddForm((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{showQuickAddForm ? 'إخفاء النموذج' : 'إضافة موظف'}</span>
                  </button>
                )}
              </div>

              {showQuickAddForm && canManageEmployees && (
                <form
                  onSubmit={handleQuickAddEmployee}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <p className="text-xs font-bold text-slate-900">إضافة موظف جديد لسجل البصمة</p>
                  <input
                    type="text"
                    value={newEmpName}
                    onChange={(e) => setNewEmpName(e.target.value)}
                    placeholder="الاسم الكامل للموظف"
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newEmpRole}
                      onChange={(e) => setNewEmpRole(e.target.value)}
                      placeholder="المسمى الوظيفي"
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={newEmpPin}
                      onChange={(e) => setNewEmpPin(e.target.value)}
                      placeholder="PIN (4+ أرقام)"
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 w-full min-h-[40px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>حفظ الموظف وإنشاء سجله</span>
                  </button>
                </form>
              )}

              {/* Employee Selector List (with multi-select checkboxes for PDF export) */}
              <div className="space-y-2">
                {employees.length > 1 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span>المحدّدون لتصدير PDF: {exportEmployeeIds.length} من {employees.length}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setExportEmployeeIds(
                          exportEmployeeIds.length === employees.length
                            ? [selectedEmployee.id]
                            : employees.map((e) => e.id)
                        )
                      }
                      className="text-teal-700 hover:text-teal-900 font-semibold cursor-pointer"
                    >
                      {exportEmployeeIds.length === employees.length
                        ? 'تحديد الحالي فقط'
                        : 'تحديد جميع الموظفين'}
                    </button>
                  </div>
                )}

                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {employees.map((emp) => {
                    const isSelected = emp.id === selectedEmployee.id;
                    const isCheckedForPdf = exportEmployeeIds.includes(emp.id);
                    const openEntry = emp.attendanceLog.find(
                      (item) => typeof item.checkOutAt !== 'number'
                    );
                    return (
                      <div
                        key={emp.id}
                        className={`w-full rounded-xl border transition-colors flex items-center gap-2 px-3 py-2.5 ${
                          isSelected
                            ? 'bg-teal-50/70 border-teal-600 ring-1 ring-teal-600/30'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isCheckedForPdf}
                          onChange={() => toggleExportSelection(emp.id)}
                          aria-label={`تحديد ${emp.name} لتصدير PDF`}
                          title="تحديد الموظف في تقرير PDF"
                          className="w-4 h-4 accent-teal-700 rounded shrink-0 cursor-pointer"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmployeeId(emp.id);
                            setPinInput('');
                            setErrorMsg('');
                            setStatusFeedback('');
                            setScanPadKey((k) => k + 1);
                          }}
                          className="flex-1 text-right min-w-0 flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <UserCheck
                                className={`w-4 h-4 shrink-0 ${
                                  isSelected ? 'text-teal-700' : 'text-slate-400'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="font-bold text-sm text-slate-900 truncate">
                                {emp.name}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              {emp.roleTitle} · السجلات:{' '}
                              <span className="tabular-nums font-medium">
                                {emp.attendanceLog.length}
                              </span>
                              {!emp.active && ' · موقوف'}
                            </p>
                          </div>

                          <span
                            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                              openEntry ? 'text-teal-700' : 'text-slate-500'
                            }`}
                          >
                            {openEntry
                              ? `داخل الدوام (${formatArabicTime12(openEntry.checkInAt)})`
                              : 'خارج الدوام'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Employee Identity Verification & Fingerprint Controls */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="text-slate-600">الإجراء التالي للموظف:</span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-bold ${
                      actionType === 'check_in' ? 'text-teal-800' : 'text-amber-700'
                    }`}
                  >
                    {actionType === 'check_in' ? (
                      <>
                        <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>تسجيل وقت الدخول</span>
                      </>
                    ) : (
                      <>
                        <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>تسجيل وقت الخروج</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Personal Verification PIN + Optional Note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="attendance-emp-pin"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      رمز التحقق الشخصي (PIN) <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <KeyRound
                        className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="attendance-emp-pin"
                        type="password"
                        dir="ltr"
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder="••••"
                        className="w-full min-h-[42px] pr-9 pl-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                      />
                    </div>
                    {selectedEmployee.isOwner && adminPin === DEFAULT_ADMIN_PIN && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        الرمز الافتراضي للمدير: <span dir="ltr" className="font-mono font-semibold">{DEFAULT_ADMIN_PIN}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="attendance-note"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      ملاحظة الوردية (اختياري)
                    </label>
                    <input
                      id="attendance-note"
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="مثال: مناوبة مسائية"
                      className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                </div>

                {/* WebAuthn API Biometric Option (when available in browser) */}
                {webAuthnSupported && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                        <span>واجهة بصمة الجهاز (WebAuthn API)</span>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {selectedEmployee.webAuthnCredentialId ? 'مرتبطة بالموظف' : 'غير مرتبطة بعد'}
                      </span>
                    </div>

                    {selectedEmployee.webAuthnCredentialId ? (
                      <button
                        type="button"
                        disabled={isWebAuthnBusy || !selectedEmployee.active}
                        onClick={() => void handleVerifyWithWebAuthn()}
                        className={`w-full min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                          actionType === 'check_in'
                            ? 'bg-teal-700 hover:bg-teal-800 text-white'
                            : 'bg-amber-600 hover:bg-amber-700 text-white'
                        }`}
                      >
                        <Fingerprint className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {isWebAuthnBusy
                            ? 'جاري التحقق عبر بصمة الجهاز...'
                            : actionType === 'check_in'
                              ? 'تحقق ببصمة الجهاز لتسجيل الدخول'
                              : 'تحقق ببصمة الجهاز لتسجيل الخروج'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isWebAuthnBusy || !selectedEmployee.active}
                        onClick={() => void handleRegisterWebAuthnForEmployee()}
                        className="w-full min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isWebAuthnBusy
                          ? 'جاري ربط بصمة الجهاز...'
                          : 'ربط بصمة الجهاز بهذا الموظف (بعد إدخال PIN)'}
                      </button>
                    )}
                  </div>
                )}

                {/* In-Screen Fingerprint Touch Sensor Pad */}
                <InScreenFingerprintPad
                  key={`${selectedEmployee.id}-${scanPadKey}`}
                  disabled={!selectedEmployee.active}
                  title={
                    actionType === 'check_in'
                      ? `بصمة تسجيل دخول — ${selectedEmployee.name}`
                      : `بصمة تسجيل خروج — ${selectedEmployee.name}`
                  }
                  subtitle={
                    actionType === 'check_in'
                      ? 'أدخل رمز التحقق (PIN) ثم اضغط مطولًا على مستشعر البصمة لتسجيل وقت الحضور'
                      : 'أدخل رمز التحقق (PIN) ثم اضغط مطولًا على مستشعر البصمة لتسجيل وقت الانصراف'
                  }
                  onBeforeScan={handleBeforeInScreenScan}
                  onVerified={() => commitAttendanceAction('inscreen_fingerprint')}
                />
              </div>
            </div>

            {/* Left Column: Selected Employee Attendance Array */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                    سجل حضور: {selectedEmployee.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedEmployee.roleTitle} · مصفوفة السجلات المرتبطة بالموظف ({selectedEmployee.attendanceLog.length})
                  </p>
                </div>

                {/* Segmented Filter */}
                <div
                  role="tablist"
                  aria-label="تصفية سجل الحضور"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  {[
                    { id: 'all' as const, label: 'الكل' },
                    { id: 'today' as const, label: 'اليوم' },
                    { id: 'month' as const, label: 'هذا الشهر' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={logFilter === tab.id}
                      onClick={() => setLogFilter(tab.id)}
                      className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        logFilter === tab.id
                          ? 'bg-white text-teal-800 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean Metric Summary Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="block text-xs text-slate-500">مرات الدخول</span>
                  <span className="block text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {filteredLogs.length}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="block text-xs text-slate-500">مناوبات مكتملة</span>
                  <span className="block text-lg font-bold text-teal-700 tabular-nums mt-0.5">
                    {completedShiftsCount}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="block text-xs text-slate-500">إجمالي الساعات</span>
                  <span className="block text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatDurationArabic(totalWorkedMinutes)}
                  </span>
                </div>
              </div>

              {/* Employee Attendance Array Table */}
              {filteredLogs.length === 0 ? (
                <div className="p-10 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-2">
                  <Clock className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-700">
                    لا توجد سجلات حضور مسجلة لهذا الموظف ضمن هذا النطاق بعد.
                  </p>
                  <p className="text-xs text-slate-500">
                    استخدم مستشعر البصمة أو واجهة بصمة الجهاز لتسجيل وقت الدخول أولًا.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs sm:text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">التاريخ</th>
                          <th className="py-3 px-4 whitespace-nowrap">وقت الدخول</th>
                          <th className="py-3 px-4 whitespace-nowrap">وقت الخروج</th>
                          <th className="py-3 px-4 whitespace-nowrap">المدة</th>
                          <th className="py-3 px-4 whitespace-nowrap">التحقق</th>
                          {canManageEmployees && <th className="py-3 px-3 text-center">إجراء</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredLogs.map((entry) => {
                          const isOpenEntry = typeof entry.checkOutAt !== 'number';
                          return (
                            <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                                <div>{formatArabicDateLabel(entry.date)}</div>
                                {entry.note && (
                                  <div className="text-[11px] text-slate-500 mt-0.5">{entry.note}</div>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-teal-800 font-semibold">
                                {formatArabicTime12(entry.checkInAt)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums">
                                {isOpenEntry ? (
                                  <span className="text-amber-700 font-sans font-semibold text-xs">
                                    قيد الدوام الآن
                                  </span>
                                ) : (
                                  <span className="text-slate-800 font-semibold">
                                    {formatArabicTime12(entry.checkOutAt as number)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap tabular-nums text-slate-700">
                                {isOpenEntry ? '—' : formatDurationArabic(entry.durationMinutes)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600">
                                {entry.verificationMethod === 'webauthn'
                                  ? 'بصمة الجهاز (WebAuthn)'
                                  : 'بصمة الشاشة'}
                              </td>
                              {canManageEmployees && (
                                <td className="py-3 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAttendanceEntry(entry.id)}
                                    aria-label={`حذف سجل ${entry.date}`}
                                    className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            يُحفظ سجل كل موظف في مصفوفة مرتبطة بحسابه وتُضمَّن تلقائيًا في النسخة الاحتياطية JSON.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>

    {isPdfExportOpen && (
      <AttendancePdfExportModal
        isOpen={isPdfExportOpen}
        pharmacyName={pharmacyName}
        employees={employees}
        initialSelectedEmployeeIds={
          exportEmployeeIds.length > 0 ? exportEmployeeIds : [selectedEmployee.id]
        }
        onExportSuccess={(employeeCount, rowsCount, filename) => {
          onNotify?.(
            `تم تصدير سجل الحضور (${rowsCount} سجل لـ ${employeeCount} موظف) إلى ملف PDF (${filename}) بنجاح.`,
            'success'
          );
        }}
        onClose={() => setIsPdfExportOpen(false)}
      />
    )}
    </>
  );
}
