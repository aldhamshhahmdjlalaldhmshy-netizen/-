import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Coffee,
  Fingerprint,
  X,
} from 'lucide-react';
import { EmployeeNotification } from '../types/attendance';
import { formatCountdownMMSS } from '../utils/attendanceLogic';

interface NotificationBellProps {
  notifications: EmployeeNotification[];
  dismissedIds: string[];
  onDismiss: (id: string) => void;
  onRestoreAll?: () => void;
  onFocusScanner?: () => void;
}

export function NotificationBell({
  notifications,
  dismissedIds,
  onDismiss,
  onRestoreAll,
  onFocusScanner,
}: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeNotifications = notifications.filter(
    (n) => !dismissedIds.includes(n.id)
  );
  const unreadCount = activeNotifications.length;
  const hasCheckoutReminder = activeNotifications.some(
    (n) =>
      n.kind === 'shift_ending_soon' || n.kind === 'shift_ended_pending_checkout'
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`التنبيهات (${unreadCount})`}
        aria-expanded={isOpen}
        className={`relative h-10 w-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
          unreadCount > 0
            ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-mono font-bold tabular-nums flex items-center justify-center">
            {hasCheckoutReminder && (
              <span
                className="absolute inset-0 rounded-full bg-rose-500 opacity-60 animate-ping"
                aria-hidden="true"
              />
            )}
            <span className="relative">{unreadCount}</span>
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="region"
          aria-label="قائمة التنبيهات"
          className="absolute left-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">التنبيهات المباشرة</span>
            {notifications.length > 0 && dismissedIds.length > 0 && onRestoreAll && (
              <button
                type="button"
                onClick={onRestoreAll}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                عرض المخفية
              </button>
            )}
          </div>

          {activeNotifications.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <CheckCircle2
                className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto"
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                لا توجد تنبيهات نشطة حالياً
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سيتم إرسال إشعار بصري تلقائياً قبل 30 دقيقة من نهاية الوردية لتذكيرك بتسجيل الخروج.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {activeNotifications.map((notif) => (
                <li key={notif.id} className="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          notif.severity === 'danger'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                            : notif.severity === 'info'
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {notif.kind === 'late_checkin_overdue' ? (
                          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        ) : notif.kind === 'lunch_break_started' ||
                          notif.kind === 'lunch_break_ended' ? (
                          <Coffee className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Clock className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {notif.title}
                          </span>
                          {notif.remainingSeconds !== undefined && (
                            <span
                              dir="ltr"
                              className={`font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded ${
                                notif.severity === 'info'
                                  ? 'bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-300'
                                  : 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {formatCountdownMMSS(notif.remainingSeconds)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                          {notif.message}
                        </p>
                        {onFocusScanner &&
                          notif.kind !== 'lunch_break_started' &&
                          notif.kind !== 'lunch_break_ended' && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                onFocusScanner();
                              }}
                              className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-slate-900 dark:text-slate-100 underline underline-offset-2 cursor-pointer"
                            >
                              <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {notif.kind === 'late_checkin_overdue'
                                  ? 'الانتقال لبصمة الحضور'
                                  : 'تسجيل بصمة الخروج'}
                              </span>
                            </button>
                          )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDismiss(notif.id)}
                      aria-label={`إغلاق تنبيه ${notif.title}`}
                      className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
