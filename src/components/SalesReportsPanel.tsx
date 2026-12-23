import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Archive,
  BarChart3,
  Calendar,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { buildSaleOrderItemFromProduct } from '../data/pharmacyDefaults';
import { CompletedSaleOrder, PharmacyProduct } from '../types/pharmacy';
import {
  TopRequestedProductStat,
  analyzeMonthlySales,
  formatMonthKeyLabel,
  getAvailableReportMonths,
  getMonthKeyFromTimestamp,
} from '../utils/salesAnalytics';
import {
  SalesArchiveLogEntry,
  appendSalesArchiveLog,
  exportArchivedOrdersToCsv,
  formatIsoDateLocal,
  loadSalesArchiveLogs,
  partitionOrdersForArchive,
} from '../utils/salesArchive';

interface SalesReportsPanelProps {
  products: PharmacyProduct[];
  completedOrders: CompletedSaleOrder[];
  pharmacyName?: string;
  canManageProducts: boolean;
  canExportData?: boolean;
  onRecordCompletedOrder: (
    order: CompletedSaleOrder,
    deductInventory?: boolean
  ) => void;
  onDeleteCompletedOrder: (orderId: string) => void;
  onArchiveOldOrders?: (
    remainingOrders: CompletedSaleOrder[],
    summary: {
      archivedCount: number;
      filename: string;
      monthsAgo: number;
      purgedFromDb: boolean;
    }
  ) => void;
  onResetSampleOrders: () => void;
}

interface TopProductTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TopRequestedProductStat }>;
}

function TopProductChartTooltip({ active, payload }: TopProductTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-right space-y-1 max-w-[260px]"
    >
      <p className="font-display text-xs font-bold text-slate-900 leading-snug">
        {item.fullName}
      </p>
      <p className="text-[11px] text-slate-500">{item.category}</p>
      <div className="pt-1 border-t border-slate-100 space-y-0.5 text-xs tabular-nums">
        <p className="text-slate-700">
          الكمية المطلوبة:{' '}
          <strong className="text-teal-800">
            {item.quantity.toLocaleString('ar-EG')} وحدة
          </strong>
        </p>
        <p className="text-slate-700">
          عدد الطلبات:{' '}
          <strong>{item.ordersCount.toLocaleString('ar-EG')} طلب</strong>
        </p>
        <p className="text-slate-700">
          إجمالي المبيعات:{' '}
          <strong>
            {item.revenue.toLocaleString('ar-EG')} {item.currency}
          </strong>
        </p>
        <p className="text-teal-800">
          صافي الربح:{' '}
          <strong>
            {item.profit.toLocaleString('ar-EG')} {item.currency}
          </strong>
        </p>
      </div>
    </div>
  );
}

interface ProfitSeriesTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    dataKey?: string;
    payload?: {
      dayNumber: number;
      dailyRevenue: number;
      dailyProfit: number;
      actualCumulativeProfit: number | null;
      projectedCumulativeProfit: number | null;
    };
  }>;
  currency: string;
}

function ProfitProjectionTooltip({
  active,
  payload,
  currency,
}: ProfitSeriesTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const point = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-right space-y-1 min-w-[200px]"
    >
      <p className="font-display text-xs font-bold text-slate-900">
        اليوم {point.dayNumber.toLocaleString('ar-EG')} من الشهر
      </p>
      <div className="pt-1 border-t border-slate-100 space-y-1 text-xs tabular-nums">
        {point.dailyRevenue > 0 && (
          <p className="text-slate-600">
            مبيعات اليوم:{' '}
            <strong className="text-slate-900">
              {point.dailyRevenue.toLocaleString('ar-EG')} {currency}
            </strong>
          </p>
        )}
        {point.dailyProfit > 0 && (
          <p className="text-slate-600">
            ربح اليوم:{' '}
            <strong className="text-teal-800">
              {point.dailyProfit.toLocaleString('ar-EG')} {currency}
            </strong>
          </p>
        )}
        {point.actualCumulativeProfit !== null && (
          <p className="text-teal-800">
            الربح التراكمي الفعلي:{' '}
            <strong>
              {point.actualCumulativeProfit.toLocaleString('ar-EG')} {currency}
            </strong>
          </p>
        )}
        {point.projectedCumulativeProfit !== null && (
          <p className="text-amber-800">
            الربح المتوقع:{' '}
            <strong>
              {point.projectedCumulativeProfit.toLocaleString('ar-EG')} {currency}
            </strong>
          </p>
        )}
      </div>
    </div>
  );
}

