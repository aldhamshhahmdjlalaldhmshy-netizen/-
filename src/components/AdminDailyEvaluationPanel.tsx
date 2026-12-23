import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  MessageSquare,
  Search,
  Star,
} from 'lucide-react';
import {
  AttendanceRecord,
  DailyEvaluation,
  ShiftType,
  SystemSettings,
  User,
} from '../types/attendance';
import {
  buildDailyLogsWithAbsences,
  calculateEmployeeRatingStats,
  formatArabicDate,
  formatMinutesToArabicTime,
  getLocalDateString,
  getShiftLabel,
  hasEmployeeShiftEnded,
} from '../utils/attendanceLogic';
import { StatusIndicator } from './StatusIndicator';

interface AdminDailyEvaluationPanelProps {
  users: User[];
  records: AttendanceRecord[];
  evaluations: DailyEvaluation[];
  settings: SystemSettings;
  adminName: string;
  referenceNow?: Date;
  onSaveEvaluation: (
    payload: Omit<DailyEvaluation, 'id' | 'createdAt' | 'updatedAt'>
  ) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'ضعيف',
  2: 'مقبول',
  3: 'جيد',
  4: 'جيد جداً',
  5: 'ممتاز',
};

const QUICK_NOTE_CHIPS = [
  'التزام ممتاز بالوقت',
  'إنجاز متقن وسريع للمهام',
  'تعاون فعّال مع الفريق',
  'يحتاج متابعة في الانضباط',
];

