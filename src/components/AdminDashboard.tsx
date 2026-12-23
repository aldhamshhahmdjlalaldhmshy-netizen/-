import { FormEvent, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  ClipboardList,
  Coffee,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  DailyEvaluation,
  LeaveRequest,
  ShiftType,
  SystemSettings,
  User,
} from '../types/attendance';
import {
  buildDailyComparisonSummary,
  buildDailyLogsWithAbsences,
  exportRecordsToCsv,
  formatArabicDate,
  formatMinutesToArabicTime,
  getLocalDateString,
  getShiftLabel,
} from '../utils/attendanceLogic';
import { ParsedEmployeeRow } from '../utils/csvEmployeeParser';
import { AdminDailyEvaluationPanel } from './AdminDailyEvaluationPanel';
import { AdminRequestsPanel } from './AdminRequestsPanel';
import { EmployeeCsvImportModal } from './EmployeeCsvImportModal';
import { EmployeePdfReportModal } from './EmployeePdfReportModal';
import { MonthlyReportView } from './MonthlyReportView';
import { StatusIndicator } from './StatusIndicator';

type AdminTab =
  | 'logs'
  | 'evaluations'
  | 'requests'
  | 'monthly_report'
  | 'employees'
  | 'settings';

interface AdminDashboardProps {
  users: User[];
  records: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  dailyEvaluations: DailyEvaluation[];
  settings: SystemSettings;
  adminName: string;
  isDark: boolean;
  referenceNow?: Date;
  onSaveUser: (user: User, isNew: boolean) => void;
  onImportUsers: (
    rows: ParsedEmployeeRow[],
    updateExisting: boolean
  ) => { added: number; updated: number };
  onDeleteUser: (userId: string) => void;
  onUpdateSettings: (settings: SystemSettings) => void;
  onReviewLeaveRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string
  ) => void;
  onSaveDailyEvaluation: (
    evaluation: Omit<DailyEvaluation, 'id' | 'createdAt' | 'updatedAt'>
  ) => void;
  onResetDemoData: () => void;
}

