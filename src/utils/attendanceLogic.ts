import {
  AttendanceRecord,
  AttendanceStatus,
  CheckInStatus,
  CheckOutStatus,
  DailyEvaluation,
  EmployeeNotification,
  ShiftSchedule,
  ShiftType,
  SystemSettings,
  User,
} from '../types/attendance';

export function parseTimeToMinutes(timeStr: string): number {
  const [hoursStr, minutesStr] = timeStr.split(':');
  const hours = Number(hoursStr) || 0;
  const minutes = Number(minutesStr) || 0;
  return hours * 60 + minutes;
}

export function getNormalizedShiftWindow(shift: ShiftSchedule): {
  startMinutes: number;
  endMinutes: number;
  crossesMidnight: boolean;
} {
  const startMinutes = parseTimeToMinutes(shift.startTime);
  let endMinutes = parseTimeToMinutes(shift.endTime);
  const crossesMidnight = endMinutes <= startMinutes;
  if (crossesMidnight) {
    endMinutes += 1440;
  }
  return { startMinutes, endMinutes, crossesMidnight };
}

export function formatMinutesToArabicTime(timeStr: string): string {
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const period = h < 12 ? 'ص' : 'م';
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayHour).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTimeHHmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function formatArabicDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatArabicClock(date: Date): { time: string; period: string; fullDate: string } {
  const hours24 = date.getHours();
  const period = hours24 < 12 ? 'صباحاً' : 'مساءً';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const time = `${String(hours12).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
  const fullDate = new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);

  return { time, period, fullDate };
}

export function evaluateCheckIn(
  scanDate: Date,
  shift: ShiftSchedule,
  gracePeriodMinutes: number
): { status: CheckInStatus; lateMinutes: number } {
  const { startMinutes, crossesMidnight } = getNormalizedShiftWindow(shift);
  let scanMinutes = scanDate.getHours() * 60 + scanDate.getMinutes();

  // Handle late arrival after midnight for an evening shift
  if (crossesMidnight && scanMinutes < startMinutes - 360) {
    scanMinutes += 1440;
  }

  const allowedLimit = startMinutes + gracePeriodMinutes;
  if (scanMinutes <= allowedLimit) {
    return { status: 'on_time', lateMinutes: 0 };
  }

  return {
    status: 'late',
    lateMinutes: Math.max(1, scanMinutes - startMinutes),
  };
}

export function evaluateCheckOut(
  scanDate: Date,
  shift: ShiftSchedule
): { status: CheckOutStatus; earlyLeaveMinutes: number } {
  const { startMinutes, endMinutes, crossesMidnight } = getNormalizedShiftWindow(shift);
  let scanMinutes = scanDate.getHours() * 60 + scanDate.getMinutes();

  if (crossesMidnight && scanMinutes < startMinutes - 180) {
    scanMinutes += 1440;
  }

  if (scanMinutes < endMinutes) {
    return {
      status: 'early_leave',
      earlyLeaveMinutes: Math.max(1, endMinutes - scanMinutes),
    };
  }

  return { status: 'completed', earlyLeaveMinutes: 0 };
}

export function resolvePrimaryStatus(
  checkInStatus: CheckInStatus,
  checkOutStatus: CheckOutStatus
): AttendanceStatus {
  if (checkInStatus === 'absent') return 'absent';
  if (checkInStatus === 'late') return 'late';
  if (checkOutStatus === 'early_leave') return 'early_leave';
  return 'on_time';
}

export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export function getShiftLabel(shift: ShiftType): string {
  return shift === 'morning' ? 'الوردية الصباحية' : 'الوردية المسائية';
}

export function getStatusLabel(status: AttendanceStatus): string {
  switch (status) {
    case 'on_time':
      return 'في الوقت المحدد';
    case 'late':
      return 'متأخر';
    case 'early_leave':
      return 'انصراف مبكر';
    case 'absent':
      return 'غائب';
  }
}

/**
 * Generates absent records for employees who have no check-in for a selected date
 * when the date is in the past or the shift's grace period has elapsed today.
 */
export function buildDailyLogsWithAbsences(
  employees: User[],
  records: AttendanceRecord[],
  targetDate: string,
  settings: SystemSettings,
  referenceNow: Date = new Date()
): AttendanceRecord[] {
  const todayStr = getLocalDateString(referenceNow);
  const dateRecords = records.filter((r) => r.date === targetDate);
  const recordedUserIds = new Set(dateRecords.map((r) => r.userId));

  const activeEmployees = employees.filter((u) => u.role === 'employee' && u.active);
  const absentRecords: AttendanceRecord[] = [];

  const nowMinutes = referenceNow.getHours() * 60 + referenceNow.getMinutes();

  for (const emp of activeEmployees) {
    if (recordedUserIds.has(emp.id)) continue;

    const shiftConfig = settings.shifts[emp.shift];
    const { startMinutes } = getNormalizedShiftWindow(shiftConfig);

    const isPastDate = targetDate < todayStr;
    const isTodayMissed =
      targetDate === todayStr && nowMinutes > startMinutes + settings.gracePeriodMinutes;

    if (isPastDate || isTodayMissed) {
      absentRecords.push({
        id: `absent-${emp.id}-${targetDate}`,
        userId: emp.id,
        userName: emp.name,
        userEmail: emp.email,
        department: emp.department,
        shift: emp.shift,
        date: targetDate,
        checkInTime: null,
        checkInDisplay: null,
        checkOutTime: null,
        checkOutDisplay: null,
        checkInStatus: 'absent',
        checkOutStatus: 'pending',
        primaryStatus: 'absent',
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        verificationMethod: 'system',
        notes: 'لم يتم تسجيل بصمة حضور خلال الوردية',
      });
    }
  }

  return [...dateRecords, ...absentRecords];
}

export interface DailyComparisonSummary {
  todayDate: string;
  yesterdayDate: string;
  activeEmployeesCount: number;
  todayEvaluatedCount: number;
  todayPresentCount: number;
  todayAbsentCount: number;
  todayPendingCount: number;
  todayAttendanceRate: number | null;
  yesterdayEvaluatedCount: number;
  yesterdayPresentCount: number;
  yesterdayAbsentCount: number;
  yesterdayAttendanceRate: number | null;
  rateDelta: number | null;
}

export function buildDailyComparisonSummary(
  users: User[],
  records: AttendanceRecord[],
  settings: SystemSettings,
  referenceNow: Date = new Date()
): DailyComparisonSummary {
  const activeEmployeesCount = users.filter(
    (u) => u.role === 'employee' && u.active
  ).length;

  const todayDate = getLocalDateString(referenceNow);
  const yesterdayObj = new Date(referenceNow);
  yesterdayObj.setDate(yesterdayObj.getDate() - 1);
  const yesterdayDate = getLocalDateString(yesterdayObj);

  const todayLogs = buildDailyLogsWithAbsences(
    users,
    records,
    todayDate,
    settings,
    referenceNow
  );
  const yesterdayLogs = buildDailyLogsWithAbsences(
    users,
    records,
    yesterdayDate,
    settings,
    referenceNow
  );

  const todayAbsentCount = todayLogs.filter((r) => r.primaryStatus === 'absent').length;
  const todayPresentCount = todayLogs.filter((r) => r.primaryStatus !== 'absent').length;
  const todayEvaluatedCount = todayLogs.length;
  const todayPendingCount = Math.max(0, activeEmployeesCount - todayEvaluatedCount);
  const todayAttendanceRate =
    todayEvaluatedCount > 0
      ? Math.round((todayPresentCount / todayEvaluatedCount) * 100)
      : null;

  const yesterdayAbsentCount = yesterdayLogs.filter(
    (r) => r.primaryStatus === 'absent'
  ).length;
  const yesterdayPresentCount = yesterdayLogs.filter(
    (r) => r.primaryStatus !== 'absent'
  ).length;
  const yesterdayEvaluatedCount = yesterdayLogs.length;
  const yesterdayAttendanceRate =
    yesterdayEvaluatedCount > 0
      ? Math.round((yesterdayPresentCount / yesterdayEvaluatedCount) * 100)
      : null;

  const rateDelta =
    todayAttendanceRate !== null && yesterdayAttendanceRate !== null
      ? todayAttendanceRate - yesterdayAttendanceRate
      : null;

  return {
    todayDate,
    yesterdayDate,
    activeEmployeesCount,
    todayEvaluatedCount,
    todayPresentCount,
    todayAbsentCount,
    todayPendingCount,
    todayAttendanceRate,
    yesterdayEvaluatedCount,
    yesterdayPresentCount,
    yesterdayAbsentCount,
    yesterdayAttendanceRate,
    rateDelta,
  };
}

export function exportRecordsToCsv(records: AttendanceRecord[], filename: string): void {
  const headers = [
    'التاريخ',
    'اسم الموظف',
    'البريد الإلكتروني',
    'القسم',
    'الوردية',
    'وقت الحضور',
    'وقت الانصراف',
    'الحالة',
    'دقائق التأخير',
    'دقائق الانصراف المبكر',
    'إحداثيات الحضور',
    'طريقة التحقق',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => {
    const locationText = r.checkInLocation
      ? `${r.checkInLocation.latitude.toFixed(5)}, ${r.checkInLocation.longitude.toFixed(5)}`
      : '-';
    const methodText =
      r.verificationMethod === 'webauthn'
        ? 'بصمة الجهاز (WebAuthn)'
        : r.verificationMethod === 'fingerprint_touch'
          ? 'ماسح البصمة التفاعلي'
          : 'تلقائي';

    return [
      r.date,
      r.userName,
      r.userEmail,
      r.department,
      getShiftLabel(r.shift),
      r.checkInDisplay ? formatMinutesToArabicTime(r.checkInDisplay) : '-',
      r.checkOutDisplay ? formatMinutesToArabicTime(r.checkOutDisplay) : '-',
      getStatusLabel(r.primaryStatus),
      r.lateMinutes,
      r.earlyLeaveMinutes,
      locationText,
      methodText,
    ]
      .map(escapeCell)
      .join(',');
  });

  // UTF-8 BOM ensures Arabic characters render properly in Excel
  const csvContent = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface MonthlyEmployeeSummary {
  userId: string;
  userName: string;
  userEmail: string;
  department: string;
  shift: ShiftType;
  presentDays: number;
  onTimeCount: number;
  lateCount: number;
  earlyLeaveCount: number;
  absentCount: number;
  totalLateMinutes: number;
  totalEarlyLeaveMinutes: number;
  totalWorkedMinutes: number;
  totalWorkedHoursDecimal: number;
}

export interface DailyDistributionPoint {
  date: string;
  dayLabel: string;
  onTime: number;
  late: number;
  earlyLeave: number;
  absent: number;
}

export function calculateWorkedMinutes(record: AttendanceRecord): number {
  if (!record.checkInDisplay || !record.checkOutDisplay) return 0;
  const inMinutes = parseTimeToMinutes(record.checkInDisplay);
  let outMinutes = parseTimeToMinutes(record.checkOutDisplay);
  if (outMinutes < inMinutes) {
    outMinutes += 1440;
  }
  return Math.max(0, outMinutes - inMinutes);
}

export function formatWorkedHoursArabic(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} س ${String(minutes).padStart(2, '0')} د`;
}

