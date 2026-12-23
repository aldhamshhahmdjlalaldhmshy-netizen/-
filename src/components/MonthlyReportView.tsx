import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, FileText } from 'lucide-react';
import { AttendanceRecord, ShiftType, SystemSettings, User } from '../types/attendance';
import {
  buildMonthlyDailyDistribution,
  buildMonthlyEmployeeSummaries,
  exportMonthlyReportToCsv,
  formatWorkedHoursArabic,
  getLocalDateString,
  getShiftLabel,
} from '../utils/attendanceLogic';

interface MonthlyReportViewProps {
  users: User[];
  records: AttendanceRecord[];
  settings: SystemSettings;
  isDark: boolean;
  onOpenEmployeePdf?: (userId: string, yearMonth: string) => void;
}

const STATUS_COLORS = {
  onTime: '#10B981',     // Emerald
  late: '#F59E0B',       // Amber
  earlyLeave: '#FB923C', // Orange
  absent: '#F43F5E',     // Rose
} as const;

export function MonthlyReportView({
  users,
  records,
  settings,
  isDark,
  onOpenEmployeePdf,
}: MonthlyReportViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getLocalDateString().slice(0, 7)
  );
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftType>('all');
  const [chartMode, setChartMode] = useState<'daily' | 'totals'>('daily');

  const allSummaries = useMemo(
    () => buildMonthlyEmployeeSummaries(users, records, selectedMonth, settings),
    [users, records, selectedMonth, settings]
  );

  const filteredSummaries = useMemo(
    () =>
      allSummaries.filter(
        (s) => shiftFilter === 'all' || s.shift === shiftFilter
      ),
    [allSummaries, shiftFilter]
  );

  const dailyDistribution = useMemo(
    () =>
      buildMonthlyDailyDistribution(
        users,
        records,
        selectedMonth,
        settings,
        shiftFilter
      ),
    [users, records, selectedMonth, settings, shiftFilter]
  );

  const aggregateStats = useMemo(() => {
    const totalWorkedMinutes = filteredSummaries.reduce(
      (sum, s) => sum + s.totalWorkedMinutes,
      0
    );
    const totalOnTime = filteredSummaries.reduce((sum, s) => sum + s.onTimeCount, 0);
    const totalLate = filteredSummaries.reduce((sum, s) => sum + s.lateCount, 0);
    const totalEarlyLeave = filteredSummaries.reduce(
      (sum, s) => sum + s.earlyLeaveCount,
      0
    );
    const totalAbsent = filteredSummaries.reduce((sum, s) => sum + s.absentCount, 0);

    const totalEvents = totalOnTime + totalLate + totalEarlyLeave + totalAbsent;
    const adherenceRate =
      totalEvents > 0 ? Math.round((totalOnTime / totalEvents) * 100) : 0;
    const avgMinutesPerEmployee =
      filteredSummaries.length > 0
        ? Math.round(totalWorkedMinutes / filteredSummaries.length)
        : 0;

    return {
      totalWorkedMinutes,
      avgMinutesPerEmployee,
      adherenceRate,
      totalLate,
      totalEarlyLeave,
      totalAbsent,
      totalOnTime,
      totalEvents,
    };
  }, [filteredSummaries]);

  const pieData = useMemo(
    () =>
      [
        { name: 'في الوقت المحدد', value: aggregateStats.totalOnTime, color: STATUS_COLORS.onTime },
        { name: 'متأخر', value: aggregateStats.totalLate, color: STATUS_COLORS.late },
        { name: 'انصراف مبكر', value: aggregateStats.totalEarlyLeave, color: STATUS_COLORS.earlyLeave },
        { name: 'غائب', value: aggregateStats.totalAbsent, color: STATUS_COLORS.absent },
      ].filter((item) => item.value > 0),
    [aggregateStats]
  );

  const employeeHoursChartData = useMemo(
    () =>
      filteredSummaries.map((s) => ({
        name: s.userName.split(' ').slice(0, 2).join(' '),
        fullName: s.userName,
        hours: s.totalWorkedHoursDecimal,
        formatted: formatWorkedHoursArabic(s.totalWorkedMinutes),
      })),
    [filteredSummaries]
  );

  const handleExportMonthlyCsv = () => {
    const filename = `التقرير-الشهري-لساعات-العمل-${selectedMonth}.csv`;
    exportMonthlyReportToCsv(filteredSummaries, selectedMonth, filename);
  };

  const monthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return selectedMonth;
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
      year: 'numeric',
      month: 'long',
    }).format(new Date(y, m - 1, 1));
  }, [selectedMonth]);

  return (
    <div className="space-y-6">
      {/* Report Controls Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              التقرير الشهري لمجموع ساعات العمل وتوزيع الحضور
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              ملخص ساعات الدوام الفعلية لكل موظف وتوزيع حالات الانضباط خلال شهر{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">{monthLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Calendar
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="اختيار الشهر"
                className="h-10 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>

            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value as 'all' | ShiftType)}
              aria-label="تصفية التقرير حسب الوردية"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            >
              <option value="all">جميع الورديات</option>
              <option value="morning">الوردية الصباحية</option>
              <option value="evening">الوردية المسائية</option>
            </select>

            <button
              type="button"
              onClick={handleExportMonthlyCsv}
              disabled={filteredSummaries.length === 0}
              className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>تصدير التقرير الشهري CSV</span>
            </button>
          </div>
        </div>
      </section>

      {/* Monthly KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">إجمالي ساعات عمل الفريق</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatWorkedHoursArabic(aggregateStats.totalWorkedMinutes)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">متوسط الساعات للموظف</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatWorkedHoursArabic(aggregateStats.avgMinutesPerEmployee)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">نسبة الالتزام بالموعد</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {aggregateStats.adherenceRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">حالات التأخير والغياب</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
            {aggregateStats.totalLate + aggregateStats.totalAbsent}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Chart 1: Monthly Attendance Distribution (7 cols) */}
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">توزيع الحضور خلال الشهر</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                مقارنة حالات الانضباط (في الموعد، متأخر، انصراف مبكر، غائب)
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setChartMode('daily')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  chartMode === 'daily'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                التوزيع اليومي
              </button>
              <button
                type="button"
                onClick={() => setChartMode('totals')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  chartMode === 'totals'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                النسب الإجمالية
              </button>
            </div>
          </div>

          {dailyDistribution.length === 0 || aggregateStats.totalEvents === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              لا توجد بيانات حضور مسجلة في هذا الشهر لعرض الرسم البياني.
            </div>
          ) : chartMode === 'daily' ? (
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyDistribution}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#334155' : '#E2E8F0'} />
                  <XAxis
                    dataKey="dayLabel"
                    tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#475569' }}
                    axisLine={{ stroke: isDark ? '#475569' : '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div
                          dir="rtl"
                          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-md text-xs space-y-1.5"
                        >
                          <div className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                            تاريخ: {label}
                          </div>
                          {payload.map((entry) => (
                            <div
                              key={String(entry.dataKey)}
                              className="flex items-center justify-between gap-4"
                            >
                              <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                <span
                                  className="w-2.5 h-2.5 rounded-xs inline-block"
                                  style={{ backgroundColor: entry.color }}
                                />
                                {entry.name}
                              </span>
                              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                                {entry.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                    formatter={(value) => <span className="text-slate-700 dark:text-slate-300 mx-1">{value}</span>}
                  />
                  <Bar
                    dataKey="onTime"
                    name="في الوقت المحدد"
                    stackId="a"
                    fill={STATUS_COLORS.onTime}
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="late"
                    name="متأخر"
                    stackId="a"
                    fill={STATUS_COLORS.late}
                  />
                  <Bar
                    dataKey="earlyLeave"
                    name="انصراف مبكر"
                    stackId="a"
                    fill={STATUS_COLORS.earlyLeave}
                  />
                  <Bar
                    dataKey="absent"
                    name="غائب"
                    stackId="a"
                    fill={STATUS_COLORS.absent}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={96}
                    paddingAngle={3}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0];
                      return (
                        <div
                          dir="rtl"
                          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 shadow-md text-xs flex items-center gap-3"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{item.name}</span>
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {item.value} حالة
                          </span>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px' }}
                    formatter={(value) => <span className="text-slate-700 dark:text-slate-300 mx-1">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Chart 2: Total Working Hours by Employee (5 cols) */}
        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">مجموع ساعات العمل لكل موظف</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              إجمالي الساعات المسجلة بين بصمتي الحضور والانصراف
            </p>
          </div>

          {employeeHoursChartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400 dark:text-slate-500">
              لا يوجد موظفون مطابقون للتصفية الحالية.
            </div>
          ) : (
            <div className="h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={employeeHoursChartData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#334155' : '#E2E8F0'} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#475569' }}
                    axisLine={{ stroke: isDark ? '#475569' : '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: isDark ? '#94A3B8' : '#475569' }}
                    axisLine={false}
                    tickLine={false}
                    unit="h"
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const data = payload[0].payload as {
                        fullName: string;
                        formatted: string;
                        hours: number;
                      };
                      return (
                        <div
                          dir="rtl"
                          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-md text-xs space-y-1"
                        >
                          <div className="font-bold text-slate-900 dark:text-slate-100">{data.fullName}</div>
                          <div className="text-slate-600 dark:text-slate-300">
                            مجموع ساعات العمل:{' '}
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {data.formatted}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="hours"
                    name="ساعات العمل"
                    fill={isDark ? '#38BDF8' : '#0F172A'}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Monthly Employee Working Hours Summary Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            جدول ملخص ساعات العمل الشهري للموظفين
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredSummaries.length} موظف
          </span>
        </div>

        {filteredSummaries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            لا توجد بيانات موظفين مطابقة للفلتر المحدد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 whitespace-nowrap">الموظف والبريد</th>
                  <th className="py-3 px-4 whitespace-nowrap">الوردية</th>
                  <th className="py-3 px-4 whitespace-nowrap">أيام الحضور</th>
                  <th className="py-3 px-4 whitespace-nowrap">في الموعد</th>
                  <th className="py-3 px-4 whitespace-nowrap">تأخير</th>
                  <th className="py-3 px-4 whitespace-nowrap">انصراف مبكر</th>
                  <th className="py-3 px-4 whitespace-nowrap">غياب</th>
                  <th className="py-3 px-4 whitespace-nowrap">دقائق التأخير</th>
                  <th className="py-3 px-4 whitespace-nowrap">مجموع ساعات العمل</th>
                  {onOpenEmployeePdf && (
                    <th className="py-3 px-4 whitespace-nowrap">تقرير الأداء</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredSummaries.map((row) => (
                  <tr key={row.userId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{row.userName}</div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5" dir="ltr">
                        {row.userEmail}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {getShiftLabel(row.shift)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {row.presentDays}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.onTimeCount}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {row.lateCount}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {row.earlyLeaveCount}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400">
                      {row.absentCount}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.totalLateMinutes > 0 ? `${row.totalLateMinutes} د` : '0 د'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {formatWorkedHoursArabic(row.totalWorkedMinutes)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mr-1.5">
                        ({row.totalWorkedHoursDecimal} س)
                      </span>
                    </td>
                    {onOpenEmployeePdf && (
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenEmployeePdf(row.userId, selectedMonth)}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>PDF</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