export function AdminDashboard({
  users,
  records,
  leaveRequests,
  dailyEvaluations,
  settings,
  adminName,
  isDark,
  referenceNow,
  onSaveUser,
  onImportUsers,
  onDeleteUser,
  onUpdateSettings,
  onReviewLeaveRequest,
  onSaveDailyEvaluation,
  onResetDemoData,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('logs');

  // Attendance Log Filters
  const [dateFilter, setDateFilter] = useState<string>(''); // empty = recent days + yesterday absences
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Employee Modal State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formDepartment, setFormDepartment] = useState('');
  const [formJobTitle, setFormJobTitle] = useState('');
  const [formShift, setFormShift] = useState<ShiftType>('morning');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [importFeedbackMsg, setImportFeedbackMsg] = useState<string | null>(null);
  const [pdfReportTarget, setPdfReportTarget] = useState<{
    employee: User;
    initialMonth?: string;
  } | null>(null);

  // Settings Form State
  const [draftSettings, setDraftSettings] = useState<SystemSettings>(settings);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const employeesOnly = useMemo(
    () => users.filter((u) => u.role === 'employee'),
    [users]
  );

  // Build unified logs including automatic Absent records
  const allAugmentedLogs = useMemo(() => {
    if (dateFilter) {
      return buildDailyLogsWithAbsences(users, records, dateFilter, settings);
    }

    // When showing all dates, combine existing dates + yesterday + today so absences appear automatically
    const uniqueDates = new Set<string>(records.map((r) => r.date));
    const todayStr = getLocalDateString();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    uniqueDates.add(getLocalDateString(yesterdayDate));
    uniqueDates.add(todayStr);

    const combined: AttendanceRecord[] = [];
    for (const d of Array.from(uniqueDates)) {
      combined.push(...buildDailyLogsWithAbsences(users, records, d, settings));
    }

    return combined.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.checkInDisplay || '00:00').localeCompare(a.checkInDisplay || '00:00');
    });
  }, [users, records, dateFilter, settings]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allAugmentedLogs.filter((rec) => {
      if (shiftFilter !== 'all' && rec.shift !== shiftFilter) return false;
      if (statusFilter !== 'all' && rec.primaryStatus !== statusFilter) return false;
      if (q) {
        const matchesName = rec.userName.toLowerCase().includes(q);
        const matchesEmail = rec.userEmail.toLowerCase().includes(q);
        const matchesDept = rec.department.toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesDept) return false;
      }
      return true;
    });
  }, [allAugmentedLogs, shiftFilter, statusFilter, searchQuery]);

  // KPI Metrics (based on filtered or selected view)
  const kpis = useMemo(() => {
    const onTime = filteredLogs.filter((r) => r.primaryStatus === 'on_time').length;
    const lateOrEarly = filteredLogs.filter(
      (r) => r.primaryStatus === 'late' || r.primaryStatus === 'early_leave'
    ).length;
    const absent = filteredLogs.filter((r) => r.primaryStatus === 'absent').length;
    return {
      totalEmployees: employeesOnly.filter((e) => e.active).length,
      onTime,
      lateOrEarly,
      absent,
    };
  }, [filteredLogs, employeesOnly]);

  // Quick Stat: Absent today + Attendance compliance vs yesterday
  const minuteBucket = referenceNow
    ? `${referenceNow.getFullYear()}-${referenceNow.getMonth()}-${referenceNow.getDate()}-${referenceNow.getHours()}-${referenceNow.getMinutes()}`
    : 'static';

  const dailyComparison = useMemo(
    () => buildDailyComparisonSummary(users, records, settings, referenceNow || new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users, records, settings, minuteBucket]
  );

  const openAddEmployee = () => {
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormDepartment('');
    setFormJobTitle('');
    setFormShift('morning');
    setFormActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditEmployee = (user: User) => {
    setEditingUser(user);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormDepartment(user.department);
    setFormJobTitle(user.jobTitle);
    setFormShift(user.shift);
    setFormActive(user.active);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleEmployeeSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = formName.trim();
    const cleanEmail = formEmail.trim().toLowerCase();
    if (!cleanName) {
      setFormError('يرجى إدخال اسم الموظف الكامل.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    const emailConflict = users.find(
      (u) => u.email.toLowerCase() === cleanEmail && u.id !== editingUser?.id
    );
    if (emailConflict) {
      setFormError('هذا البريد الإلكتروني مرتبط بحساب موظف آخر بالفعل.');
      return;
    }

    const userPayload: User = editingUser
      ? {
          ...editingUser,
          name: cleanName,
          email: cleanEmail,
          department: formDepartment.trim() || 'عام',
          jobTitle: formJobTitle.trim() || 'موظف',
          shift: formShift,
          active: formActive,
        }
      : {
          id: `usr-emp-${Date.now()}`,
          name: cleanName,
          email: cleanEmail,
          role: 'employee',
          department: formDepartment.trim() || 'عام',
          jobTitle: formJobTitle.trim() || 'موظف',
          shift: formShift,
          active: formActive,
          createdAt: new Date().toISOString(),
        };

    onSaveUser(userPayload, !editingUser);
    setIsModalOpen(false);
  };

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draftSettings);
    setSettingsSavedMsg('تم حفظ إعدادات الورديات والتحقق الجغرافي بنجاح.');
    window.setTimeout(() => setSettingsSavedMsg(null), 4000);
  };

  const handleSetWorkplaceToCurrentGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDraftSettings((prev) => ({
          ...prev,
          workplaceLocation: {
            ...prev.workplaceLocation,
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
          },
        }));
      },
      () => {
        setSettingsSavedMsg('تعذر جلب الإحداثيات من المتصفح، يرجى إدخالها يدوياً.');
      }
    );
  };

  const handleExportCsv = () => {
    const filename = `تقرير-الحضور-${dateFilter || getLocalDateString()}.csv`;
    exportRecordsToCsv(filteredLogs, filename);
  };

  const pendingRequestsCount = useMemo(
    () => leaveRequests.filter((r) => r.status === 'pending').length,
    [leaveRequests]
  );

  const navItems: {
    id: AdminTab;
    label: string;
    icon: typeof ClipboardList;
    badgeCount?: number;
  }[] = [
    { id: 'logs', label: 'سجل الحضور المباشر', icon: ClipboardList },
    { id: 'evaluations', label: 'تقييم الأداء اليومي', icon: Star },
    {
      id: 'requests',
      label: 'طلبات الإجازة والمغادرة',
      icon: FileCheck2,
      badgeCount: pendingRequestsCount,
    },
    { id: 'monthly_report', label: 'التقرير الشهري وساعات العمل', icon: BarChart3 },
    { id: 'employees', label: 'إدارة الموظفين', icon: Users },
    { id: 'settings', label: 'إعدادات الورديات والموقع', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3">
          <div className="px-3 py-2 text-xs font-semibold text-slate-400 dark:text-slate-500">
            لوحة تحكم الإدارة
          </div>
          <nav className="space-y-1 mt-1" aria-label="أقسام لوحة الإدارة">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id === 'settings') setDraftSettings(settings);
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badgeCount !== undefined && item.badgeCount > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-white/20 dark:bg-slate-900/15 text-white dark:text-slate-900'
                          : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Shift Quick Reference */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 px-3 pb-2 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
            <div className="font-bold text-slate-800 dark:text-slate-200">أوقات الورديات المعتمدة</div>
            <div className="flex items-center justify-between">
              <span>الصباحية</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {formatMinutesToArabicTime(settings.shifts.morning.startTime)} -{' '}
                {formatMinutesToArabicTime(settings.shifts.morning.endTime)}
              </span>
            </div>
            {settings.shifts.morning.lunchBreak?.enabled && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>استراحة الصباحية</span>
                <span className="font-mono tabular-nums">
                  {formatMinutesToArabicTime(settings.shifts.morning.lunchBreak.startTime)} -{' '}
                  {formatMinutesToArabicTime(settings.shifts.morning.lunchBreak.endTime)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>المسائية</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {formatMinutesToArabicTime(settings.shifts.evening.startTime)} -{' '}
                {formatMinutesToArabicTime(settings.shifts.evening.endTime)}
              </span>
            </div>
            {settings.shifts.evening.lunchBreak?.enabled && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>استراحة المسائية</span>
                <span className="font-mono tabular-nums">
                  {formatMinutesToArabicTime(settings.shifts.evening.lunchBreak.startTime)} -{' '}
                  {formatMinutesToArabicTime(settings.shifts.evening.lunchBreak.endTime)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>فترة السماح</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {settings.gracePeriodMinutes} دقيقة
              </span>
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <div className="lg:col-span-9 space-y-6">
          {/* TAB 1: LIVE ATTENDANCE LOGS */}
          {activeTab === 'logs' && (
            <>
              {/* Pending Leave / Emergency Departure Alert Strip */}
              {pendingRequestsCount > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
                    <FileCheck2 className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span>
                      يوجد{' '}
                      <strong className="font-mono tabular-nums">{pendingRequestsCount}</strong>{' '}
                      {pendingRequestsCount === 1
                        ? 'طلب إجازة أو مغادرة طارئة بانتظار موافقتك'
                        : 'طلبات إجازة أو مغادرة طارئة بانتظار موافقتك'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('requests')}
                    className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    مراجعة الطلبات الآن
                  </button>
                </div>
              )}

              {/* Quick Stat Card: Today Absences & Attendance Rate vs Yesterday */}
              <section
                aria-label="إحصائية سريعة لحضور اليوم مقارنة بالأمس"
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      ملخص التزام اليوم مقارنة باليوم السابق
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {formatArabicDate(dailyComparison.todayDate)} · إجمالي الموظفين النشطين:{' '}
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {dailyComparison.activeEmployeesCount}
                      </span>
                    </p>
                  </div>

                  {dailyComparison.todayAbsentCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFilter(dailyComparison.todayDate);
                        setStatusFilter('absent');
                        setShiftFilter('all');
                      }}
                      className="h-9 px-3.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      عرض الغائبين اليوم ({dailyComparison.todayAbsentCount})
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
                  {/* Metric 1: Absent Today */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4 flex items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        الموظفون الغائبون اليوم
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`text-3xl font-bold font-mono tabular-nums ${
                            dailyComparison.todayAbsentCount > 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {dailyComparison.todayAbsentCount}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {dailyComparison.todayAbsentCount === 1 ? 'موظف' : 'موظفين'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {dailyComparison.todayEvaluatedCount === 0
                          ? 'لم تبدأ الورديات بعد اليوم'
                          : `حضر ${dailyComparison.todayPresentCount} من أصل ${dailyComparison.todayEvaluatedCount} تم تقييمهم`}
                        {dailyComparison.todayPendingCount > 0 &&
                          ` · ${dailyComparison.todayPendingCount} بانتظار بدء الوردية`}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                        غائبون بالأمس:{' '}
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          {dailyComparison.yesterdayAbsentCount}
                        </span>
                      </div>
                    </div>
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        dailyComparison.todayAbsentCount > 0
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                          : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      <UserX className="w-5 h-5" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Metric 2: Attendance Rate vs Yesterday */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          نسبة الالتزام بالحضور مقارنة بالأمس
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {dailyComparison.todayAttendanceRate !== null
                              ? `${dailyComparison.todayAttendanceRate}%`
                              : '—'}
                          </span>

                          {dailyComparison.rateDelta !== null ? (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-bold font-mono tabular-nums ${
                                dailyComparison.rateDelta > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : dailyComparison.rateDelta < 0
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {dailyComparison.rateDelta > 0 ? (
                                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : dailyComparison.rateDelta < 0 ? (
                                <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {dailyComparison.rateDelta > 0
                                  ? `+${dailyComparison.rateDelta}% عن الأمس`
                                  : dailyComparison.rateDelta < 0
                                    ? `${dailyComparison.rateDelta}% عن الأمس`
                                    : 'مطابق لنسبة الأمس'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {dailyComparison.yesterdayAttendanceRate !== null
                                ? 'بانتظار تسجيل حضور اليوم'
                                : 'لا توجد بيانات كافية للمقارنة'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="w-10 h-10 rounded-xl bg-slate-200/70 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" aria-hidden="true" />
                      </div>
                    </div>

                    {/* Progress & Yesterday Reference */}
                    <div className="space-y-1.5">
                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            dailyComparison.todayAttendanceRate === null
                              ? 'bg-slate-400 dark:bg-slate-500'
                              : dailyComparison.todayAttendanceRate >= 80
                                ? 'bg-emerald-500'
                                : dailyComparison.todayAttendanceRate >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                          }`}
                          style={{
                            width: `${dailyComparison.todayAttendanceRate ?? 0}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          نسبة الأمس:{' '}
                          <strong className="font-mono text-slate-700 dark:text-slate-200">
                            {dailyComparison.yesterdayAttendanceRate !== null
                              ? `${dailyComparison.yesterdayAttendanceRate}%`
                              : '—'}
                          </strong>
                        </span>
                        <span>
                          حضور الأمس: {dailyComparison.yesterdayPresentCount}/
                          {dailyComparison.yesterdayEvaluatedCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">الموظفون النشطون</div>
                  <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                    {kpis.totalEmployees}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">في الوقت المحدد</div>
                  <div className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                    {kpis.onTime}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">تأخير / انصراف مبكر</div>
                  <div className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                    {kpis.lateOrEarly}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">حالات الغياب</div>
                  <div className="text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400 mt-1">
                    {kpis.absent}
                  </div>
                </div>
              </div>

              {/* Filter & Export Toolbar */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                  <div>
                    <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">سجل الحضور والانصراف المباشر</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      تصفية السجلات حسب التاريخ أو الوردية أو الحالة أو البريد الإلكتروني للموظف.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={filteredLogs.length === 0}
                    className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>تصدير CSV / Excel</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Search Email or Name */}
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="البريد الإلكتروني أو الاسم..."
                      className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                    />
                  </div>

                  {/* Date Filter */}
                  <div className="relative">
                    <Calendar
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      aria-label="تصفية حسب التاريخ"
                      className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                    />
                  </div>

                  {/* Shift Filter */}
                  <select
                    value={shiftFilter}
                    onChange={(e) => setShiftFilter(e.target.value as 'all' | ShiftType)}
                    aria-label="تصفية حسب الوردية"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                  >
                    <option value="all">جميع الورديات</option>
                    <option value="morning">الوردية الصباحية</option>
                    <option value="evening">الوردية المسائية</option>
                  </select>

                  {/* Status Filter */}
                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'all' | AttendanceStatus)
                    }
                    aria-label="تصفية حسب الحالة"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                  >
                    <option value="all">جميع الحالات</option>
                    <option value="on_time">في الوقت المحدد</option>
                    <option value="late">متأخر</option>
                    <option value="early_leave">انصراف مبكر</option>
                    <option value="absent">غائب</option>
                  </select>
                </div>

                {(dateFilter || shiftFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>النتائج المطابقة: {filteredLogs.length} سجل</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDateFilter('');
                        setShiftFilter('all');
                        setStatusFilter('all');
                        setSearchQuery('');
                      }}
                      className="text-slate-800 dark:text-slate-200 font-semibold hover:underline cursor-pointer"
                    >
                      مسح جميع الفلاتر
                    </button>
                  </div>
                )}
              </section>

              {/* Logs Table */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {filteredLogs.length === 0 ? (
                  <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    لا توجد سجلات تطابق معايير التصفية المحددة.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <th className="py-3 px-4 whitespace-nowrap">الموظف والبريد</th>
                          <th className="py-3 px-4 whitespace-nowrap">التاريخ والوردية</th>
                          <th className="py-3 px-4 whitespace-nowrap">الحضور</th>
                          <th className="py-3 px-4 whitespace-nowrap">الانصراف</th>
                          <th className="py-3 px-4 whitespace-nowrap">الحالة</th>
                          <th className="py-3 px-4 whitespace-nowrap">الموقع (GPS)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                        {filteredLogs.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">{rec.userName}</div>
                              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5" dir="ltr">
                                {rec.userEmail}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="text-slate-900 dark:text-slate-100 font-medium tabular-nums">
                                {formatArabicDate(rec.date)}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {getShiftLabel(rec.shift)}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {rec.checkInDisplay
                                ? formatMinutesToArabicTime(rec.checkInDisplay)
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {rec.checkOutDisplay
                                ? formatMinutesToArabicTime(rec.checkOutDisplay)
                                : rec.primaryStatus === 'absent'
                                  ? '—'
                                  : 'قيد الدوام'}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <StatusIndicator
                                status={rec.primaryStatus}
                                lateMinutes={rec.lateMinutes}
                                earlyLeaveMinutes={rec.earlyLeaveMinutes}
                              />
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                              {rec.checkInLocation ? (
                                <div className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                                  <span>
                                    {rec.checkInLocation.latitude.toFixed(3)},{' '}
                                    {rec.checkInLocation.longitude.toFixed(3)}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">غير مسجل</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* TAB 2: DAILY PERFORMANCE EVALUATIONS */}
          {activeTab === 'evaluations' && (
            <AdminDailyEvaluationPanel
              users={users}
              records={records}
              evaluations={dailyEvaluations}
              settings={settings}
              adminName={adminName}
              referenceNow={referenceNow}
              onSaveEvaluation={onSaveDailyEvaluation}
            />
          )}

          {/* TAB 3: LEAVE & EMERGENCY DEPARTURE APPROVALS */}
          {activeTab === 'requests' && (
            <AdminRequestsPanel
              requests={leaveRequests}
              onReviewRequest={onReviewLeaveRequest}
            />
          )}

          {/* TAB 3: MONTHLY WORKING HOURS & ATTENDANCE REPORT */}
          {activeTab === 'monthly_report' && (
            <MonthlyReportView
              users={users}
              records={records}
              settings={settings}
              isDark={isDark}
              onOpenEmployeePdf={(userId, yearMonth) => {
                const target = users.find((u) => u.id === userId);
                if (target) {
                  setPdfReportTarget({ employee: target, initialMonth: yearMonth });
                }
              }}
            />
          )}

          {/* TAB 4: EMPLOYEE MANAGEMENT */}
          {activeTab === 'employees' && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">إدارة الموظفين وربط البريد الإلكتروني</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    أضف الموظفين، اربط كل موظف ببريده الإلكتروني الفريد، وحدد ورديته المعتمدة.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setImportFeedbackMsg(null);
                      setIsCsvModalOpen(true);
                    }}
                    className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>استيراد من CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddEmployee}
                    className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>إضافة موظف جديد</span>
                  </button>
                </div>
              </div>

              {importFeedbackMsg && (
                <div
                  role="status"
                  className="mx-5 sm:mx-6 mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3"
                >
                  <span>{importFeedbackMsg}</span>
                  <button
                    type="button"
                    onClick={() => setImportFeedbackMsg(null)}
                    aria-label="إغلاق الرسالة"
                    className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4 whitespace-nowrap">الموظف</th>
                      <th className="py-3 px-4 whitespace-nowrap">البريد الإلكتروني المرتبط</th>
                      <th className="py-3 px-4 whitespace-nowrap">القسم والمسمى</th>
                      <th className="py-3 px-4 whitespace-nowrap">الوردية</th>
                      <th className="py-3 px-4 whitespace-nowrap">الحالة</th>
                      <th className="py-3 px-4 whitespace-nowrap">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {employeesOnly.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100">
                          {emp.name}
                        </td>
                        <td
                          className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-700 dark:text-slate-300"
                          dir="ltr"
                        >
                          {emp.email}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-slate-900 dark:text-slate-100">{emp.department}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{emp.jobTitle}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-800 dark:text-slate-200 font-medium">
                          {getShiftLabel(emp.shift)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs font-semibold">
                          {emp.active ? (
                            <span className="text-emerald-700 dark:text-emerald-400">نشط</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">موقوف</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPdfReportTarget({ employee: emp })}
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>تقرير PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditEmployee(emp)}
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteUser(emp.id)}
                              aria-label={`حذف ${emp.name}`}
                              className="h-9 w-9 rounded-lg border border-rose-200 dark:border-rose-800/70 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 4: SHIFT & GEOLOCATION SETTINGS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-6">
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
                <div>
                  <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">إعدادات الورديات وفترة السماح</h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    تُستخدم هذه الأوقات لحساب الحضور في الموعد والتأخير والانصراف المبكر تلقائياً عند تسجيل البصمة.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Morning Shift */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">الوردية الصباحية</div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">وقت البدء</label>
                        <input
                          type="time"
                          value={draftSettings.shifts.morning.startTime}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              shifts: {
                                ...prev.shifts,
                                morning: { ...prev.shifts.morning, startTime: e.target.value },
                              },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">وقت الانتهاء</label>
                        <input
                          type="time"
                          value={draftSettings.shifts.morning.endTime}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              shifts: {
                                ...prev.shifts,
                                morning: { ...prev.shifts.morning, endTime: e.target.value },
                              },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-sm"
                        />
                      </div>
                    </div>

                    {/* Morning Lunch Break Settings */}
                    <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <Coffee className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                          <span>وقت استراحة الغداء</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draftSettings.shifts.morning.lunchBreak?.enabled)}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                shifts: {
                                  ...prev.shifts,
                                  morning: {
                                    ...prev.shifts.morning,
                                    lunchBreak: {
                                      startTime: prev.shifts.morning.lunchBreak?.startTime || '12:30',
                                      endTime: prev.shifts.morning.lunchBreak?.endTime || '13:15',
                                      enabled: e.target.checked,
                                    },
                                  },
                                },
                              }))
                            }
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-slate-900 dark:accent-emerald-500"
                          />
                          <span>مفعّل</span>
                        </label>
                      </div>

                      {draftSettings.shifts.morning.lunchBreak?.enabled && (
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">بدء الاستراحة</label>
                            <input
                              type="time"
                              value={draftSettings.shifts.morning.lunchBreak.startTime}
                              onChange={(e) =>
                                setDraftSettings((prev) => ({
                                  ...prev,
                                  shifts: {
                                    ...prev.shifts,
                                    morning: {
                                      ...prev.shifts.morning,
                                      lunchBreak: {
                                        ...prev.shifts.morning.lunchBreak!,
                                        startTime: e.target.value,
                                      },
                                    },
                                  },
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">انتهاء الاستراحة</label>
                            <input
                              type="time"
                              value={draftSettings.shifts.morning.lunchBreak.endTime}
                              onChange={(e) =>
                                setDraftSettings((prev) => ({
                                  ...prev,
                                  shifts: {
                                    ...prev.shifts,
                                    morning: {
                                      ...prev.shifts.morning,
                                      lunchBreak: {
                                        ...prev.shifts.morning.lunchBreak!,
                                        endTime: e.target.value,
                                      },
                                    },
                                  },
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Evening Shift */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">الوردية المسائية</div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">وقت البدء</label>
                        <input
                          type="time"
                          value={draftSettings.shifts.evening.startTime}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              shifts: {
                                ...prev.shifts,
                                evening: { ...prev.shifts.evening, startTime: e.target.value },
                              },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">وقت الانتهاء</label>
                        <input
                          type="time"
                          value={draftSettings.shifts.evening.endTime}
                          onChange={(e) =>
                            setDraftSettings((prev) => ({
                              ...prev,
                              shifts: {
                                ...prev.shifts,
                                evening: { ...prev.shifts.evening, endTime: e.target.value },
                              },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-sm"
                        />
                      </div>
                    </div>

                    {/* Evening Lunch Break Settings */}
                    <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <Coffee className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                          <span>وقت استراحة الغداء</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draftSettings.shifts.evening.lunchBreak?.enabled)}
                            onChange={(e) =>
                              setDraftSettings((prev) => ({
                                ...prev,
                                shifts: {
                                  ...prev.shifts,
                                  evening: {
                                    ...prev.shifts.evening,
                                    lunchBreak: {
                                      startTime: prev.shifts.evening.lunchBreak?.startTime || '20:00',
                                      endTime: prev.shifts.evening.lunchBreak?.endTime || '20:45',
                                      enabled: e.target.checked,
                                    },
                                  },
                                },
                              }))
                            }
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-slate-900 dark:accent-emerald-500"
                          />
                          <span>مفعّل</span>
                        </label>
                      </div>

                      {draftSettings.shifts.evening.lunchBreak?.enabled && (
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">بدء الاستراحة</label>
                            <input
                              type="time"
                              value={draftSettings.shifts.evening.lunchBreak.startTime}
                              onChange={(e) =>
                                setDraftSettings((prev) => ({
                                  ...prev,
                                  shifts: {
                                    ...prev.shifts,
                                    evening: {
                                      ...prev.shifts.evening,
                                      lunchBreak: {
                                        ...prev.shifts.evening.lunchBreak!,
                                        startTime: e.target.value,
                                      },
                                    },
                                  },
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">انتهاء الاستراحة</label>
                            <input
                              type="time"
                              value={draftSettings.shifts.evening.lunchBreak.endTime}
                              onChange={(e) =>
                                setDraftSettings((prev) => ({
                                  ...prev,
                                  shifts: {
                                    ...prev.shifts,
                                    evening: {
                                      ...prev.shifts.evening,
                                      lunchBreak: {
                                        ...prev.shifts.evening.lunchBreak!,
                                        endTime: e.target.value,
                                      },
                                    },
                                  },
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Grace Period */}
                <div className="max-w-xs">
                  <label htmlFor="grace-period" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    فترة السماح قبل احتساب التأخير (بالدقائق)
                  </label>
                  <input
                    id="grace-period"
                    type="number"
                    min={0}
                    max={120}
                    value={draftSettings.gracePeriodMinutes}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        gracePeriodMinutes: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </section>

              {/* Geolocation Settings */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">التحقق من الموقع الجغرافي (GPS)</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      عند التفعيل، يجب أن يتواجد الموظف ضمن النطاق الجغرافي لمقر العمل أثناء مسح البصمة.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={draftSettings.requireGeolocation}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          requireGeolocation: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 rounded border-slate-300 dark:border-slate-600 accent-slate-900 dark:accent-emerald-500"
                    />
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {draftSettings.requireGeolocation ? 'مفعّل' : 'اختياري'}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      اسم مقر العمل
                    </label>
                    <input
                      type="text"
                      value={draftSettings.workplaceLocation.name}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          workplaceLocation: {
                            ...prev.workplaceLocation,
                            name: e.target.value,
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      خط العرض (Latitude)
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      dir="ltr"
                      value={draftSettings.workplaceLocation.latitude}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          workplaceLocation: {
                            ...prev.workplaceLocation,
                            latitude: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      خط الطول (Longitude)
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      dir="ltr"
                      value={draftSettings.workplaceLocation.longitude}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          workplaceLocation: {
                            ...prev.workplaceLocation,
                            longitude: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-left"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="w-full sm:w-56">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      نطاق السماح (بالمتر)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={10000}
                      value={draftSettings.workplaceLocation.allowedRadiusMeters}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          workplaceLocation: {
                            ...prev.workplaceLocation,
                            allowedRadiusMeters: Math.max(50, Number(e.target.value) || 500),
                          },
                        }))
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-mono text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSetWorkplaceToCurrentGps}
                    className="h-10 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <LocateFixed className="w-4 h-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                    <span>تعيين موقعي الحالي كمقر عمل</span>
                  </button>
                </div>

                {settingsSavedMsg && (
                  <div
                    role="status"
                    className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200"
                  >
                    {settingsSavedMsg}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    className="h-10 px-6 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    حفظ الإعدادات
                  </button>

                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>استعادة البيانات التجريبية</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-rose-700 dark:text-rose-400 font-semibold">تأكيد الاستعادة؟</span>
                      <button
                        type="button"
                        onClick={() => {
                          onResetDemoData();
                          setConfirmReset(false);
                          setSettingsSavedMsg('تمت استعادة البيانات التجريبية الافتراضية.');
                        }}
                        className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        نعم، استعادة
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </form>
          )}
        </div>
      </div>

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <h2 id="employee-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingUser ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="إغلاق النافذة"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEmployeeSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  الاسم الكامل
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: فهد الدوسري"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  البريد الإلكتروني (لتسجيل الدخول والربط)
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="fahad@company.sa"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-sm text-left focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    القسم
                  </label>
                  <input
                    type="text"
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    placeholder="العمليات"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المسمى الوظيفي
                  </label>
                  <input
                    type="text"
                    value={formJobTitle}
                    onChange={(e) => setFormJobTitle(e.target.value)}
                    placeholder="أخصائي تشغيل"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الوردية المعينة
                  </label>
                  <select
                    value={formShift}
                    onChange={(e) => setFormShift(e.target.value as ShiftType)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                  >
                    <option value="morning">الوردية الصباحية</option>
                    <option value="evening">الوردية المسائية</option>
                  </select>
                </div>

                <label className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="w-4 h-4 accent-slate-900 dark:accent-emerald-500"
                  />
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200">حساب نشط</span>
                </label>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded-xl px-3.5 py-2.5"
                >
                  {formError}
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                >
                  {editingUser ? 'حفظ التعديلات' : 'إضافة الموظف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* CSV Employee Bulk Import Modal */}
      {isCsvModalOpen && (
        <EmployeeCsvImportModal
          existingUsers={users}
          onClose={() => setIsCsvModalOpen(false)}
          onConfirmImport={(rows, updateExisting) => {
            const { added, updated } = onImportUsers(rows, updateExisting);
            setIsCsvModalOpen(false);
            const parts: string[] = [];
            if (added > 0) parts.push(`تمت إضافة ${added} موظف جديد`);
            if (updated > 0) parts.push(`تحديث بيانات ${updated} موظف`);
            setImportFeedbackMsg(
              parts.length > 0
                ? `${parts.join(' و')} بنجاح من ملف CSV.`
                : 'لم يتم إجراء أي تغييرات.'
            );
          }}
        />
      )}
      {/* Individual Employee Performance PDF Report Modal */}
      {pdfReportTarget && (
        <EmployeePdfReportModal
          employee={pdfReportTarget.employee}
          allUsers={users}
          records={records}
          settings={settings}
          initialMonth={pdfReportTarget.initialMonth}
          onClose={() => setPdfReportTarget(null)}
        />
      )}
    </div>
  );
}
