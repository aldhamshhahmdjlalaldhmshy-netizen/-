import {
  AttendanceRecord,
  DailyEvaluation,
  LeaveRequest,
  SystemSettings,
  User,
} from '../types/attendance';
import { getLocalDateString } from '../utils/attendanceLogic';

/**
 * Storage Repository
 * Abstracted cleanly over localStorage so it can be replaced with
 * Firebase Auth & Firestore collections (`users`, `attendance`, `settings`).
 */

const KEYS = {
  USERS: 'basma_attendance_users_v1',
  RECORDS: 'basma_attendance_records_v1',
  SETTINGS: 'basma_attendance_settings_v1',
  LEAVE_REQUESTS: 'basma_attendance_leave_requests_v1',
  DAILY_EVALUATIONS: 'basma_attendance_daily_evaluations_v1',
  SESSION_USER_ID: 'basma_attendance_session_uid_v1',
} as const;

export const DEFAULT_SETTINGS: SystemSettings = {
  shifts: {
    morning: {
      id: 'morning',
      name: 'الوردية الصباحية',
      startTime: '08:00',
      endTime: '16:00',
      lunchBreak: {
        enabled: true,
        startTime: '12:30',
        endTime: '13:15',
      },
    },
    evening: {
      id: 'evening',
      name: 'الوردية المسائية',
      startTime: '16:00',
      endTime: '00:00',
      lunchBreak: {
        enabled: true,
        startTime: '20:00',
        endTime: '20:45',
      },
    },
  },
  gracePeriodMinutes: 15,
  requireGeolocation: false,
  workplaceLocation: {
    name: 'المقر الرئيسي — الرياض',
    latitude: 24.7136,
    longitude: 46.6753,
    allowedRadiusMeters: 500,
  },
};

function offsetDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getLocalDateString(d);
}

export function createInitialUsers(): User[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'usr-admin-1',
      name: 'أحمد المنصور',
      email: 'admin@company.sa',
      role: 'admin',
      shift: 'morning',
      department: 'الموارد البشرية',
      jobTitle: 'مدير النظام وشؤون الموظفين',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'usr-emp-1',
      name: 'سارة العتيبي',
      email: 'sara.otaibi@company.sa',
      role: 'employee',
      shift: 'morning',
      department: 'العمليات التشغيلية',
      jobTitle: 'أخصائية تشغيل وجودة',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'usr-emp-2',
      name: 'خالد الغامدي',
      email: 'khaled.ghamdi@company.sa',
      role: 'employee',
      shift: 'morning',
      department: 'تقنية المعلومات',
      jobTitle: 'مهندس شبكات وأمن سيبراني',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'usr-emp-3',
      name: 'نورة القحطاني',
      email: 'noura.qahtani@company.sa',
      role: 'employee',
      shift: 'evening',
      department: 'تجربة العملاء',
      jobTitle: 'مشرفة مركز الاتصال',
      active: true,
      createdAt: nowIso,
    },
    {
      id: 'usr-emp-4',
      name: 'عمر الشمري',
      email: 'omar.shammari@company.sa',
      role: 'employee',
      shift: 'evening',
      department: 'الدعم الميداني',
      jobTitle: 'فني صيانة وتشغيل',
      active: true,
      createdAt: nowIso,
    },
  ];
}