export function SalesReportsPanel({
  products,
  completedOrders,
  pharmacyName,
  canManageProducts,
  canExportData = true,
  onRecordCompletedOrder,
  onDeleteCompletedOrder,
  onArchiveOldOrders,
  onResetSampleOrders,
}: SalesReportsPanelProps) {
  const availableMonths = useMemo(
    () => getAvailableReportMonths(completedOrders),
    [completedOrders]
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => availableMonths[0] || getMonthKeyFromTimestamp(Date.now())
  );
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [isArchivePanelOpen, setIsArchivePanelOpen] = useState(false);
  const [archiveMonths, setArchiveMonths] = useState<number>(6);
  const [confirmPurgeArchive, setConfirmPurgeArchive] = useState(false);
  const [archiveFeedback, setArchiveFeedback] = useState('');
  const [archiveError, setArchiveError] = useState('');
  const [archiveLogs, setArchiveLogs] = useState<SalesArchiveLogEntry[]>(() =>
    loadSalesArchiveLogs()
  );

  const [selectedProductId, setSelectedProductId] = useState(
    () => products[0]?.id || ''
  );
  const [orderQuantity, setOrderQuantity] = useState('1');
  const [customerName, setCustomerName] = useState('');
  const [orderDate, setOrderDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [deductInventory, setDeductInventory] = useState(true);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (availableMonths.length > 0 && !availableMonths.includes(selectedMonth)) {
      setSelectedMonth(availableMonths[0]);
    }
  }, [availableMonths, selectedMonth]);

  const report = useMemo(
    () => analyzeMonthlySales(completedOrders, products, selectedMonth),
    [completedOrders, products, selectedMonth]
  );

  const archivePreview = useMemo(
    () => partitionOrdersForArchive(completedOrders, archiveMonths),
    [completedOrders, archiveMonths]
  );

  const sixMonthEligibleCount = useMemo(
    () => partitionOrdersForArchive(completedOrders, 6).summary.ordersCount,
    [completedOrders]
  );

  const handleCreateCompletedOrder = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const targetProduct = products.find((p) => p.id === selectedProductId);
    if (!targetProduct) {
      setFormError('يرجى اختيار منتج من قائمة الصيدلية.');
      return;
    }

    const qty = Number(orderQuantity);
    if (!Number.isInteger(qty) || qty < 1) {
      setFormError('يرجى إدخال كمية صحيحة لا تقل عن 1.');
      return;
    }

    const parsedDate = orderDate ? new Date(`${orderDate}T12:00:00`) : new Date();
    const timestamp = Number.isNaN(parsedDate.getTime())
      ? Date.now()
      : parsedDate.getTime();
    const ymCode = getMonthKeyFromTimestamp(timestamp).replace('-', '');

    const newOrder: CompletedSaleOrder = {
      id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: `ORD-${ymCode}-${String(Date.now()).slice(-4)}`,
      customerName: customerName.trim() || 'عميل مباشر',
      source: 'direct',
      status: 'completed',
      createdAt: timestamp,
      items: [buildSaleOrderItemFromProduct(targetProduct, qty)],
    };

    onRecordCompletedOrder(newOrder, deductInventory);
    setSelectedMonth(getMonthKeyFromTimestamp(timestamp));
    setCustomerName('');
    setOrderQuantity('1');
    setIsAddFormOpen(false);
  };

  const sourceLabelMap: Record<CompletedSaleOrder['source'], string> = {
    proforma: 'فاتورة مبدئية',
    inquiry: 'طلب عبر الاستفسار',
    direct: 'مبيع مباشر',
  };

  const handleExecuteArchive = (purgeFromDb: boolean) => {
    setArchiveError('');
    setArchiveFeedback('');

    if (!canExportData) {
      setArchiveError('ليس لديك صلاحية «تصدير البيانات» على هذا الحساب لتنزيل ملف الأرشيف.');
      return;
    }

    if (purgeFromDb && !canManageProducts) {
      setArchiveError('يتطلب تفريغ السجلات من قاعدة البيانات صلاحية «إدارة الأصناف والمخزون».');
      return;
    }

    if (archivePreview.archivableOrders.length === 0) {
      setArchiveError(`لا توجد طلبات مكتملة مر عليها أكثر من ${archiveMonths} أشهر حاليًا.`);
      return;
    }

    const csvRes = exportArchivedOrdersToCsv(
      archivePreview.archivableOrders,
      archiveMonths,
      pharmacyName
    );
    if (!csvRes.ok) {
      setArchiveError('تعذر إنشاء ملف CSV للأرشيف.');
      return;
    }

    const logEntry: SalesArchiveLogEntry = {
      id: `arch-${Date.now()}`,
      archivedAt: new Date().toISOString(),
      cutoffMonths: archiveMonths,
      cutoffIsoDate: archivePreview.cutoffIsoDate,
      ordersCount: archivePreview.summary.ordersCount,
      unitsCount: archivePreview.summary.unitsCount,
      totalRevenue: archivePreview.summary.totalRevenue,
      totalProfit: archivePreview.summary.totalProfit,
      filename: csvRes.filename,
      purgedFromDatabase: purgeFromDb,
    };

    const nextLogs = appendSalesArchiveLog(logEntry);
    setArchiveLogs(nextLogs);
    setConfirmPurgeArchive(false);

    if (purgeFromDb && onArchiveOldOrders) {
      onArchiveOldOrders(archivePreview.remainingOrders, {
        archivedCount: archivePreview.summary.ordersCount,
        filename: csvRes.filename,
        monthsAgo: archiveMonths,
        purgedFromDb: true,
      });
      setArchiveFeedback(
        `تمت أرشفة ${archivePreview.summary.ordersCount} طلب قديم في ملف (${csvRes.filename}) وتفريغها من قاعدة البيانات الرئيسية.`
      );
    } else {
      onArchiveOldOrders?.(completedOrders, {
        archivedCount: archivePreview.summary.ordersCount,
        filename: csvRes.filename,
        monthsAgo: archiveMonths,
        purgedFromDb: false,
      });
      setArchiveFeedback(
        `تم تنزيل أرشيف CSV (${archivePreview.summary.ordersCount} طلب) مع الإبقاء على السجلات الحالية.`
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Report Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 bg-slate-50 border border-slate-200 rounded-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900">
              تقارير المبيعات وتحليل الأرباح الشهرية
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            تحليل الطلبات المكتملة، الأصناف الأكثر طلبًا، وتوقعات صافي الربح حتى نهاية شهر{' '}
            <strong className="text-slate-900">{report.monthLabel}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 min-h-[42px]">
            <Calendar className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            <label htmlFor="sales-report-month" className="sr-only">
              شهر التقرير
            </label>
            <select
              id="sales-report-month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="text-xs sm:text-sm font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            >
              {availableMonths.map((monthKey) => (
                <option key={monthKey} value={monthKey}>
                  {formatMonthKeyLabel(monthKey)}
                </option>
              ))}
            </select>
          </div>

          {canManageProducts && products.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!selectedProductId && products[0]) {
                  setSelectedProductId(products[0].id);
                }
                setIsAddFormOpen((prev) => !prev);
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تسجيل طلب مكتمل</span>
            </button>
          )}

          {canManageProducts && (
            <button
              type="button"
              onClick={() => {
                setIsArchivePanelOpen((prev) => !prev);
                setConfirmPurgeArchive(false);
                setArchiveError('');
                setArchiveFeedback('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 border text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                isArchivePanelOpen || sixMonthEligibleCount > 0
                  ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
              }`}
            >
              <Archive className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                أرشفة القديمة
                {sixMonthEligibleCount > 0
                  ? ` (${sixMonthEligibleCount.toLocaleString('ar-EG')})`
                  : ''}
              </span>
            </button>
          )}

          {canManageProducts && (
            <button
              type="button"
              onClick={onResetSampleOrders}
              title="استعادة بيانات الطلبات المكتملة النموذجية"
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
              <span>تحديث عينة الشهر</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Archive Old Orders (CSV Export + Database Purge) */}
      {isArchivePanelOpen && (
        <div className="p-5 bg-white border border-amber-200 rounded-2xl space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Archive className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <h4 className="font-display text-base font-bold text-slate-900">
                  أرشفة الطلبات المكتملة القديمة (CSV) وتفريغ قاعدة البيانات
                </h4>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                تصدير الطلبات المكتملة التي تجاوزت المدة المحددة إلى ملف CSV مستقل ثم إزالتها من التخزين النشط للحفاظ على سرعة الأداء.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsArchivePanelOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              إغلاق
            </button>
          </div>

          {archiveError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium"
            >
              {archiveError}
            </div>
          )}

          {archiveFeedback && (
            <div
              role="status"
              className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{archiveFeedback}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <label
                htmlFor="archive-cutoff-months"
                className="block text-xs font-semibold text-slate-700"
              >
                عمر الطلبات المؤهلة للأرشفة
              </label>
              <select
                id="archive-cutoff-months"
                value={archiveMonths}
                onChange={(e) => {
                  setArchiveMonths(Number(e.target.value));
                  setConfirmPurgeArchive(false);
                }}
                className="w-full min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value={3}>أقدم من 3 أشهر</option>
                <option value={6}>أقدم من 6 أشهر (موصى به)</option>
                <option value={12}>أقدم من 12 شهرًا</option>
              </select>
              <p className="text-[11px] text-slate-500 tabular-nums">
                تاريخ القطع: قبل {archivePreview.cutoffIsoDate}
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 tabular-nums">
              <p className="text-xs font-semibold text-slate-500">طلبات جاهزة للأرشفة</p>
              <p className="font-display text-xl font-bold text-slate-900">
                {archivePreview.summary.ordersCount.toLocaleString('ar-EG')} طلب
              </p>
              <p className="text-[11px] text-slate-500">
                إجمالي الوحدات: {archivePreview.summary.unitsCount.toLocaleString('ar-EG')} · المتبقي:{' '}
                {archivePreview.remainingOrders.length.toLocaleString('ar-EG')}
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 tabular-nums">
              <p className="text-xs font-semibold text-slate-500">قيمة السجلات المؤرشفة</p>
              <p className="font-display text-xl font-bold text-teal-800">
                {archivePreview.summary.totalRevenue.toLocaleString('ar-EG')} ر.ي
              </p>
              <p className="text-[11px] text-slate-500">
                صافي ربح السجلات: {archivePreview.summary.totalProfit.toLocaleString('ar-EG')} ر.ي
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 tabular-nums">
              <p className="text-xs font-semibold text-slate-500">التوفير المتوقع في القاعدة</p>
              <p className="font-display text-xl font-bold text-amber-800">
                {(archivePreview.summary.estimatedBytesFreed / 1024).toFixed(1)} ك.ب
              </p>
              <p className="text-[11px] text-slate-500">
                ملف CSV مستقل متوافق مع Excel
              </p>
            </div>
          </div>

          {archivePreview.archivableOrders.length === 0 ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-600">
              لا توجد طلبات مكتملة أقدم من {archiveMonths} أشهر (قبل{' '}
              <span className="font-mono">{archivePreview.cutoffIsoDate}</span>) في قاعدة البيانات حاليًا.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>معاينة الطلبات التي سيتم أرشفتها وتفريغها</span>
                  <span className="text-slate-500 tabular-nums">
                    عرض {Math.min(5, archivePreview.archivableOrders.length)} من أصل{' '}
                    {archivePreview.archivableOrders.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {archivePreview.archivableOrders.slice(0, 5).map((ord) => {
                    const ordRev = ord.items.reduce(
                      (sum, item) => sum + item.unitPrice * item.quantity,
                      0
                    );
                    return (
                      <div
                        key={ord.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-800">
                            {ord.orderNumber}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 tabular-nums">
                            {formatIsoDateLocal(ord.createdAt)}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-800">
                            {ord.customerName || 'عميل الصيدلية'}
                          </span>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {Math.round(ordRev).toLocaleString('ar-EG')}{' '}
                          {ord.items[0]?.currency || 'ر.ي'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {!canExportData && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                  صلاحية «تصدير البيانات» مقيدة لهذا الحساب الفرعي — لا يمكن تنزيل ملف الأرشيف.
                </div>
              )}

              {confirmPurgeArchive ? (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-semibold text-rose-900">
                    سيتم تنزيل ملف CSV يحتوي على {archivePreview.summary.ordersCount} طلب قديم ثم تفريغها نهائيًا من قاعدة البيانات الرئيسية. هل تريد المتابعة؟
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExecuteArchive(true)}
                      className="min-h-[40px] px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      تأكيد الأرشفة والتفريغ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPurgeArchive(false)}
                      className="min-h-[40px] px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={!canExportData}
                    onClick={() => handleExecuteArchive(false)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Download className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>تنزيل CSV فقط (مع الإبقاء)</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canExportData || !canManageProducts}
                    onClick={() => setConfirmPurgeArchive(true)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Archive className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>تصدير CSV وتفريغ من القاعدة</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {archiveLogs.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <p className="text-xs font-semibold text-slate-600">سجل الأرشيفات السابقة:</p>
              <div className="space-y-1 text-xs text-slate-500">
                {archiveLogs.slice(0, 3).map((entry) => (
                  <p key={entry.id} className="tabular-nums">
                    • {new Date(entry.archivedAt).toLocaleDateString('ar-EG')} — أرشفة{' '}
                    <strong className="text-slate-700">{entry.ordersCount} طلب</strong> (أقدم من{' '}
                    {entry.cutoffMonths} أشهر) في{' '}
                    <span className="font-mono text-slate-700">{entry.filename}</span>{' '}
                    {entry.purgedFromDatabase ? '(تم التفريغ من القاعدة)' : '(نسخة CSV فقط)'}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inline Record Completed Sale Form */}
      {isAddFormOpen && canManageProducts && (
        <form
          onSubmit={handleCreateCompletedOrder}
          className="p-5 bg-white border border-teal-200 rounded-2xl space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-base font-bold text-slate-900">
              تسجيل طلب مكتمل جديد في المبيعات
            </h4>
            <button
              type="button"
              onClick={() => setIsAddFormOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              إغلاق
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="sale-product-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                الصنف المباع <span className="text-rose-600">*</span>
              </label>
              <select
                id="sale-product-select"
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sale-quantity-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                الكمية المباعة <span className="text-rose-600">*</span>
              </label>
              <input
                id="sale-quantity-input"
                type="number"
                min={1}
                step={1}
                dir="ltr"
                value={orderQuantity}
                onChange={(e) => setOrderQuantity(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="sale-customer-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                اسم العميل <span className="font-normal text-slate-400">(اختياري)</span>
              </label>
              <input
                id="sale-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="مثال: عميل الصيدلية"
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="sale-date-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                تاريخ الطلب
              </label>
              <input
                id="sale-date-input"
                type="date"
                dir="ltr"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={deductInventory}
                onChange={(e) => setDeductInventory(e.target.checked)}
                className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
              />
              <span>خصم الكمية المباعة تلقائيًا من المخزون المتوفر</span>
            </label>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>حفظ وإدراج في التقرير</span>
            </button>
          </div>
        </form>
      )}

      {/* 4 KPI Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>الطلبات المكتملة</span>
            <ShoppingBag className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
            {report.totalOrders.toLocaleString('ar-EG')} طلب
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            إجمالي الوحدات المباعة: {report.totalUnits.toLocaleString('ar-EG')} وحدة
          </p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-1.5">
          <p className="text-xs font-semibold text-slate-500">إجمالي المبيعات المحققة</p>
          <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
            {report.totalRevenue.toLocaleString('ar-EG')} {report.primaryCurrency}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {report.isCurrentMonth
              ? `الإيراد المتوقع للشهر: ${report.projectedMonthlyRevenue.toLocaleString('ar-EG')} ${report.primaryCurrency}`
              : 'إيراد مكتمل لنهاية الشهر'}
          </p>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-1.5">
          <p className="text-xs font-semibold text-slate-500">صافي الربح المحقق</p>
          <p className="font-display text-2xl font-bold text-teal-700 tabular-nums">
            {report.totalProfit.toLocaleString('ar-EG')} {report.primaryCurrency}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            متوسط هامش الربح: {report.profitMarginPercent.toLocaleString('ar-EG')}٪
          </p>
        </div>

        <div className="p-5 bg-amber-50/40 border border-amber-200 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span>الأرباح المتوقعة خلال الشهر</span>
            <TrendingUp className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-bold text-amber-900 tabular-nums">
            {report.projectedMonthlyProfit.toLocaleString('ar-EG')} {report.primaryCurrency}
          </p>
          <p className="text-xs text-amber-800 tabular-nums">
            المعدل اليومي: {report.dailyAverageProfit.toLocaleString('ar-EG')}{' '}
            {report.primaryCurrency} / يوم
            {report.isCurrentMonth
              ? ` · متبقي ${report.remainingDays.toLocaleString('ar-EG')} يوم`
              : ''}
          </p>
        </div>
      </div>

      {/* Charts Grid (Recharts) */}
      {report.monthOrders.length === 0 ? (
        <div className="py-12 px-6 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
          <p className="font-display text-base font-bold text-slate-900">
            لا توجد طلبات مكتملة مسجلة في {report.monthLabel}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
            عند إتمام الطلبات من نافذة الفاتورة المبدئية أو تسجيل طلب مكتمل من الأعلى، ستظهر الرسوم البيانية للأصناف الأكثر طلبًا وتوقعات الأرباح هنا مباشرة.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Chart 1: Most Requested Products */}
          <div className="p-5 bg-white border border-slate-200 rounded-2xl space-y-4">
            <div className="space-y-1">
              <h4 className="font-display text-base font-bold text-slate-900">
                المنتجات الأكثر طلبًا (حسب عدد الوحدات المباعة)
              </h4>
              <p className="text-xs text-slate-500">
                ترتيب أعلى الأصناف طلبًا خلال {report.monthLabel}
              </p>
            </div>

            <div dir="ltr" className="w-full min-w-0 h-[300px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260}>
                <BarChart
                  data={report.topProducts}
                  margin={{ top: 10, right: 16, left: 4, bottom: 24 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortName"
                    tick={{ fill: '#475569', fontSize: 11 }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#475569', fontSize: 11 }}
                  />
                  <Tooltip content={<TopProductChartTooltip />} />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '4px' }}
                    formatter={(value) =>
                      value === 'quantity' ? 'الكمية المطلوبة (وحدة)' : value
                    }
                  />
                  <Bar
                    dataKey="quantity"
                    name="quantity"
                    fill="#0f766e"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Actual vs Projected Monthly Profit */}
          <div className="p-5 bg-white border border-slate-200 rounded-2xl space-y-4">
            <div className="space-y-1">
              <h4 className="font-display text-base font-bold text-slate-900">
                الأرباح المحققة والأرباح المتوقعة خلال الشهر
              </h4>
              <p className="text-xs text-slate-500">
                تراكم الأرباح الفعلية من الطلبات المكتملة ومسار التوقع لنهاية الشهر ({report.primaryCurrency})
              </p>
            </div>

            <div dir="ltr" className="w-full min-w-0 h-[300px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260}>
                <ComposedChart
                  data={report.dailySeries}
                  margin={{ top: 10, right: 16, left: 8, bottom: 12 }}
                >
                  <defs>
                    <linearGradient id="actualProfitFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="dayLabel"
                    tick={{ fill: '#475569', fontSize: 11 }}
                    minTickGap={14}
                  />
                  <YAxis
                    tick={{ fill: '#475569', fontSize: 11 }}
                    tickFormatter={(val: number) => val.toLocaleString('en-US')}
                  />
                  <Tooltip
                    content={
                      <ProfitProjectionTooltip currency={report.primaryCurrency} />
                    }
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }}
                    formatter={(value) => {
                      if (value === 'actualCumulativeProfit') {
                        return 'الربح التراكمي الفعلي';
                      }
                      if (value === 'projectedCumulativeProfit') {
                        return 'مسار الأرباح المتوقعة';
                      }
                      return value;
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="actualCumulativeProfit"
                    name="actualCumulativeProfit"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#actualProfitFill)"
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="projectedCumulativeProfit"
                    name="projectedCumulativeProfit"
                    stroke="#d97706"
                    strokeWidth={2.25}
                    strokeDasharray="6 4"
                    dot={false}
                    connectNulls={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {report.usesEstimatedCostForSomeItems && (
        <p className="text-xs text-slate-500">
          * ملاحظة المحاسبة: يُحتسب صافي الربح الفعلي من فرق سعر البيع وسعر الشراء المسجل للصنف، وللأصناف التي لم يُحدد لها سعر شراء يُستخدم هامش الربح القياسي (+20%) لتقدير التكلفة.
        </p>
      )}

      {/* Completed Orders Log */}
      {report.monthOrders.length > 0 && (
        <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
            <h4 className="font-display text-base font-bold text-slate-900">
              سجل الطلبات المكتملة ({report.monthOrders.length.toLocaleString('ar-EG')})
            </h4>
            <span className="text-xs text-slate-500">{report.monthLabel}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">رقم الطلب</th>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">العميل / المصدر</th>
                  <th className="py-3 px-4">الأصناف</th>
                  <th className="py-3 px-4">الإيراد</th>
                  <th className="py-3 px-4">صافي الربح</th>
                  {canManageProducts && <th className="py-3 px-4 text-center">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.monthOrders.map((order) => {
                  const orderRevenue = order.items.reduce(
                    (sum, item) => sum + item.unitPrice * item.quantity,
                    0
                  );
                  const orderProfit = order.items.reduce(
                    (sum, item) =>
                      sum + Math.max(0, (item.unitPrice - item.unitCost) * item.quantity),
                    0
                  );
                  const currency = order.items[0]?.currency || 'ر.ي';
                  const itemsSummary = order.items
                    .map((item) => `${item.productName} (×${item.quantity})`)
                    .join('، ');

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                        {new Date(order.createdAt).toLocaleDateString('ar-EG', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">
                          {order.customerName || 'عميل الصيدلية'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {sourceLabelMap[order.source]}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-xs truncate" title={itemsSummary}>
                        {itemsSummary}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {Math.round(orderRevenue).toLocaleString('ar-EG')} {currency}
                      </td>
                      <td className="py-3 px-4 font-bold text-teal-700 tabular-nums whitespace-nowrap">
                        {Math.round(orderProfit).toLocaleString('ar-EG')} {currency}
                      </td>
                      {canManageProducts && (
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {confirmDeleteId === order.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCompletedOrder(order.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded cursor-pointer"
                              >
                                حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(order.id)}
                              aria-label={`حذف الطلب ${order.orderNumber}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