function getDefaultEvaluationDate(
  records: AttendanceRecord[],
  settings: SystemSettings,
  now: Date
): string {
  const todayStr = getLocalDateString(now);
  const morningEnded = hasEmployeeShiftEnded(settings.shifts.morning, todayStr, now);
  const eveningEnded = hasEmployeeShiftEnded(settings.shifts.evening, todayStr, now);
  const anyCheckedOutToday = records.some(
    (r) => r.date === todayStr && Boolean(r.checkOutTime)
  );

  if (morningEnded || eveningEnded || anyCheckedOutToday) {
    return todayStr;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return getLocalDateString(yesterday);
}

interface EmployeeEvaluationRowProps {
  employee: User;
  selectedDate: string;
  dayRecord: AttendanceRecord | undefined;
  existingEvaluation: DailyEvaluation | undefined;
  overallAverage: number | null;
  overallCount: number;
  canEvaluate: boolean;
  shiftEndDisplay: string;
  adminName: string;
  onSaveEvaluation: (
    payload: Omit<DailyEvaluation, 'id' | 'createdAt' | 'updatedAt'>
  ) => void;
}

function EmployeeEvaluationRow({
  employee,
  selectedDate,
  dayRecord,
  existingEvaluation,
  overallAverage,
  overallCount,
  canEvaluate,
  shiftEndDisplay,
  adminName,
  onSaveEvaluation,
}: EmployeeEvaluationRowProps) {
  const [draftRating, setDraftRating] = useState<number>(
    existingEvaluation?.rating ?? 0
  );
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [draftNote, setDraftNote] = useState<string>(
    existingEvaluation?.note ?? ''
  );
  const [justSaved, setJustSaved] = useState(false);

  const displayedStars = hoverRating || draftRating;
  const isDirty =
    draftRating > 0 &&
    (draftRating !== (existingEvaluation?.rating ?? 0) ||
      draftNote.trim() !== (existingEvaluation?.note ?? '').trim());

  const handleSave = () => {
    if (!canEvaluate || draftRating < 1 || draftRating > 5) return;
    onSaveEvaluation({
      userId: employee.id,
      userName: employee.name,
      userEmail: employee.email,
      department: employee.department,
      shift: employee.shift,
      date: selectedDate,
      rating: draftRating,
      note: draftNote.trim(),
      evaluatedBy: adminName,
    });
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2500);
  };

  return (
    <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 transition-colors">
      {/* Employee Top Info & Day Attendance Context */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {employee.name}
            </h3>
            {overallAverage !== null && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-[11px] font-bold text-amber-800 dark:text-amber-300 font-mono tabular-nums">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                <span>{overallAverage}</span>
                <span className="text-[10px] opacity-75">({overallCount})</span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>{employee.department}</span>
            <span aria-hidden="true">·</span>
            <span>{getShiftLabel(employee.shift)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono" dir="ltr">
              {employee.email}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {dayRecord ? (
            <>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                {dayRecord.checkInDisplay
                  ? formatMinutesToArabicTime(dayRecord.checkInDisplay)
                  : '—'}
                {' ← '}
                {dayRecord.checkOutDisplay
                  ? formatMinutesToArabicTime(dayRecord.checkOutDisplay)
                  : dayRecord.primaryStatus === 'absent'
                    ? '—'
                    : 'قيد الدوام'}
              </div>
              <StatusIndicator
                status={dayRecord.primaryStatus}
                lateMinutes={dayRecord.lateMinutes}
                earlyLeaveMinutes={dayRecord.earlyLeaveMinutes}
              />
            </>
          ) : (
            <span className="text-xs text-slate-400 dark:text-slate-500">
              لا يوجد سجل دوام في هذا التاريخ
            </span>
          )}
        </div>
      </div>

      {/* Star Rating & Quick Note Form */}
      {!canEvaluate ? (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <Clock className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <span>
            يتاح تقييم الأداء اليومي للموظف بعد انتهاء ورديته ({shiftEndDisplay}) أو بعد تسجيل بصمة الانصراف.
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Interactive 5 Stars */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                تقييم اليوم:
              </span>
              <div
                className="flex items-center gap-1"
                role="radiogroup"
                aria-label={`تقييم ${employee.name} بالنجوم`}
              >
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const active = starVal <= displayedStars;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      role="radio"
                      aria-checked={draftRating === starVal}
                      aria-label={`${starVal} من 5 نجوم (${RATING_LABELS[starVal]})`}
                      onMouseEnter={() => setHoverRating(starVal)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setDraftRating(starVal)}
                      className="p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-transform hover:scale-110 cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          active
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              {displayedStars > 0 && (
                <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                  {displayedStars}/5 · {RATING_LABELS[displayedStars]}
                </span>
              )}
            </div>

            {existingEvaluation && !isDirty && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تم التقييم</span>
              </span>
            )}
          </div>

          {/* Quick Note Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_NOTE_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() =>
                  setDraftNote((prev) =>
                    prev.trim()
                      ? prev.includes(chip)
                        ? prev
                        : `${prev.trim()}، ${chip}`
                      : chip
                  )
                }
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>

          {/* Note Input + Save Action */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <MessageSquare
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="أضف ملاحظة سريعة حول أداء الموظف اليوم (اختياري)..."
                aria-label={`ملاحظة تقييم ${employee.name}`}
                className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={draftRating === 0}
              className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                justSaved
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-slate-900'
              }`}
            >
              {justSaved ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>تم حفظ التقييم</span>
                </>
              ) : (
                <span>
                  {existingEvaluation ? 'تحديث التقييم' : 'حفظ التقييم'}
                </span>
              )}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function AdminDailyEvaluationPanel({
  users,
  records,
  evaluations,
  settings,
  adminName,
  referenceNow,
  onSaveEvaluation,
}: AdminDailyEvaluationPanelProps) {
  const now = useMemo(() => referenceNow || new Date(), [referenceNow]);
  const todayStr = getLocalDateString(now);
  const yesterdayStr = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return getLocalDateString(d);
  }, [now]);

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getDefaultEvaluationDate(records, settings, now)
  );
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeEmployees = useMemo(
    () => users.filter((u) => u.role === 'employee' && u.active),
    [users]
  );

  const dayLogsMap = useMemo(() => {
    const logs = buildDailyLogsWithAbsences(
      users,
      records,
      selectedDate,
      settings,
      now
    );
    return new Map(logs.map((r) => [r.userId, r]));
  }, [users, records, selectedDate, settings, now]);

  const dateEvaluationsMap = useMemo(() => {
    const map = new Map<string, DailyEvaluation>();
    for (const ev of evaluations) {
      if (ev.date === selectedDate) {
        map.set(ev.userId, ev);
      }
    }
    return map;
  }, [evaluations, selectedDate]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      if (shiftFilter !== 'all' && emp.shift !== shiftFilter) return false;
      if (q) {
        const match =
          emp.name.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [activeEmployees, shiftFilter, searchQuery]);

  const statsForDate = useMemo(() => {
    let evaluatedCount = 0;
    let ratingSum = 0;
    let pendingEligibleCount = 0;

    for (const emp of activeEmployees) {
      const ev = dateEvaluationsMap.get(emp.id);
      const dayRec = dayLogsMap.get(emp.id);
      const shiftCfg = settings.shifts[emp.shift];
      const canEval =
        hasEmployeeShiftEnded(shiftCfg, selectedDate, now) ||
        Boolean(dayRec?.checkOutTime);

      if (ev) {
        evaluatedCount++;
        ratingSum += ev.rating;
      } else if (canEval) {
        pendingEligibleCount++;
      }
    }

    const avg =
      evaluatedCount > 0
        ? Number((ratingSum / evaluatedCount).toFixed(1))
        : null;

    return {
      total: activeEmployees.length,
      evaluatedCount,
      avg,
      pendingEligibleCount,
    };
  }, [
    activeEmployees,
    dateEvaluationsMap,
    dayLogsMap,
    settings.shifts,
    selectedDate,
    now,
  ]);

  return (
    <div className="space-y-6">
      {/* Header & Filter Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              تقييم الأداء اليومي للموظفين
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              قيّم أداء كل موظف بالنجوم والملاحظات السريعة بعد انتهاء ورديته، وتظهر النتائج في صفحته الشخصية.
            </p>
          </div>

          {/* Quick Today / Yesterday Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate(yesterdayStr)}
              className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                selectedDate === yesterdayStr
                  ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              الأمس
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className={`h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                selectedDate === todayStr
                  ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              اليوم
            </button>
            <div className="relative">
              <Calendar
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="date"
                value={selectedDate}
                max={todayStr}
                onChange={(e) => setSelectedDate(e.target.value || todayStr)}
                aria-label="اختيار تاريخ التقييم"
                className="h-9 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Search & Shift Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الموظف أو البريد أو القسم..."
              className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            />
          </div>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value as 'all' | ShiftType)}
            aria-label="تصفية التقييمات حسب الوردية"
            className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none"
          >
            <option value="all">جميع الورديات</option>
            <option value="morning">الوردية الصباحية</option>
            <option value="evening">الوردية المسائية</option>
          </select>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              المقيّمون بتاريخ {formatArabicDate(selectedDate)}
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {statsForDate.evaluatedCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                / {statsForDate.total}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              متوسط التقييم للتاريخ المحدد
            </div>
            <div className="flex items-center gap-1.5 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-1">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500" aria-hidden="true" />
              <span>{statsForDate.avg !== null ? `${statsForDate.avg} / 5` : '—'}</span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              بانتظار التقييم (بعد انتهاء الوردية)
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {statsForDate.pendingEligibleCount}
            </div>
          </div>
        </div>
      </section>

      {/* Employee Evaluation List */}
      {filteredEmployees.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          لا يوجد موظفون مطابقون لمعايير البحث والتصفية الحالية.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEmployees.map((emp) => {
            const shiftCfg = settings.shifts[emp.shift];
            const dayRec = dayLogsMap.get(emp.id);
            const existingEval = dateEvaluationsMap.get(emp.id);
            const overall = calculateEmployeeRatingStats(evaluations, emp.id);
            const canEvaluate =
              hasEmployeeShiftEnded(shiftCfg, selectedDate, now) ||
              Boolean(dayRec?.checkOutTime);

            return (
              <EmployeeEvaluationRow
                key={`${emp.id}-${selectedDate}-${existingEval?.updatedAt ?? 'none'}`}
                employee={emp}
                selectedDate={selectedDate}
                dayRecord={dayRec}
                existingEvaluation={existingEval}
                overallAverage={overall.averageRating}
                overallCount={overall.count}
                canEvaluate={canEvaluate}
                shiftEndDisplay={formatMinutesToArabicTime(shiftCfg.endTime)}
                adminName={adminName}
                onSaveEvaluation={onSaveEvaluation}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