export function createInitialRecords(): AttendanceRecord[] {
  const yesterday = offsetDateStr(1);
  const twoDaysAgo = offsetDateStr(2);
  const threeDaysAgo = offsetDateStr(3);

  return [
    // Yesterday records
    {
      id: 'rec-101',
      userId: 'usr-emp-1',
      userName: 'سارة العتيبي',
      userEmail: 'sara.otaibi@company.sa',
      department: 'العمليات التشغيلية',
      shift: 'morning',
      date: yesterday,
      checkInTime: `${yesterday}T07:56:00`,
      checkInDisplay: '07:56',
      checkOutTime: `${yesterday}T16:05:00`,
      checkOutDisplay: '16:05',
      checkInStatus: 'on_time',
      checkOutStatus: 'completed',
      primaryStatus: 'on_time',
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      checkInLocation: {
        latitude: 24.7138,
        longitude: 46.6751,
        distanceMeters: 30,
        withinFence: true,
        source: 'gps',
      },
      verificationMethod: 'fingerprint_touch',
    },
    {
      id: 'rec-102',
      userId: 'usr-emp-2',
      userName: 'خالد الغامدي',
      userEmail: 'khaled.ghamdi@company.sa',
      department: 'تقنية المعلومات',
      shift: 'morning',
      date: yesterday,
      checkInTime: `${yesterday}T08:28:00`,
      checkInDisplay: '08:28',
      checkOutTime: `${yesterday}T16:02:00`,
      checkOutDisplay: '16:02',
      checkInStatus: 'late',
      checkOutStatus: 'completed',
      primaryStatus: 'late',
      lateMinutes: 28,
      earlyLeaveMinutes: 0,
      checkInLocation: {
        latitude: 24.7141,
        longitude: 46.6759,
        distanceMeters: 82,
        withinFence: true,
        source: 'gps',
      },
      verificationMethod: 'webauthn',
    },
    {
      id: 'rec-103',
      userId: 'usr-emp-3',
      userName: 'نورة القحطاني',
      userEmail: 'noura.qahtani@company.sa',
      department: 'تجربة العملاء',
      shift: 'evening',
      date: yesterday,
      checkInTime: `${yesterday}T16:08:00`,
      checkInDisplay: '16:08',
      checkOutTime: `${yesterday}T23:35:00`,
      checkOutDisplay: '23:35',
      checkInStatus: 'on_time',
      checkOutStatus: 'early_leave',
      primaryStatus: 'early_leave',
      lateMinutes: 0,
      earlyLeaveMinutes: 25,
      checkInLocation: {
        latitude: 24.7135,
        longitude: 46.6754,
        distanceMeters: 15,
        withinFence: true,
        source: 'gps',
      },
      verificationMethod: 'fingerprint_touch',
    },
    // Omar (usr-emp-4) intentionally omitted for yesterday -> automatically detected as Absent (غائب)!

    // Two days ago records
    {
      id: 'rec-201',
      userId: 'usr-emp-1',
      userName: 'سارة العتيبي',
      userEmail: 'sara.otaibi@company.sa',
      department: 'العمليات التشغيلية',
      shift: 'morning',
      date: twoDaysAgo,
      checkInTime: `${twoDaysAgo}T08:04:00`,
      checkInDisplay: '08:04',
      checkOutTime: `${twoDaysAgo}T16:00:00`,
      checkOutDisplay: '16:00',
      checkInStatus: 'on_time',
      checkOutStatus: 'completed',
      primaryStatus: 'on_time',
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      verificationMethod: 'fingerprint_touch',
    },
    {
      id: 'rec-202',
      userId: 'usr-emp-2',
      userName: 'خالد الغامدي',
      userEmail: 'khaled.ghamdi@company.sa',
      department: 'تقنية المعلومات',
      shift: 'morning',
      date: twoDaysAgo,
      checkInTime: `${twoDaysAgo}T07:59:00`,
      checkInDisplay: '07:59',
      checkOutTime: `${twoDaysAgo}T15:18:00`,
      checkOutDisplay: '15:18',
      checkInStatus: 'on_time',
      checkOutStatus: 'early_leave',
      primaryStatus: 'early_leave',
      lateMinutes: 0,
      earlyLeaveMinutes: 42,
      verificationMethod: 'fingerprint_touch',
    },
    {
      id: 'rec-203',
      userId: 'usr-emp-3',
      userName: 'نورة القحطاني',
      userEmail: 'noura.qahtani@company.sa',
      department: 'تجربة العملاء',
      shift: 'evening',
      date: twoDaysAgo,
      checkInTime: `${twoDaysAgo}T16:02:00`,
      checkInDisplay: '16:02',
      checkOutTime: `${twoDaysAgo}T00:04:00`,
      checkOutDisplay: '00:04',
      checkInStatus: 'on_time',
      checkOutStatus: 'completed',
      primaryStatus: 'on_time',
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      verificationMethod: 'webauthn',
    },
    {
      id: 'rec-204',
      userId: 'usr-emp-4',
      userName: 'عمر الشمري',
      userEmail: 'omar.shammari@company.sa',
      department: 'الدعم الميداني',
      shift: 'evening',
      date: twoDaysAgo,
      checkInTime: `${twoDaysAgo}T16:37:00`,
      checkInDisplay: '16:37',
      checkOutTime: `${twoDaysAgo}T00:01:00`,
      checkOutDisplay: '00:01',
      checkInStatus: 'late',
      checkOutStatus: 'completed',
      primaryStatus: 'late',
      lateMinutes: 37,
      earlyLeaveMinutes: 0,
      verificationMethod: 'fingerprint_touch',
    },

    // Three days ago
    {
      id: 'rec-301',
      userId: 'usr-emp-1',
      userName: 'سارة العتيبي',
      userEmail: 'sara.otaibi@company.sa',
      department: 'العمليات التشغيلية',
      shift: 'morning',
      date: threeDaysAgo,
      checkInTime: `${threeDaysAgo}T08:19:00`,
      checkInDisplay: '08:19',
      checkOutTime: `${threeDaysAgo}T16:10:00`,
      checkOutDisplay: '16:10',
      checkInStatus: 'late',
      checkOutStatus: 'completed',
      primaryStatus: 'late',
      lateMinutes: 19,
      earlyLeaveMinutes: 0,
      verificationMethod: 'fingerprint_touch',
    },
    {
      id: 'rec-302',
      userId: 'usr-emp-4',
      userName: 'عمر الشمري',
      userEmail: 'omar.shammari@company.sa',
      department: 'الدعم الميداني',
      shift: 'evening',
      date: threeDaysAgo,
      checkInTime: `${threeDaysAgo}T15:58:00`,
      checkInDisplay: '15:58',
      checkOutTime: `${threeDaysAgo}T00:00:00`,
      checkOutDisplay: '00:00',
      checkInStatus: 'on_time',
      checkOutStatus: 'completed',
      primaryStatus: 'on_time',
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      verificationMethod: 'fingerprint_touch',
    },
  ];
}

