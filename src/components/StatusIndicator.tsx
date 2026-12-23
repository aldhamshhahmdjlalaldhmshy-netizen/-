import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { AttendanceStatus } from '../types/attendance';

interface StatusIndicatorProps {
  status: AttendanceStatus;
  lateMinutes?: number;
  earlyLeaveMinutes?: number;
  compact?: boolean;
}

export function StatusIndicator({
  status,
  lateMinutes = 0,
  earlyLeaveMinutes = 0,
  compact = false,
}: StatusIndicatorProps) {
  switch (status) {
    case 'on_time':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>في الوقت المحدد</span>
        </span>
      );

    case 'late':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
          <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            متأخر
            {lateMinutes > 0 && (
              <span className="tabular-nums font-mono text-xs mr-1 text-amber-800 dark:text-amber-300">
                ({lateMinutes} د)
              </span>
            )}
            {!compact && earlyLeaveMinutes > 0 && (
              <span className="text-xs text-amber-700/90 dark:text-amber-300/90 mr-1">
                · انصراف مبكر ({earlyLeaveMinutes} د)
              </span>
            )}
          </span>
        </span>
      );

    case 'early_leave':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            انصراف مبكر
            {earlyLeaveMinutes > 0 && (
              <span className="tabular-nums font-mono text-xs mr-1 text-amber-800 dark:text-amber-300">
                ({earlyLeaveMinutes} د)
              </span>
            )}
          </span>
        </span>
      );

    case 'absent':
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap">
          <XCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <span>غائب</span>
        </span>
      );
  }
}
