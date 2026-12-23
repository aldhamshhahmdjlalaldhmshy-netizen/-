import { useMemo, useState } from 'react';
import {
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  LogOut,
  X,
  XCircle,
} from 'lucide-react';
import {
  LeaveRequest,
  LeaveRequestStatus,
  LeaveRequestType,
} from '../types/attendance';
import {
  formatArabicDate,
  formatMinutesToArabicTime,
  getShiftLabel,
} from '../utils/attendanceLogic';

interface AdminRequestsPanelProps {
  requests: LeaveRequest[];
  onReviewRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string
  ) => void;
}

export function AdminRequestsPanel({
  requests,
  onReviewRequest,
}: AdminRequestsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | LeaveRequestStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | LeaveRequestType>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );
  const approvedCount = useMemo(
    () => requests.filter((r) => r.status === 'approved').length,
    [requests]
  );
  const rejectedCount = useMemo(
    () => requests.filter((r) => r.status === 'rejected').length,
    [requests]
  );

  const filteredRequests = useMemo(() => {
    const statusOrder: Record<LeaveRequestStatus, number> = {
      pending: 0,
      approved: 1,
      rejected: 2,
    };

    return requests
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (typeFilter !== 'all' && r.type !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const orderCmp = statusOrder[a.status] - statusOrder[b.status];
        if (orderCmp !== 0) return orderCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [requests, statusFilter, typeFilter]);

  const handleDecision = (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    const note = noteDrafts[requestId]?.trim();
    onReviewRequest(requestId, decision, note || undefined);
    setNoteDrafts((prev) => {
      const next = { ...prev };
      delete next[requestId];
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">بانتظار الموافقة</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {pendingCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">طلبات مقبولة</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {approvedCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">طلبات مرفوضة</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
            {rejectedCount}
          </div>
        </div>
      </div>

      {/* Filters Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              طلبات الإجازة والمغادرة الطارئة
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              مراجعة طلبات الموظفين والموافقة عليها أو رفضها بشكل فوري.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | LeaveRequestStatus)
              }
              aria-label="تصفية الطلبات حسب الحالة"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            >
              <option value="all">جميع الحالات</option>
              <option value="pending">قيد المراجعة</option>
              <option value="approved">مقبول</option>
              <option value="rejected">مرفوض</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'all' | LeaveRequestType)
              }
              aria-label="تصفية الطلبات حسب النوع"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            >
              <option value="all">كل الأنواع</option>
              <option value="leave">طلب إجازة</option>
              <option value="emergency_departure">مغادرة طارئة</option>
            </select>
          </div>
        </div>
      </section>

      {/* Requests List */}
      <section className="space-y-3">
        {filteredRequests.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-sm text-slate-500 dark:text-slate-400">
            لا توجد طلبات مطابقة لمعايير التصفية الحالية.
          </div>
        ) : (
          filteredRequests.map((req) => (
            <article
              key={req.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      req.type === 'emergency_departure'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {req.type === 'emergency_departure' ? (
                      <LogOut className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <CalendarOff className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {req.userName}
                      </h2>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {req.type === 'leave' ? 'طلب إجازة' : 'مغادرة طارئة'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{req.department}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getShiftLabel(req.shift)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono" dir="ltr">
                        {req.userEmail}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status Indicator */}
                <div className="shrink-0">
                  {req.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                      <Clock className="w-4 h-4" aria-hidden="true" />
                      <span>قيد المراجعة</span>
                    </span>
                  )}
                  {req.status === 'approved' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>تمت الموافقة</span>
                    </span>
                  )}
                  {req.status === 'rejected' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                      <span>مرفوض</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Request Details */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">التاريخ: </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatArabicDate(req.date)}
                    </span>
                  </div>
                  {req.departureTime && (
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">وقت المغادرة: </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMinutesToArabicTime(req.departureTime)}
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {req.reason}
                </p>
              </div>

              {/* Pending Approval Actions OR Reviewed Note */}
              {req.status === 'pending' ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                  <input
                    type="text"
                    value={noteDrafts[req.id] || ''}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    placeholder="إضافة ملاحظة اختيارية للموظف..."
                    aria-label={`ملاحظة لطلب ${req.userName}`}
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDecision(req.id, 'approved')}
                      className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>موافقة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(req.id, 'rejected')}
                      className="h-10 px-4 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              ) : (
                req.adminNote && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      ملاحظة الإدارة:
                    </span>{' '}
                    {req.adminNote}
                  </div>
                )
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
