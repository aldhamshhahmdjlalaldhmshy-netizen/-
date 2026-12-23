import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Coffee,
  Fingerprint,
  Info,
  LocateFixed,
  MapPin,
  RotateCcw,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  DailyEvaluation,
  EmployeeNotification,
  GeoCoordinates,
  LeaveRequest,
  SystemSettings,
  User,
} from '../types/attendance';
import {
  captureGeolocation,
  isWebAuthnSupported,
  registerWebAuthnPasskey,
  verifyWebAuthnPasskey,
} from '../services/biometricService';
import {
  evaluateCheckIn,
  evaluateCheckOut,
  formatArabicClock,
  formatArabicDate,
  formatCountdownMMSS,
  formatMinutesToArabicTime,
  getLocalDateString,
  getNormalizedLunchBreakWindow,
  getNormalizedShiftWindow,
  getShiftLabel,
  getTimeHHmm,
  resolvePrimaryStatus,
} from '../utils/attendanceLogic';
import { EmployeeLocationMiniMap } from './EmployeeLocationMiniMap';
import { EmployeeRatingCard } from './EmployeeRatingCard';
import { FingerprintScanner } from './FingerprintScanner';
import { LeaveRequestSection } from './LeaveRequestSection';
import { ShiftVisualAlertToast } from './ShiftVisualAlertToast';
import { StatusIndicator } from './StatusIndicator';

interface EmployeeViewProps {
  currentUser: User;
  settings: SystemSettings;
  records: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  dailyEvaluations: DailyEvaluation[];
  effectiveNow: Date;
  simulatedTime: string;
  isDark: boolean;
  quotaExceeded: boolean;
  onSimulatedTimeChange: (time: string) => void;
  notifications: EmployeeNotification[];
  dismissedNotificationIds: string[];
  onDismissNotification: (id: string) => void;
  onSaveRecord: (record: AttendanceRecord) => void;
  onSubmitLeaveRequest: (
    request: Omit<LeaveRequest, 'id' | 'status' | 'createdAt'>
  ) => void;
  onUpdateUserPasskey: (userId: string, credentialId: string) => void;
}