export function createInitialLeaveRequests(): LeaveRequest[] {
  const today = offsetDateStr(0);
  const yesterday = offsetDateStr(1);

  return [
    {
      id: 'req-101',
      userId: 'usr-emp-2',
      userName: 'خالد الغامدي',
      userEmail: 'khaled.ghamdi@company.sa',
      department: 'تقنية المعلومات',
      shift: 'morning',
      type: 'emergency_departure',
      date: today,
      departureTime: '13:30',
      reason: 'ظرف عائلي طارئ يستدعي مراجعة المستشفى والعودة في اليوم التالي.',
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'req-102',
      userId: 'usr-emp-1',
      userName: 'سارة العتيبي',
      userEmail: 'sara.otaibi@company.sa',
      department: 'العمليات التشغيلية',
      shift: 'morning',
      type: 'leave',
      date: yesterday,
      reason: 'إجازة عارضة ليوم واحد لظروف خاصة.',
      status: 'approved',
      adminNote: 'تمت الموافقة بالتنسيق مع مشرف العمليات.',
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ];
}

export function createInitialDailyEvaluations(): DailyEvaluation[] {
  const yesterday = offsetDateStr(1);
  const twoDaysAgo = offsetDateStr(2);
  const yesterdayIso = new Date(Date.now() - 86400000).toISOString();
  const twoDaysAgoIso = new Date(Date.now() - 86400000 * 2).toISOString();

  return [
    {
      id: `eval-usr-emp-1-${yesterday}`,
      userId: 'usr-emp-1',
      userName: 'سارة العتيبي',
      userEmail: 'sara.otaibi@company.sa',
      department: 'العمليات التشغيلية',
      shift: 'morning',
      date: yesterday,
      rating: 5,
      note: 'التزام ممتاز بمواعيد الوردية وإنجاز المهام التشغيلية بدقة عالية.',
      evaluatedBy: 'أحمد المنصور',
      createdAt: yesterdayIso,
      updatedAt: yesterdayIso,
    },
    {
      id: `eval-usr-emp-2-${yesterday}`,
      userId: 'usr-emp-2',
      userName: 'خالد الغامدي',
      userEmail: 'khaled.ghamdi@company.sa',
      department: 'تقنية المعلومات',
      shift: 'morning',
      date: yesterday,
      rating: 4,
      note: 'أداء فني مميز في معالجة البلاغات، يُرجى الانتباه للالتزام بوقت الحضور.',
      evaluatedBy: 'أحمد المنصور',
      createdAt: yesterdayIso,
      updatedAt: yesterdayIso,
    },
    {
      id: `eval-usr-emp-1-${twoDaysAgo}`,
      userId: 'usr-emp-1',
      userName: 'سارة العتيبي',
      userEmail: 'sara.otaibi@company.sa',
      department: 'العمليات التشغيلية',
      shift: 'morning',
      date: twoDaysAgo,
      rating: 4,
      note: 'تعاون فعّال مع الفريق طوال ساعات الوردية.',
      evaluatedBy: 'أحمد المنصور',
      createdAt: twoDaysAgoIso,
      updatedAt: twoDaysAgoIso,
    },
    {
      id: `eval-usr-emp-3-${twoDaysAgo}`,
      userId: 'usr-emp-3',
      userName: 'نورة القحطاني',
      userEmail: 'noura.qahtani@company.sa',
      department: 'تجربة العملاء',
      shift: 'evening',
      date: twoDaysAgo,
      rating: 5,
      note: 'متابعة ممتازة لاستفسارات العملاء خلال الوردية المسائية.',
      evaluatedBy: 'أحمد المنصور',
      createdAt: twoDaysAgoIso,
      updatedAt: twoDaysAgoIso,
    },
    {
      id: `eval-usr-emp-4-${twoDaysAgo}`,
      userId: 'usr-emp-4',
      userName: 'عمر الشمري',
      userEmail: 'omar.shammari@company.sa',
      department: 'الدعم الميداني',
      shift: 'evening',
      date: twoDaysAgo,
      rating: 4,
      note: 'إتمام جميع طلبات الصيانة المجدولة قبل نهاية الوردية.',
      evaluatedBy: 'أحمد المنصور',
      createdAt: twoDaysAgoIso,
      updatedAt: twoDaysAgoIso,
    },
  ];
}

export const storageService = {
  loadUsers(): User[] {
    try {
      const raw = localStorage.getItem(KEYS.USERS);
      if (!raw) {
        const initial = createInitialUsers();
        localStorage.setItem(KEYS.USERS, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw) as User[];
    } catch {
      return createInitialUsers();
    }
  },

  saveUsers(users: User[]): void {
    localStorage.setItem(KEYS.USERS, JSON.stringify(users));
  },

  loadRecords(): AttendanceRecord[] {
    try {
      const raw = localStorage.getItem(KEYS.RECORDS);
      if (!raw) {
        const initial = createInitialRecords();
        localStorage.setItem(KEYS.RECORDS, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw) as AttendanceRecord[];
    } catch {
      return createInitialRecords();
    }
  },

  saveRecords(records: AttendanceRecord[]): void {
    localStorage.setItem(KEYS.RECORDS, JSON.stringify(records));
  },

  loadSettings(): SystemSettings {
    try {
      const raw = localStorage.getItem(KEYS.SETTINGS);
      if (!raw) {
        localStorage.setItem(KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));
        return DEFAULT_SETTINGS;
      }
      const parsed = JSON.parse(raw) as SystemSettings;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        shifts: {
          morning: {
            ...DEFAULT_SETTINGS.shifts.morning,
            ...parsed.shifts?.morning,
            lunchBreak: {
              ...DEFAULT_SETTINGS.shifts.morning.lunchBreak!,
              ...parsed.shifts?.morning?.lunchBreak,
            },
          },
          evening: {
            ...DEFAULT_SETTINGS.shifts.evening,
            ...parsed.shifts?.evening,
            lunchBreak: {
              ...DEFAULT_SETTINGS.shifts.evening.lunchBreak!,
              ...parsed.shifts?.evening?.lunchBreak,
            },
          },
        },
        workplaceLocation: {
          ...DEFAULT_SETTINGS.workplaceLocation,
          ...parsed.workplaceLocation,
        },
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  },

  saveSettings(settings: SystemSettings): void {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  },

  loadLeaveRequests(): LeaveRequest[] {
    try {
      const raw = localStorage.getItem(KEYS.LEAVE_REQUESTS);
      if (!raw) {
        const initial = createInitialLeaveRequests();
        localStorage.setItem(KEYS.LEAVE_REQUESTS, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw) as LeaveRequest[];
    } catch {
      return createInitialLeaveRequests();
    }
  },

  saveLeaveRequests(requests: LeaveRequest[]): void {
    localStorage.setItem(KEYS.LEAVE_REQUESTS, JSON.stringify(requests));
  },

  loadDailyEvaluations(): DailyEvaluation[] {
    try {
      const raw = localStorage.getItem(KEYS.DAILY_EVALUATIONS);
      if (!raw) {
        const initial = createInitialDailyEvaluations();
        localStorage.setItem(KEYS.DAILY_EVALUATIONS, JSON.stringify(initial));
        return initial;
      }
      return JSON.parse(raw) as DailyEvaluation[];
    } catch {
      return createInitialDailyEvaluations();
    }
  },

  saveDailyEvaluations(evaluations: DailyEvaluation[]): void {
    localStorage.setItem(KEYS.DAILY_EVALUATIONS, JSON.stringify(evaluations));
  },

  loadSessionUserId(): string | null {
    return localStorage.getItem(KEYS.SESSION_USER_ID);
  },

  saveSessionUserId(userId: string | null): void {
    if (userId) {
      localStorage.setItem(KEYS.SESSION_USER_ID, userId);
    } else {
      localStorage.removeItem(KEYS.SESSION_USER_ID);
    }
  },

  resetToDefaults(): {
    users: User[];
    records: AttendanceRecord[];
    settings: SystemSettings;
    leaveRequests: LeaveRequest[];
    dailyEvaluations: DailyEvaluation[];
  } {
    const users = createInitialUsers();
    const records = createInitialRecords();
    const settings = DEFAULT_SETTINGS;
    const leaveRequests = createInitialLeaveRequests();
    const dailyEvaluations = createInitialDailyEvaluations();
    localStorage.setItem(KEYS.USERS, JSON.stringify(users));
    localStorage.setItem(KEYS.RECORDS, JSON.stringify(records));
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
    localStorage.setItem(KEYS.LEAVE_REQUESTS, JSON.stringify(leaveRequests));
    localStorage.setItem(
      KEYS.DAILY_EVALUATIONS,
      JSON.stringify(dailyEvaluations)
    );
    return { users, records, settings, leaveRequests, dailyEvaluations };
  },
};
