export type UserRole = 'admin' | 'employee';

export type ShiftType = 'morning' | 'evening';

export type CheckInStatus = 'on_time' | 'late' | 'absent';
export type CheckOutStatus = 'pending' | 'completed' | 'early_leave';
export type AttendanceStatus = 'on_time' | 'late' | 'early_leave' | 'absent';

export interface LunchBreakConfig {
  enabled: boolean;
  startTime: string; // HH:mm 24h format, e.g. "12:30"
  endTime: string;   // HH:mm 24h format, e.g. "13:15"
}

export interface ShiftSchedule {
  id: ShiftType;
  name: string;
  startTime: string; // HH:mm 24h format, e.g. "08:00"
  endTime: string;   // HH:mm 24h format, e.g. "16:00" or "00:00"
  lunchBreak?: LunchBreakConfig;
}

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  distanceMeters?: number;
  withinFence?: boolean;
  source: 'gps' | 'simulated';
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  shift: ShiftType;
  department: string;
  jobTitle: string;
  active: boolean;
  webAuthnCredentialId?: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  department: string;
  shift: ShiftType;
  date: string; // YYYY-MM-DD
  checkInTime: string | null; // ISO timestamp or HH:mm:ss
  checkInDisplay: string | null; // HH:mm
  checkOutTime: string | null;
  checkOutDisplay: string | null; // HH:mm
  checkInStatus: CheckInStatus;
  checkOutStatus: CheckOutStatus;
  primaryStatus: AttendanceStatus;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  checkInLocation?: GeoCoordinates;
  checkOutLocation?: GeoCoordinates;
  verificationMethod: 'fingerprint_touch' | 'webauthn' | 'system';
  notes?: string;
}

export interface SystemSettings {
  shifts: {
    morning: ShiftSchedule;
    evening: ShiftSchedule;
  };
  gracePeriodMinutes: number;
  requireGeolocation: boolean;
  workplaceLocation: {
    name: string;
    latitude: number;
    longitude: number;
    allowedRadiusMeters: number;
  };
}

export type NotificationSeverity = 'warning' | 'danger' | 'info';

export type NotificationKind =
  | 'late_checkin_overdue'
  | 'shift_ending_soon'
  | 'shift_ended_pending_checkout'
  | 'lunch_break_started'
  | 'lunch_break_ended';

export interface EmployeeNotification {
  id: string;
  kind: NotificationKind;
  severity: NotificationSeverity;
  title: string;
  message: string;
  minutesValue: number;
  remainingSeconds?: number;
  totalWindowSeconds?: number;
  shiftEndTimeDisplay?: string;
}

export type LeaveRequestType = 'leave' | 'emergency_departure';
export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  department: string;
  shift: ShiftType;
  type: LeaveRequestType;
  date: string; // YYYY-MM-DD
  departureTime?: string; // HH:mm for emergency departure
  reason: string;
  status: LeaveRequestStatus;
  adminNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface DailyEvaluation {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  department: string;
  shift: ShiftType;
  date: string; // YYYY-MM-DD
  rating: number; // 1 to 5
  note: string;
  evaluatedBy: string;
  createdAt: string;
  updatedAt: string;
}