export function EmployeeView({
  currentUser,
  settings,
  records,
  leaveRequests,
  dailyEvaluations,
  effectiveNow,
  simulatedTime,
  isDark,
  quotaExceeded,
  onSimulatedTimeChange,
  notifications,
  dismissedNotificationIds,
  onDismissNotification,
  onSaveRecord,
  onSubmitLeaveRequest,
  onUpdateUserPasskey,
}: EmployeeViewProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [useWebAuthn, setUseWebAuthn] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [lastGps, setLastGps] = useState<GeoCoordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [gpsFailureNeedsOverride, setGpsFailureNeedsOverride] = useState(false);
  const [highlightScanner, setHighlightScanner] = useState(false);
  const scannerSectionRef = useRef<HTMLElement>(null);

  const handleFocusScanner = useCallback(() => {
    scannerSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    setHighlightScanner(true);
    window.setTimeout(() => setHighlightScanner(false), 2400);
  }, []);

  useEffect(() => {
    const onFocusEvent = () => handleFocusScanner();
    window.addEventListener('basma-focus-scanner', onFocusEvent);
    return () => window.removeEventListener('basma-focus-scanner', onFocusEvent);
  }, [handleFocusScanner]);

  const webAuthnAvailable = useMemo(() => isWebAuthnSupported(), []);
  const shiftConfig = settings.shifts[currentUser.shift];

  const refreshLiveLocation = useCallback(async () => {
    setIsLocating(true);
    setLocationError(null);
    const gpsResult = await captureGeolocation(settings.workplaceLocation);
    if (gpsResult.ok && gpsResult.coords) {
      setLastGps(gpsResult.coords);
      setGpsFailureNeedsOverride(false);
    } else {
      setLocationError(
        gpsResult.error || 'تعذر تحديد الموقع الجغرافي الحالي من المتصفح.'
      );
    }
    setIsLocating(false);
  }, [settings.workplaceLocation]);

  useEffect(() => {
    void refreshLiveLocation();
  }, [refreshLiveLocation]);

  const handleUseDemoOfficeLocation = () => {
    setLocationError(null);
    setGpsFailureNeedsOverride(false);
    setLastGps({
      latitude: settings.workplaceLocation.latitude,
      longitude: settings.workplaceLocation.longitude,
      accuracy: 12,
      distanceMeters: 0,
      withinFence: true,
      source: 'simulated',
    });
  };

  const clock = useMemo(() => formatArabicClock(effectiveNow), [effectiveNow]);
  const todayStr = useMemo(() => getLocalDateString(effectiveNow), [effectiveNow]);

  const activeNotifications = useMemo(
    () => notifications.filter((n) => !dismissedNotificationIds.includes(n.id)),
    [notifications, dismissedNotificationIds]
  );

  const myRecords = useMemo(() => {
    return records
      .filter((r) => r.userId === currentUser.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [records, currentUser.id]);

  const todayRecord = useMemo(
    () => myRecords.find((r) => r.date === todayStr) || null,
    [myRecords, todayStr]
  );

  const scannerMode: 'check_in' | 'check_out' | 'completed' = !todayRecord
    ? 'check_in'
    : !todayRecord.checkOutTime
      ? 'check_out'
      : 'completed';

  const handleRegisterPasskey = async () => {
    setFeedback(null);
    const res = await registerWebAuthnPasskey(
      currentUser.id,
      currentUser.email,
      currentUser.name
    );
    if (res.ok && res.credentialId) {
      onUpdateUserPasskey(currentUser.id, res.credentialId);
      setUseWebAuthn(true);
      setFeedback({
        type: 'success',
        message: 'تم ربط بصمة الجهاز (WebAuthn) بحسابك بنجاح.',
      });
    } else {
      setFeedback({
        type: 'warning',
        message: res.error || 'تعذر تفعيل بصمة الجهاز، يمكنك استخدام الماسح التفاعلي.',
      });
    }
  };

  const applyTimePreset = (
    offsetType:
      | 'on_time'
      | 'late'
      | 'lunch_start'
      | 'lunch_end'
      | 'ending_30'
      | 'ending_soon'
      | 'early_leave'
      | 'shift_end'
  ) => {
    const { startMinutes, endMinutes } = getNormalizedShiftWindow(shiftConfig);
    const lunchWindow = getNormalizedLunchBreakWindow(shiftConfig);
    let targetMinutes = startMinutes;
    if (offsetType === 'on_time') targetMinutes = startMinutes + 4;
    if (offsetType === 'late') targetMinutes = startMinutes + settings.gracePeriodMinutes + 17;
    if (offsetType === 'lunch_start' && lunchWindow) targetMinutes = lunchWindow.breakStartMinutes;
    if (offsetType === 'lunch_end' && lunchWindow) targetMinutes = lunchWindow.breakEndMinutes;
    if (offsetType === 'ending_30') targetMinutes = endMinutes - 30;
    if (offsetType === 'ending_soon') targetMinutes = endMinutes - 15;
    if (offsetType === 'early_leave') targetMinutes = endMinutes - 35;
    if (offsetType === 'shift_end') targetMinutes = endMinutes + 3;

    const normalized = ((targetMinutes % 1440) + 1440) % 1440;
    const h = Math.floor(normalized / 60);
    const m = normalized % 60;
    onSimulatedTimeChange(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    setFeedback(null);
  };

  const performScan = async (useSimulatedOfficeLocation = false) => {
    setIsBusy(true);
    setFeedback(null);
    setGpsFailureNeedsOverride(false);

    try {
      let verificationMethod: 'fingerprint_touch' | 'webauthn' = 'fingerprint_touch';

      // 1. Optional WebAuthn device biometric verification
      if (useWebAuthn && currentUser.webAuthnCredentialId) {
        const authRes = await verifyWebAuthnPasskey(currentUser.webAuthnCredentialId);
        if (!authRes.ok) {
          setFeedback({
            type: 'error',
            message: authRes.error || 'فشل التحقق عبر بصمة الجهاز.',
          });
          return;
        }
        verificationMethod = 'webauthn';
      }

      // 2. Geolocation capture / verification
      let capturedCoords: GeoCoordinates | undefined;

      if (useSimulatedOfficeLocation) {
        capturedCoords = {
          latitude: settings.workplaceLocation.latitude,
          longitude: settings.workplaceLocation.longitude,
          accuracy: 12,
          distanceMeters: 0,
          withinFence: true,
          source: 'simulated',
        };
      } else {
        const gpsResult = await captureGeolocation(settings.workplaceLocation);
        if (gpsResult.ok && gpsResult.coords) {
          capturedCoords = gpsResult.coords;
          setLastGps(gpsResult.coords);

          if (settings.requireGeolocation && !gpsResult.coords.withinFence) {
            setFeedback({
              type: 'error',
              message: `أنت خارج النطاق الجغرافي لمقر العمل (المسافة الحالية ${gpsResult.coords.distanceMeters} متر، المسموح ${settings.workplaceLocation.allowedRadiusMeters} متر).`,
            });
            return;
          }
        } else if (settings.requireGeolocation) {
          setGpsFailureNeedsOverride(true);
          setFeedback({
            type: 'error',
            message: `${gpsResult.error || 'تعذر التحقق من الموقع الجغرافي.'} فعّل إذن الموقع أو استخدم موقع المقر التجريبي أدناه.`,
          });
          return;
        }
      }

      if (capturedCoords) {
        setLastGps(capturedCoords);
        setLocationError(null);
      }

      const scanTimeHHmm = getTimeHHmm(effectiveNow);
      const scanTimeIso = effectiveNow.toISOString();

      // 3. Record Check-In or Check-Out
      if (!todayRecord) {
        const checkInEval = evaluateCheckIn(
          effectiveNow,
          shiftConfig,
          settings.gracePeriodMinutes
        );
        const primaryStatus = resolvePrimaryStatus(checkInEval.status, 'pending');

        const newRecord: AttendanceRecord = {
          id: `rec-${Date.now()}`,
          userId: currentUser.id,
          userName: currentUser.name,
          userEmail: currentUser.email,
          department: currentUser.department,
          shift: currentUser.shift,
          date: todayStr,
          checkInTime: scanTimeIso,
          checkInDisplay: scanTimeHHmm,
          checkOutTime: null,
          checkOutDisplay: null,
          checkInStatus: checkInEval.status,
          checkOutStatus: 'pending',
          primaryStatus,
          lateMinutes: checkInEval.lateMinutes,
          earlyLeaveMinutes: 0,
          checkInLocation: capturedCoords,
          verificationMethod,
        };

        onSaveRecord(newRecord);
        setFeedback({
          type: checkInEval.status === 'on_time' ? 'success' : 'warning',
          message:
            checkInEval.status === 'on_time'
              ? `تم تسجيل حضورك بنجاح في تمام الساعة ${formatMinutesToArabicTime(scanTimeHHmm)} (في الوقت المحدد).`
              : `تم تسجيل حضورك الساعة ${formatMinutesToArabicTime(scanTimeHHmm)} — متأخر بمقدار ${checkInEval.lateMinutes} دقيقة.`,
        });
      } else if (!todayRecord.checkOutTime) {
        const checkOutEval = evaluateCheckOut(effectiveNow, shiftConfig);
        const primaryStatus = resolvePrimaryStatus(
          todayRecord.checkInStatus,
          checkOutEval.status
        );

        const updatedRecord: AttendanceRecord = {
          ...todayRecord,
          checkOutTime: scanTimeIso,
          checkOutDisplay: scanTimeHHmm,
          checkOutStatus: checkOutEval.status,
          primaryStatus,
          earlyLeaveMinutes: checkOutEval.earlyLeaveMinutes,
          checkOutLocation: capturedCoords,
        };

        onSaveRecord(updatedRecord);
        setFeedback({
          type: checkOutEval.status === 'completed' ? 'success' : 'warning',
          message:
            checkOutEval.status === 'completed'
              ? `تم تسجيل انصرافك بنجاح الساعة ${formatMinutesToArabicTime(scanTimeHHmm)}.`
              : `تم تسجيل انصرافك الساعة ${formatMinutesToArabicTime(scanTimeHHmm)} — انصراف مبكر قبل نهاية الوردية بـ ${checkOutEval.earlyLeaveMinutes} دقيقة.`,
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const myStats = useMemo(() => {
    const onTimeCount = myRecords.filter((r) => r.primaryStatus === 'on_time').length;
    const lateCount = myRecords.filter((r) => r.checkInStatus === 'late').length;
    const earlyCount = myRecords.filter((r) => r.checkOutStatus === 'early_leave').length;
    return { total: myRecords.length, onTimeCount, lateCount, earlyCount };
  }, [myRecords]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* In-App Shift & Attendance Alert Banners */}
      {activeNotifications.length > 0 && (
        <div className="space-y-3" aria-live="polite">
          {activeNotifications.map((notif) => {
            const isLunch =
              notif.kind === 'lunch_break_started' || notif.kind === 'lunch_break_ended';
            return (
              <div
                key={notif.id}
                role="alert"
                className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                  notif.severity === 'danger'
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-950 dark:text-rose-200'
                    : notif.severity === 'info'
                      ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/70 text-sky-950 dark:text-sky-200'
                      : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-200'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      notif.severity === 'danger'
                        ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                        : notif.severity === 'info'
                          ? 'bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300'
                          : 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {notif.kind === 'late_checkin_overdue' ? (
                      <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                    ) : isLunch ? (
                      <Coffee className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Clock className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold">{notif.title}</h2>
                      {notif.remainingSeconds !== undefined && (
                        <span
                          dir="ltr"
                          className={`font-mono text-xs font-bold tabular-nums px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 border ${
                            notif.severity === 'info'
                              ? 'border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-300'
                              : 'border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300'
                          }`}
                        >
                          {formatCountdownMMSS(notif.remainingSeconds)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-1 leading-relaxed opacity-90">{notif.message}</p>
                    {!isLunch && (
                      <button
                        type="button"
                        onClick={handleFocusScanner}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold underline underline-offset-2 cursor-pointer"
                      >
                        <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {notif.kind === 'late_checkin_overdue'
                            ? 'الانتقال لتسجيل الحضور'
                            : 'الانتقال لتسجيل بصمة الخروج'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissNotification(notif.id)}
                  aria-label={`إخفاء تنبيه ${notif.title}`}
                  className="w-9 h-9 rounded-xl hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Main 12-column responsive grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (RTL): Profile, Live Clock & Biometric Scanner */}
        <div className="lg:col-span-5 space-y-5">
          {/* Employee Identity & Live Clock Card */}
          <section className="bg-slate-900 text-white rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-xl font-bold text-white truncate">{currentUser.name}</h1>
                <p className="text-xs text-slate-300 mt-1">
                  {currentUser.jobTitle} · {currentUser.department}
                </p>
                <p className="text-xs font-mono text-slate-400 mt-1 truncate" dir="ltr">
                  {currentUser.email}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                {currentUser.shift === 'morning' ? (
                  <Sun className="w-5 h-5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Moon className="w-5 h-5 text-sky-300" aria-hidden="true" />
                )}
              </div>
            </div>

            {/* Live Digital Clock */}
            <div className="mt-6 pt-5 border-t border-white/10 flex items-end justify-between gap-4">
              <div>
                <div className="text-xs text-slate-400 mb-1">
                  {simulatedTime ? 'التوقيت الاختباري النشط' : 'التوقيت الحالي'}
                </div>
                <div className="flex items-baseline gap-2" dir="ltr">
                  <span className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight text-white">
                    {clock.time}
                  </span>
                  <span className="text-xs font-semibold text-slate-300">{clock.period}</span>
                </div>
                <div className="text-xs text-slate-300 mt-1.5">{clock.fullDate}</div>
              </div>
            </div>

            {/* Assigned Shift Strip */}
            <div className="mt-5 pt-4 border-t border-white/10 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-slate-200 font-semibold">{getShiftLabel(currentUser.shift)}</div>
                <div className="text-slate-300 tabular-nums">
                  {formatMinutesToArabicTime(shiftConfig.startTime)} —{' '}
                  {formatMinutesToArabicTime(shiftConfig.endTime)} · سماح{' '}
                  {settings.gracePeriodMinutes} د
                </div>
              </div>
              {shiftConfig.lunchBreak?.enabled && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-300/90">
                  <span className="inline-flex items-center gap-1.5">
                    <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>وقت استراحة الغداء</span>
                  </span>
                  <span className="tabular-nums">
                    {formatMinutesToArabicTime(shiftConfig.lunchBreak.startTime)} —{' '}
                    {formatMinutesToArabicTime(shiftConfig.lunchBreak.endTime)}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Interactive Fingerprint Scanner Card */}
          <section
            ref={scannerSectionRef}
            id="fingerprint-scanner-card"
            className={`bg-white dark:bg-slate-900 border rounded-2xl p-6 transition-all duration-300 ${
              highlightScanner
                ? 'border-amber-400 dark:border-amber-500 ring-4 ring-amber-400/25'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between mb-6 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">بوابة البصمة الإلكترونية</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                <span>
                  {settings.requireGeolocation
                    ? 'التحقق الجغرافي إلزامي'
                    : 'التحقق الجغرافي اختياري'}
                </span>
              </span>
            </div>

            <FingerprintScanner
              mode={scannerMode}
              isBusy={isBusy}
              useWebAuthn={useWebAuthn}
              webAuthnAvailable={webAuthnAvailable}
              hasPasskeyRegistered={Boolean(currentUser.webAuthnCredentialId)}
              onToggleWebAuthn={setUseWebAuthn}
              onRegisterPasskey={handleRegisterPasskey}
              onTriggerScan={() => performScan(false)}
            />

            {/* Feedback Banner */}
            {feedback && (
              <div
                role="status"
                className={`mt-5 rounded-xl px-4 py-3 text-sm border leading-relaxed ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                    : feedback.type === 'warning'
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                }`}
              >
                {feedback.message}
              </div>
            )}

            {/* Restricted Iframe Geolocation Fallback */}
            {gpsFailureNeedsOverride && (
              <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-col gap-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  في حال حظر المتصفح لخدمة GPS داخل نافذة المعاينة، يمكنك تجربة البصمة بإحداثيات المقر المعتمد:
                </p>
                <button
                  type="button"
                  onClick={() => performScan(true)}
                  className="w-full h-10 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LocateFixed className="w-4 h-4" aria-hidden="true" />
                  <span>التحقق بإحداثيات المقر المعتمد للمعاينة</span>
                </button>
              </div>
            )}
          </section>

          {/* Employee Current Location Mini-Map & GPS Accuracy Indicator */}
          <EmployeeLocationMiniMap
            currentLocation={lastGps || todayRecord?.checkInLocation || null}
            workplace={settings.workplaceLocation}
            isLocating={isLocating}
            locationError={locationError}
            isDark={isDark}
            quotaExceeded={quotaExceeded}
            onRefreshLocation={refreshLiveLocation}
            onUseDemoOfficeLocation={handleUseDemoOfficeLocation}
          />

          {/* Optional Time Testing Simulator for Evaluators */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Info className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>محاكي التوقيت لاختبار قواعد الانضباط</span>
              </div>
              {simulatedTime && (
                <button
                  type="button"
                  onClick={() => onSimulatedTimeChange('')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>الوقت الفعلي</span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
              استخدم الوقت الفعلي افتراضياً، أو اختر توقيتاً اختبارياً لتجربة حالات الحضور والتنبيهات الفورية:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyTimePreset('on_time')}
                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                حضور في الموعد
              </button>
              <button
                type="button"
                onClick={() => applyTimePreset('late')}
                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                تجاوز وقت الحضور
              </button>
              {shiftConfig.lunchBreak?.enabled && (
                <>
                  <button
                    type="button"
                    onClick={() => applyTimePreset('lunch_start')}
                    className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-sky-300/80 dark:border-sky-700/70 bg-sky-50/70 dark:bg-sky-950/30 hover:bg-sky-100/80 dark:hover:bg-sky-900/40 text-sky-900 dark:text-sky-200 transition-colors cursor-pointer"
                  >
                    بدء استراحة الغداء
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTimePreset('lunch_end')}
                    className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-sky-300/80 dark:border-sky-700/70 bg-sky-50/70 dark:bg-sky-950/30 hover:bg-sky-100/80 dark:hover:bg-sky-900/40 text-sky-900 dark:text-sky-200 transition-colors cursor-pointer"
                  >
                    انتهاء استراحة الغداء
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => applyTimePreset('ending_30')}
                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 transition-colors cursor-pointer"
              >
                قبل الانتهاء بـ 30 د
              </button>
              <button
                type="button"
                onClick={() => applyTimePreset('ending_soon')}
                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                قبل الانتهاء بـ 15 د
              </button>
              <button
                type="button"
                onClick={() => applyTimePreset('early_leave')}
                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                انصراف مبكر
              </button>
              <button
                type="button"
                onClick={() => applyTimePreset('shift_end')}
                className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                انصراف مكتمل
              </button>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <label htmlFor="sim-time-input" className="text-xs text-slate-600 dark:text-slate-400">
                توقيت مخصص:
              </label>
              <input
                id="sim-time-input"
                type="time"
                value={simulatedTime}
                onChange={(e) => onSimulatedTimeChange(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </section>
        </div>

        {/* Left Column (RTL): Today's Summary & Personal Attendance Log */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Status Overview */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">ملخص دوام اليوم</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{formatArabicDate(todayStr)}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">بصمة الحضور</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todayRecord?.checkInDisplay
                    ? formatMinutesToArabicTime(todayRecord.checkInDisplay)
                    : '— : —'}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">بصمة الانصراف</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {todayRecord?.checkOutDisplay
                    ? formatMinutesToArabicTime(todayRecord.checkOutDisplay)
                    : '— : —'}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">حالة الانضباط</div>
                <div className="pt-0.5">
                  {todayRecord ? (
                    <StatusIndicator
                      status={todayRecord.primaryStatus}
                      lateMinutes={todayRecord.lateMinutes}
                      earlyLeaveMinutes={todayRecord.earlyLeaveMinutes}
                    />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                      <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      <span>بانتظار البصمة</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Personal Counters Strip */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-4 text-center sm:text-right">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">أيام الدوام المسجلة</div>
                <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {myStats.total}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">حضور في الموعد</div>
                <div className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {myStats.onTimeCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">تأخير / انصراف مبكر</div>
                <div className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                  {myStats.lateCount + myStats.earlyCount}
                </div>
              </div>
            </div>
          </section>

          {/* Employee Daily Performance Ratings & Average Summary */}
          <EmployeeRatingCard
            userId={currentUser.id}
            evaluations={dailyEvaluations}
          />

          {/* Leave & Emergency Departure Requests */}
          <LeaveRequestSection
            currentUser={currentUser}
            todayDate={todayStr}
            effectiveNow={effectiveNow}
            requests={leaveRequests}
            onSubmitRequest={onSubmitLeaveRequest}
          />

          {/* Personal Attendance History */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">سجل الحضور والانصراف الشخصي</h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{myRecords.length} سجل</span>
            </div>

            {myRecords.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                لا توجد سجلات حضور مسجلة حتى الآن. استخدم مستشعر البصمة لتسجيل أول حضور.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4 whitespace-nowrap">التاريخ</th>
                      <th className="py-3 px-4 whitespace-nowrap">الحضور</th>
                      <th className="py-3 px-4 whitespace-nowrap">الانصراف</th>
                      <th className="py-3 px-4 whitespace-nowrap">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {myRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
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
                            : 'قيد الدوام'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusIndicator
                            status={rec.primaryStatus}
                            lateMinutes={rec.lateMinutes}
                            earlyLeaveMinutes={rec.earlyLeaveMinutes}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
      {/* Floating Proactive Visual Notification Toast */}
      <ShiftVisualAlertToast
        key={`${currentUser.id}-${simulatedTime}`}
        notifications={notifications}
        dismissedIds={dismissedNotificationIds}
        onDismiss={onDismissNotification}
        onFocusScanner={handleFocusScanner}
      />
    </div>
  );
}
