import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Clock,
  Coffee,
  Fingerprint,
  LogOut,
  X,
} from 'lucide-react';
import { EmployeeNotification } from '../types/attendance';
import {
  formatCountdownMMSS,
  SHIFT_ENDING_SOON_MINUTES,
} from '../utils/attendanceLogic';

interface ShiftVisualAlertToastProps {
  notifications: EmployeeNotification[];
  dismissedIds: string[];
  onDismiss: (id: string) => void;
  onFocusScanner: () => void;
}

export function ShiftVisualAlertToast({
  notifications,
  dismissedIds,
  onDismiss,
  onFocusScanner,
}: ShiftVisualAlertToastProps) {
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>({});
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission;
  });
  const sentNativeIdsRef = useRef<Set<string>>(new Set());

  const nowMs = Date.now();
  const visibleNotifications = notifications.filter((n) => {
    if (dismissedIds.includes(n.id)) return false;
    const snoozeExpiry = snoozedUntil[n.id];
    if (snoozeExpiry && nowMs < snoozeExpiry) return false;
    return true;
  });

  // Trigger optional browser desktop notification once per active notification when permission is granted
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      window.Notification.permission !== 'granted'
    ) {
      return;
    }

    for (const notif of notifications) {
      if (dismissedIds.includes(notif.id)) continue;
      if (sentNativeIdsRef.current.has(notif.id)) continue;
      sentNativeIdsRef.current.add(notif.id);
      try {
        new window.Notification(notif.title, {
          body: notif.message,
          tag: notif.id,
        });
      } catch {
        // Ignore browser notification restrictions inside sandboxed iframes
      }
    }
  }, [notifications, dismissedIds]);

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPerm(result);
    } catch {
      // Ignore permission prompt errors inside restricted frames
    }
  };

  if (visibleNotifications.length === 0) {
    return null;
  }

  // Prioritize active checkout/shift-end or lunch break alerts
  const primaryNotif =
    visibleNotifications.find((n) => n.kind === 'shift_ending_soon') ||
    visibleNotifications.find((n) => n.kind === 'shift_ended_pending_checkout') ||
    visibleNotifications.find((n) => n.kind === 'lunch_break_started') ||
    visibleNotifications.find((n) => n.kind === 'lunch_break_ended') ||
    visibleNotifications[0];

  const isEndingSoon = primaryNotif.kind === 'shift_ending_soon';
  const isLunchStart = primaryNotif.kind === 'lunch_break_started';
  const isLunchEnd = primaryNotif.kind === 'lunch_break_ended';
  const isLunchNotif = isLunchStart || isLunchEnd;
  const isDanger = primaryNotif.severity === 'danger';
  const isInfo = primaryNotif.severity === 'info';

  const totalWindowSeconds =
    primaryNotif.totalWindowSeconds ?? SHIFT_ENDING_SOON_MINUTES * 60;
  const remainingSec = primaryNotif.remainingSeconds ?? 0;
  const hasCountdown =
    (isEndingSoon || isLunchStart) && primaryNotif.remainingSeconds !== undefined;
  const elapsedPercent = hasCountdown
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(((totalWindowSeconds - remainingSec) / totalWindowSeconds) * 100)
        )
      )
    : 100;

  return (
    <aside
      role="status"
      aria-live="assertive"
      aria-label="إشعار بصري لحالة الوردية"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:w-[400px] z-40 animate-toast-enter"
    >
      <div
        className={`relative overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-md transition-colors ${
          isDanger
            ? 'bg-white/98 dark:bg-slate-900/98 border-rose-300 dark:border-rose-700/80 ring-2 ring-rose-500/20'
            : isInfo
              ? 'bg-white/98 dark:bg-slate-900/98 border-sky-300 dark:border-sky-600/80 ring-2 ring-sky-500/25'
              : 'bg-white/98 dark:bg-slate-900/98 border-amber-300 dark:border-amber-600/80 ring-2 ring-amber-500/25'
        }`}
      >
        {/* Top Countdown / Alert Progress Bar */}
        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800">
          <div
            className={`h-full transition-all duration-700 ${
              isDanger ? 'bg-rose-500' : isInfo ? 'bg-sky-500' : 'bg-amber-500'
            }`}
            style={{ width: `${elapsedPercent}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Header Row with Pulsing Visual Indicator */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="relative shrink-0 mt-0.5">
                <span
                  className={`absolute -inset-1 rounded-xl opacity-45 animate-ping ${
                    isDanger ? 'bg-rose-400' : isInfo ? 'bg-sky-400' : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
                <div
                  className={`relative w-10 h-10 rounded-xl flex items-center justify-center ${
                    isDanger
                      ? 'bg-rose-600 text-white'
                      : isInfo
                        ? 'bg-sky-600 text-white'
                        : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {isEndingSoon ? (
                    <LogOut className="w-5 h-5" aria-hidden="true" />
                  ) : isLunchNotif ? (
                    <Coffee className="w-5 h-5" aria-hidden="true" />
                  ) : primaryNotif.kind === 'late_checkin_overdue' ? (
                    <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Clock className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wide ${
                      isDanger
                        ? 'text-rose-700 dark:text-rose-400'
                        : isInfo
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {isEndingSoon
                      ? 'إشعار ما قبل نهاية الوردية'
                      : isLunchStart
                        ? 'تنبيه استراحة الغداء'
                        : isLunchEnd
                          ? 'تنبيه العودة للعمل'
                          : 'تنبيه دوام عاجل'}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 leading-snug">
                  {primaryNotif.title}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(primaryNotif.id)}
              aria-label="إغلاق الإشعار البصري"
              className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Message + Live Countdown Box */}
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {primaryNotif.message}
          </p>

          {hasCountdown && primaryNotif.remainingSeconds !== undefined && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                isInfo
                  ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/90 dark:border-sky-800/70'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/90 dark:border-amber-800/70'
              }`}
            >
              <div
                className={`text-xs ${
                  isInfo
                    ? 'text-sky-900 dark:text-sky-200'
                    : 'text-amber-900 dark:text-amber-200'
                }`}
              >
                <div className="font-semibold">
                  {isLunchStart
                    ? 'الوقت المتبقي في استراحة الغداء'
                    : 'الوقت المتبقي على نهاية الوردية'}
                </div>
                {primaryNotif.shiftEndTimeDisplay && (
                  <div className="text-[11px] opacity-85 mt-0.5 tabular-nums">
                    {isLunchStart ? 'نهاية الاستراحة:' : 'موعد الخروج:'}{' '}
                    {primaryNotif.shiftEndTimeDisplay}
                  </div>
                )}
              </div>
              <div
                dir="ltr"
                className={`font-mono text-xl font-bold tabular-nums bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border ${
                  isInfo
                    ? 'text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                    : 'text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}
              >
                {formatCountdownMMSS(primaryNotif.remainingSeconds)}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {!isLunchNotif ? (
              <button
                type="button"
                onClick={onFocusScanner}
                className={`flex-1 min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isDanger
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900'
                }`}
              >
                <Fingerprint className="w-4 h-4" aria-hidden="true" />
                <span>
                  {primaryNotif.kind === 'late_checkin_overdue'
                    ? 'الانتقال لبصمة الحضور'
                    : 'تسجيل الخروج الآن'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onDismiss(primaryNotif.id)}
                className="flex-1 min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isLunchStart ? 'حسناً، بدء الاستراحة' : 'تم، استئناف العمل'}
                </span>
              </button>
            )}

            {isEndingSoon && (
              <button
                type="button"
                onClick={() =>
                  setSnoozedUntil((prev) => ({
                    ...prev,
                    [primaryNotif.id]: Date.now() + 5 * 60 * 1000,
                  }))
                }
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                تذكير بعد 5 د
              </button>
            )}
          </div>

          {/* Optional Browser Visual Alert Permission Prompt */}
          {browserPerm === 'default' && (
            <button
              type="button"
              onClick={handleRequestBrowserPermission}
              className="w-full pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تفعيل إشعارات المتصفح المنبثقة أيضاً</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