function getEvaluatedDatesForMonth(
  records: AttendanceRecord[],
  yearMonth: string,
  referenceNow: Date = new Date()
): string[] {
  const todayStr = getLocalDateString(referenceNow);
  const datesSet = new Set<string>();

  for (const rec of records) {
    if (rec.date.startsWith(yearMonth)) {
      datesSet.add(rec.date);
    }
  }

  // Include yesterday & today if they fall in the selected month
  const currentYearMonth = todayStr.slice(0, 7);
  if (yearMonth === currentYearMonth) {
    datesSet.add(todayStr);
    const yesterday = new Date(referenceNow);
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = getLocalDateString(yesterday);
    if (yStr.startsWith(yearMonth)) {
      datesSet.add(yStr);
    }
  }

  return Array.from(datesSet).sort((a, b) => a.localeCompare(b));
}

export function buildMonthlyEmployeeSummaries(
  users: User[],
  records: AttendanceRecord[],
  yearMonth: string,
  settings: SystemSettings,
  referenceNow: Date = new Date()
): MonthlyEmployeeSummary[] {
  const activeEmployees = users.filter((u) => u.role === 'employee' && u.active);
  const evaluatedDates = getEvaluatedDatesForMonth(records, yearMonth, referenceNow);

  const augmentedMonthLogs: AttendanceRecord[] = [];
  for (const d of evaluatedDates) {
    augmentedMonthLogs.push(...buildDailyLogsWithAbsences(users, records, d, settings, referenceNow));
  }

  return activeEmployees.map((emp) => {
    const empLogs = augmentedMonthLogs.filter((r) => r.userId === emp.id);
    const presentLogs = empLogs.filter((r) => r.checkInStatus !== 'absent');

    const totalWorkedMinutes = presentLogs.reduce(
      (sum, r) => sum + calculateWorkedMinutes(r),
      0
    );

    const onTimeCount = empLogs.filter((r) => r.primaryStatus === 'on_time').length;
    const lateCount = empLogs.filter((r) => r.checkInStatus === 'late').length;
    const earlyLeaveCount = empLogs.filter((r) => r.checkOutStatus === 'early_leave').length;
    const absentCount = empLogs.filter((r) => r.primaryStatus === 'absent').length;
    const totalLateMinutes = empLogs.reduce((sum, r) => sum + (r.lateMinutes || 0), 0);
    const totalEarlyLeaveMinutes = empLogs.reduce(
      (sum, r) => sum + (r.earlyLeaveMinutes || 0),
      0
    );

    return {
      userId: emp.id,
      userName: emp.name,
      userEmail: emp.email,
      department: emp.department,
      shift: emp.shift,
      presentDays: presentLogs.length,
      onTimeCount,
      lateCount,
      earlyLeaveCount,
      absentCount,
      totalLateMinutes,
      totalEarlyLeaveMinutes,
      totalWorkedMinutes,
      totalWorkedHoursDecimal: Number((totalWorkedMinutes / 60).toFixed(1)),
    };
  });
}

