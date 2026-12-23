import { FormEvent, useMemo, useState } from 'react';
import {
  CalendarOff,
  CheckCircle2,
  Clock,
  FilePlus2,
  LogOut,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import {
  LeaveRequest,
  LeaveRequestStatus,
  LeaveRequestType,
  User,
} from '../types/attendance';
import {
  formatArabicDate,
  formatMinutesToArabicTime,
  getTimeHHmm,
} from '../utils/attendanceLogic';

interface LeaveRequestSectionProps {
  currentUser: User;
  todayDate: string;
  effectiveNow: Date;
  requests: LeaveRequest[];
  onSubmitRequest: (
    request: Omit<LeaveRequest, 'id' | 'status' | 'createdAt'>
  ) => void;
}

function RequestStatusText({ status }: { status: LeaveRequestStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>مقبول</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>مرفوض</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>قيد المراجعة</span>
    </span>
  );
}

export function LeaveRequestSection({
  currentUser,
  todayDate,
  effectiveNow,
  requests,
  onSubmitRequest,
}: LeaveRequestSectionProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [requestType, setRequestType] = useState<LeaveRequestType>('leave');
  const [date, setDate] = useState(todayDate);
  const [departureTime, setDepartureTime] = useState(() => getTimeHHmm(effectiveNow));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const myRequests = useMemo(() => {
    return requests
      .filter((r) => r.userId === currentUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [requests, currentUser.id]);

  const handleOpenForm = () => {
    setIsFormOpen(true);
    setDate(todayDate);
    setDepartureTime(getTimeHHmm(effectiveNow));
    setError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!date) {
      setError('يرجى تحديد تاريخ الإجازة أو المغادرة.');
      return;
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      setError('يرجى كتابة سبب واضح للطلب (5 أحرف على الأقل).');
      return;
    }

    if (requestType === 'emergency_departure' && !departureTime) {
      setError('يرجى تحديد وقت المغادرة المتوقع.');
      return;
    }

    onSubmitRequest({
      userId: currentUser.id,
      userName: currentUser.name,
      userEmail: currentUser.email,
      department: currentUser.department,
      shift: currentUser.shift,
      type: requestType,
      date,
      departureTime: requestType === 'emergency_departure' ? departureTime : undefined,
      reason: trimmedReason,
    });

    setReason('');
    setIsFormOpen(false);
    setSuccessMsg(
      requestType === 'leave'
        ? 'تم إرسال طلب الإجازة للمدير للمراجعة.'
        : 'تم إرسال طلب المغادرة الطارئة للمدير للمراجعة.'
    );
    window.setTimeout(() => setSuccessMsg(null), 5000);
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarOff className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            طلبات الإجازة والمغادرة الطارئة
          </h2>
        </div>

        {!isFormOpen ? (
          <button
            type="button"
            onClick={handleOpenForm}
            className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>تقديم طلب جديد</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsFormOpen(false)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>إلغاء</span>
          </button>
        )}
      </div>

      {/* Submission Feedback */}
      {successMsg && (
        <div
          role="status"
          className="mx-6 mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200"
        >
          {successMsg}
        </div>
      )}

      {/* Collapsible New Request Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-4"
        >
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              نوع الطلب
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRequestType('leave')}
                className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  requestType === 'leave'
                    ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <CalendarOff className="w-4 h-4" aria-hidden="true" />
                <span>طلب إجازة</span>
              </button>
              <button
                type="button"
                onClick={() => setRequestType('emergency_departure')}
                className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  requestType === 'emergency_departure'
                    ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>مغادرة طارئة</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="leave-date-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                التاريخ المطلوب
              </label>
              <input
                id="leave-date-input"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs tabular-nums focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>

            {requestType === 'emergency_departure' && (
              <div>
                <label
                  htmlFor="leave-time-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  وقت المغادرة المتوقع
                </label>
                <input
                  id="leave-time-input"
                  type="time"
                  required
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-xs tabular-nums focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="leave-reason-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              سبب {requestType === 'leave' ? 'الإجازة' : 'المغادرة الطارئة'}
            </label>
            <textarea
              id="leave-reason-input"
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                requestType === 'leave'
                  ? 'اكتب سبب طلب الإجازة بإيجاز...'
                  : 'وضح الظرف الطارئ الذي يستدعي المغادرة...'
              }
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs leading-relaxed placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none resize-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>إرسال الطلب للمدير</span>
            </button>
          </div>
        </form>
      )}

      {/* Employee's Submitted Requests History */}
      {myRequests.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          لم تقم بتقديم أي طلبات إجازة أو مغادرة طارئة حتى الآن.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {myRequests.map((req) => (
            <div
              key={req.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {req.type === 'leave' ? 'طلب إجازة' : 'مغادرة طارئة'}
                  </span>
                  <span className="text-xs text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatArabicDate(req.date)}
                  </span>
                  {req.departureTime && (
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      (الساعة {formatMinutesToArabicTime(req.departureTime)})
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {req.reason}
                </p>
                {req.adminNote && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      رد المدير:
                    </span>{' '}
                    {req.adminNote}
                  </p>
                )}
              </div>

              <div className="shrink-0 pt-0.5">
                <RequestStatusText status={req.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
