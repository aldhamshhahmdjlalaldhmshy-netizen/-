import { Award, MessageSquare, Star } from 'lucide-react';
import { DailyEvaluation } from '../types/attendance';
import {
  calculateEmployeeRatingStats,
  formatArabicDate,
  getShiftLabel,
} from '../utils/attendanceLogic';

interface EmployeeRatingCardProps {
  userId: string;
  evaluations: DailyEvaluation[];
}

function getRatingTierLabel(avg: number): {
  label: string;
  classes: string;
} {
  if (avg >= 4.5) {
    return {
      label: 'أداء متميز',
      classes:
        'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    };
  }
  if (avg >= 3.8) {
    return {
      label: 'أداء جيد جداً',
      classes:
        'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
    };
  }
  if (avg >= 3.0) {
    return {
      label: 'أداء جيد',
      classes:
        'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
    };
  }
  return {
    label: 'يحتاج إلى تحسين',
    classes:
      'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
  };
}

export function EmployeeRatingCard({
  userId,
  evaluations,
}: EmployeeRatingCardProps) {
  const stats = calculateEmployeeRatingStats(evaluations, userId);
  const roundedStars =
    stats.averageRating !== null ? Math.round(stats.averageRating) : 0;
  const tier =
    stats.averageRating !== null
      ? getRatingTierLabel(stats.averageRating)
      : null;

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Award
            className="w-4 h-4 text-amber-500"
            aria-hidden="true"
          />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            متوسط تقييمات الأداء اليومي
          </h2>
        </div>
        {tier && (
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${tier.classes}`}
          >
            {tier.label}
          </span>
        )}
      </div>

      <div className="p-6 space-y-5">
        {stats.count === 0 || stats.averageRating === null ? (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-5 text-center space-y-1.5">
            <Star
              className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              لا توجد تقييمات يومية مسجلة حتى الآن
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              سيظهر هنا متوسط نجومك وملاحظات المدير بعد تقييم أدائك عند نهاية الورديات.
            </p>
          </div>
        ) : (
          <>
            {/* Average Summary Banner */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 flex flex-col items-center justify-center shrink-0">
                  <span className="text-xl font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300 leading-none">
                    {stats.averageRating}
                  </span>
                  <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-0.5">
                    من 5
                  </span>
                </div>

                <div>
                  <div
                    className="flex items-center gap-1"
                    aria-label={`متوسط التقييم ${stats.averageRating} من 5`}
                  >
                    {[1, 2, 3, 4, 5].map((starVal) => (
                      <Star
                        key={starVal}
                        className={`w-4 h-4 ${
                          starVal <= roundedStars
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 tabular-nums">
                    متوسط مبني على{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {stats.count}
                    </strong>{' '}
                    {stats.count === 1 ? 'تقييم يومي' : 'تقييمات يومية'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs tabular-nums border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-200 dark:border-slate-700">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">
                    تقييمات 5 نجوم
                  </div>
                  <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                    {stats.fiveStarCount}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">
                    آخر تقييم
                  </div>
                  <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                    {stats.latestEvaluation
                      ? `${stats.latestEvaluation.rating} / 5`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Evaluations & Quick Notes */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300">
                أحدث التقييمات وملاحظات المدير
              </h3>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {stats.evaluations.slice(0, 5).map((ev) => (
                  <li
                    key={ev.id}
                    className="p-3.5 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatArabicDate(ev.date)}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {getShiftLabel(ev.shift)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1" aria-label={`${ev.rating} من 5 نجوم`}>
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <Star
                            key={starVal}
                            className={`w-3.5 h-3.5 ${
                              starVal <= ev.rating
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-200 dark:text-slate-700'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                    </div>

                    {ev.note ? (
                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5 leading-relaxed">
                        <MessageSquare
                          className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{ev.note}</span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">
                        تقييم بالنجوم بدون ملاحظة إضافية.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