export function buildMonthlyDailyDistribution(
  users: User[],
  records: AttendanceRecord[],
  yearMonth: string,
  settings: SystemSettings,
  shiftFilter: 'all' | ShiftType = 'all',
  referenceNow: Date = new Date()
): DailyDistributionPoint[] {
  const evaluatedDates = getEvaluatedDatesForMonth(records, yearMonth, referenceNow);

  return evaluatedDates.map((dateStr) => {
    const dayLogs = buildDailyLogsWithAbsences(users, records, dateStr, settings, referenceNow).filter(
      (r) => shiftFilter === 'all' || r.shift === shiftFilter
    );

    const [, month, day] = dateStr.split('-');
    return {
      date: dateStr,
      dayLabel: `${day}/${month}`,
      onTime: dayLogs.filter((r) => r.primaryStatus === 'on_time').length,
      late: dayLogs.filter((r) => r.primaryStatus === 'late').length,
      earlyLeave: dayLogs.filter((r) => r.primaryStatus === 'early_leave').length,
      absent: dayLogs.filter((r) => r.primaryStatus === 'absent').length,
    };
  });
}

export function exportMonthlyReportToCsv(
  summaries: MonthlyEmployeeSummary[],
  yearMonth: string,
  filename: string
): void {
  const headers = [
    'الشهر',
    'اسم الموظف',
    'البريد الإلكتروني',
    'القسم',
    'الوردية',
    'أيام الحضور',
    'في الوقت المحدد',
    'مرات التأخير',
    'انصراف مبكر',
    'أيام الغياب',
    'إجمالي دقائق التأخير',
    'مجموع ساعات العمل',
    'الساعات (عشري)',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = summaries.map((s) =>
    [
      yearMonth,
      s.userName,
      s.userEmail,
      s.department,
      getShiftLabel(s.shift),
      s.presentDays,
      s.onTimeCount,
      s.lateCount,
      s.earlyLeaveCount,
      s.absentCount,
      s.totalLateMinutes,
      formatWorkedHoursArabic(s.totalWorkedMinutes),
      s.totalWorkedHoursDecimal,
    ]
      .map(escapeCell)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const SHIFT_ENDING_SOON_MINUTES = 30;

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LUNCH_BREAK_ENDED_NOTICE_MINUTES = 20;

export function getNormalizedLunchBreakWindow(shift: ShiftSchedule): {
  enabled: boolean;
  breakStartMinutes: number;
  breakEndMinutes: number;
} | null {
  if (!shift.lunchBreak?.enabled) return null;
  const { startMinutes } = getNormalizedShiftWindow(shift);
  let breakStartMinutes = parseTimeToMinutes(shift.lunchBreak.startTime);
  let breakEndMinutes = parseTimeToMinutes(shift.lunchBreak.endTime);

  if (breakStartMinutes < startMinutes - 360) {
    breakStartMinutes += 1440;
  }
  if (breakEndMinutes <= breakStartMinutes) {
    breakEndMinutes += 1440;
  }

  return {
    enabled: true,
    breakStartMinutes,
    breakEndMinutes,
  };
}

export function evaluateEmployeeNotifications(
  user: User,
  todayRecord: AttendanceRecord | null,
  settings: SystemSettings,
  referenceNow: Date = new Date()
): EmployeeNotification[] {
  if (user.role !== 'employee' || !user.active) return [];

  const shift = settings.shifts[user.shift];
  const { startMinutes, endMinutes, crossesMidnight } = getNormalizedShiftWindow(shift);
  const rawNowMinutes = referenceNow.getHours() * 60 + referenceNow.getMinutes();

  let normalizedNow = rawNowMinutes;
  if (crossesMidnight && rawNowMinutes < startMinutes - 360) {
    normalizedNow += 1440;
  }

  const notifications: EmployeeNotification[] = [];
  const todayStr = getLocalDateString(referenceNow);
  const shiftEndDisplay = formatMinutesToArabicTime(shift.endTime);

  // 1. Alert if employee has NOT checked in today and exceeded allowed check-in time (start + grace)
  if (!todayRecord) {
    const allowedLimit = startMinutes + settings.gracePeriodMinutes;
    if (normalizedNow > allowedLimit) {
      const overdueMinutes = normalizedNow - allowedLimit;
      const totalLateMinutes = normalizedNow - startMinutes;
      const isWithinShift = normalizedNow <= endMinutes;

      notifications.push({
        id: `notif-overdue-${user.id}-${todayStr}`,
        kind: 'late_checkin_overdue',
        severity: 'danger',
        title: 'تجاوزت وقت الحضور المسموح به',
        message: isWithinShift
          ? `لقد تجاوزت فترة السماح للحضور (${formatMinutesToArabicTime(shift.startTime)} + ${settings.gracePeriodMinutes} د) بمقدار ${overdueMinutes} دقيقة. يرجى تسجيل بصمة الحضور فوراً.`
          : `انتهى وقت ${shift.name} اليوم دون تسجيل بصمة حضور (تأخير ${totalLateMinutes} دقيقة عن موعد البدء).`,
        minutesValue: overdueMinutes,
      });
    }
  }

  // 2. Visual Checkout Reminder: Alert if employee IS checked in and within 30 minutes before shift end
  if (todayRecord && !todayRecord.checkOutTime) {
    const currentSecondsOfDay = normalizedNow * 60 + referenceNow.getSeconds();
    const endSecondsOfDay = endMinutes * 60;
    const remainingSeconds = endSecondsOfDay - currentSecondsOfDay;
    const remainingMinutes = Math.ceil(remainingSeconds / 60);

    if (
      remainingSeconds >= 0 &&
      remainingSeconds <= SHIFT_ENDING_SOON_MINUTES * 60
    ) {
      notifications.push({
        id: `notif-ending-soon-${user.id}-${todayStr}`,
        kind: 'shift_ending_soon',
        severity: 'warning',
        title: 'تذكير تسجيل الخروج — اقترب انتهاء الوردية',
        message:
          remainingMinutes <= 0
            ? `حان الآن موعد انتهاء ${shift.name} (${shiftEndDisplay}). يرجى تسجيل بصمة الخروج الآن.`
            : `متبقٍ ${remainingMinutes} دقيقة على انتهاء ${shift.name} (${shiftEndDisplay}). لا تنسَ تسجيل بصمة الخروج قبل المغادرة.`,
        minutesValue: Math.max(0, remainingMinutes),
        remainingSeconds,
        totalWindowSeconds: SHIFT_ENDING_SOON_MINUTES * 60,
        shiftEndTimeDisplay: shiftEndDisplay,
      });
    } else if (remainingSeconds < 0) {
      const pastEndMinutes = Math.max(1, Math.floor(Math.abs(remainingSeconds) / 60));
      notifications.push({
        id: `notif-ended-pending-${user.id}-${todayStr}`,
        kind: 'shift_ended_pending_checkout',
        severity: 'danger',
        title: 'انتهى موعد الوردية — يرجى تسجيل الخروج',
        message: `انقضت ${pastEndMinutes} دقيقة على نهاية ${shift.name} (${shiftEndDisplay}) ولم يتم تسجيل بصمة الخروج بعد.`,
        minutesValue: pastEndMinutes,
        shiftEndTimeDisplay: shiftEndDisplay,
      });
    }
  }

  // 3. Automatic Lunch Break Start / End Notifications (active as long as employee hasn't checked out for the day)
  const lunchWindow = getNormalizedLunchBreakWindow(shift);
  if (lunchWindow && shift.lunchBreak && (!todayRecord || !todayRecord.checkOutTime)) {
    const currentSecondsOfDay = normalizedNow * 60 + referenceNow.getSeconds();
    const breakStartSec = lunchWindow.breakStartMinutes * 60;
    const breakEndSec = lunchWindow.breakEndMinutes * 60;
    const breakStartDisplay = formatMinutesToArabicTime(shift.lunchBreak.startTime);
    const breakEndDisplay = formatMinutesToArabicTime(shift.lunchBreak.endTime);

    if (currentSecondsOfDay >= breakStartSec && currentSecondsOfDay < breakEndSec) {
      const remainingBreakSeconds = breakEndSec - currentSecondsOfDay;
      const totalBreakSeconds = Math.max(60, breakEndSec - breakStartSec);
      const remainingBreakMinutes = Math.ceil(remainingBreakSeconds / 60);

      notifications.push({
        id: `notif-lunch-start-${user.id}-${todayStr}`,
        kind: 'lunch_break_started',
        severity: 'info',
        title: 'بدء وقت استراحة الغداء',
        message: `حان الآن موعد استراحة الغداء (${breakStartDisplay} — ${breakEndDisplay}). متبقٍ ${remainingBreakMinutes} دقيقة على عودة العمل.`,
        minutesValue: remainingBreakMinutes,
        remainingSeconds: remainingBreakSeconds,
        totalWindowSeconds: totalBreakSeconds,
        shiftEndTimeDisplay: breakEndDisplay,
      });
    } else if (
      currentSecondsOfDay >= breakEndSec &&
      currentSecondsOfDay <= breakEndSec + LUNCH_BREAK_ENDED_NOTICE_MINUTES * 60
    ) {
      const elapsedSinceEndMin = Math.floor((currentSecondsOfDay - breakEndSec) / 60);
      notifications.push({
        id: `notif-lunch-end-${user.id}-${todayStr}`,
        kind: 'lunch_break_ended',
        severity: 'warning',
        title: 'انتهاء وقت استراحة الغداء',
        message:
          elapsedSinceEndMin === 0
            ? `انتهى وقت استراحة الغداء (${breakEndDisplay}) الآن. يُرجى استئناف مهام الوردية.`
            : `انتهى وقت استراحة الغداء منذ ${elapsedSinceEndMin} دقيقة (${breakEndDisplay}). يُرجى التأكد من استئناف العمل.`,
        minutesValue: elapsedSinceEndMin,
        shiftEndTimeDisplay: breakEndDisplay,
      });
    }
  }

  return notifications;
}

export interface EmployeeDailyPerformancePoint {
  date: string;
  dayLabel: string;
  workedHours: number;
  workedMinutes: number;
  status: AttendanceStatus;
  statusLabel: string;
  checkInDisplay: string | null;
  checkOutDisplay: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
}

export interface EmployeeMonthlyDetailReport {
  user: User;
  yearMonth: string;
  summary: MonthlyEmployeeSummary;
  dailyLogs: EmployeeDailyPerformancePoint[];
  evaluatedDays: number;
  attendanceRate: number;
  punctualityRate: number;
  performanceScore: number;
  evaluationGrade: 'ممتاز' | 'جيد جداً' | 'جيد' | 'يحتاج إلى تحسين';
  evaluationNotes: string;
}

export function buildEmployeeMonthlyDetailReport(
  user: User,
  allUsers: User[],
  records: AttendanceRecord[],
  yearMonth: string,
  settings: SystemSettings,
  referenceNow: Date = new Date()
): EmployeeMonthlyDetailReport {
  const evaluatedDates = getEvaluatedDatesForMonth(records, yearMonth, referenceNow);

  const empLogs: AttendanceRecord[] = [];
  for (const dateStr of evaluatedDates) {
    const dayLogs = buildDailyLogsWithAbsences(
      allUsers,
      records,
      dateStr,
      settings,
      referenceNow
    );
    const matched =
      dayLogs.find((r) => r.userId === user.id) ??
      records.find((r) => r.userId === user.id && r.date === dateStr);
    if (matched) {
      empLogs.push(matched);
    }
  }

  const presentLogs = empLogs.filter((r) => r.checkInStatus !== 'absent');
  const totalWorkedMinutes = presentLogs.reduce(
    (sum, r) => sum + calculateWorkedMinutes(r),
    0
  );
  const onTimeCount = empLogs.filter((r) => r.primaryStatus === 'on_time').length;
  const lateCount = empLogs.filter((r) => r.checkInStatus === 'late').length;
  const earlyLeaveCount = empLogs.filter(
    (r) => r.checkOutStatus === 'early_leave'
  ).length;
  const absentCount = empLogs.filter((r) => r.primaryStatus === 'absent').length;
  const totalLateMinutes = empLogs.reduce(
    (sum, r) => sum + (r.lateMinutes || 0),
    0
  );
  const totalEarlyLeaveMinutes = empLogs.reduce(
    (sum, r) => sum + (r.earlyLeaveMinutes || 0),
    0
  );

  const summary: MonthlyEmployeeSummary = {
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    department: user.department,
    shift: user.shift,
    presentDays: presentLogs.length,
    onTimeCount,
    lateCount,
    earlyLeaveCount,
    absentCount,
    totalLateMinutes,
    totalEarlyLeaveMinutes,
    totalWorkedMinutes,
    totalWorkedHoursDecimal: Number((totalWorkedMinutes / 60).toFixed(1)),
  };

  const dailyLogs: EmployeeDailyPerformancePoint[] = empLogs.map((rec) => {
    const workedMinutes = calculateWorkedMinutes(rec);
    const [, month, day] = rec.date.split('-');
    return {
      date: rec.date,
      dayLabel: `${day}/${month}`,
      workedHours: Number((workedMinutes / 60).toFixed(1)),
      workedMinutes,
      status: rec.primaryStatus,
      statusLabel: getStatusLabel(rec.primaryStatus),
      checkInDisplay: rec.checkInDisplay,
      checkOutDisplay: rec.checkOutDisplay,
      lateMinutes: rec.lateMinutes || 0,
      earlyLeaveMinutes: rec.earlyLeaveMinutes || 0,
    };
  });

  const evaluatedDays = empLogs.length;
  const attendanceRate =
    evaluatedDays > 0 ? Math.round((presentLogs.length / evaluatedDays) * 100) : 0;
  const punctualityRate =
    evaluatedDays > 0 ? Math.round((onTimeCount / evaluatedDays) * 100) : 0;
  const performanceScore =
    evaluatedDays > 0
      ? Math.max(
          0,
          Math.min(100, Math.round(attendanceRate * 0.5 + punctualityRate * 0.5))
        )
      : 0;

  let evaluationGrade: EmployeeMonthlyDetailReport['evaluationGrade'];
  let evaluationNotes: string;

  if (evaluatedDays === 0) {
    evaluationGrade = 'جيد';
    evaluationNotes =
      'لا توجد أيام دوام مقيّمة لهذا الموظف خلال الشهر المحدد حتى الآن.';
  } else if (performanceScore >= 90) {
    evaluationGrade = 'ممتاز';
    evaluationNotes = `التزام متميز بالدوام بنسبة حضور ${attendanceRate}% وانضباط ${punctualityRate}% خلال ${evaluatedDays} يوم مقيّم، مع تسجيل ${formatWorkedHoursArabic(totalWorkedMinutes)} عمل فعلي.`;
  } else if (performanceScore >= 75) {
    evaluationGrade = 'جيد جداً';
    evaluationNotes = `أداء جيد جداً بنسبة حضور ${attendanceRate}%؛ سُجّل ${lateCount} تأخير (${totalLateMinutes} دقيقة) و${absentCount} غياب خلال الفترة.`;
  } else if (performanceScore >= 60) {
    evaluationGrade = 'جيد';
    evaluationNotes = `مستوى انضباط متوسط بنسبة التزام ${punctualityRate}%؛ يُنصح بمتابعة أوقات الحضور وتقليل دقائق التأخير (${totalLateMinutes} دقيقة).`;
  } else {
    evaluationGrade = 'يحتاج إلى تحسين';
    evaluationNotes = `انخفاض في مؤشر الالتزام الشهري (${absentCount} يوم غياب و${lateCount} حالة تأخير بإجمالي ${totalLateMinutes} دقيقة)؛ يتطلب متابعة إدارية.`;
  }

  return {
    user,
    yearMonth,
    summary,
    dailyLogs,
    evaluatedDays,
    attendanceRate,
    punctualityRate,
    performanceScore,
    evaluationGrade,
    evaluationNotes,
  };
}

export function hasEmployeeShiftEnded(
  shift: ShiftSchedule,
  recordDate: string,
  referenceNow: Date = new Date()
): boolean {
  const [y, m, d] = recordDate.split('-').map(Number);
  if (!y || !m || !d) return false;

  const { crossesMidnight } = getNormalizedShiftWindow(shift);
  const [endH, endM] = shift.endTime.split(':').map(Number);

  const shiftEndDate = new Date(y, m - 1, d, endH || 0, endM || 0, 0, 0);
  if (crossesMidnight) {
    shiftEndDate.setDate(shiftEndDate.getDate() + 1);
  }

  return referenceNow.getTime() >= shiftEndDate.getTime();
}

export interface EmployeeRatingStats {
  count: number;
  averageRating: number | null;
  fiveStarCount: number;
  latestEvaluation: DailyEvaluation | null;
  evaluations: DailyEvaluation[];
}

export function calculateEmployeeRatingStats(
  allEvaluations: DailyEvaluation[],
  userId: string
): EmployeeRatingStats {
  const userEvaluations = allEvaluations
    .filter((ev) => ev.userId === userId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const count = userEvaluations.length;
  if (count === 0) {
    return {
      count: 0,
      averageRating: null,
      fiveStarCount: 0,
      latestEvaluation: null,
      evaluations: [],
    };
  }

  const total = userEvaluations.reduce((sum, ev) => sum + ev.rating, 0);
  const averageRating = Number((total / count).toFixed(1));
  const fiveStarCount = userEvaluations.filter((ev) => ev.rating === 5).length;

  return {
    count,
    averageRating,
    fiveStarCount,
    latestEvaluation: userEvaluations[0],
    evaluations: userEvaluations,
  };
}

