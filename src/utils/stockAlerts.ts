import { PharmacyProduct, ScheduledAlertRunLog, StockAlertSettings } from '../types/pharmacy';

const SCHEDULED_ALERT_LOGS_KEY = 'pharmacy_scheduled_alert_logs_v1';

export interface LowStockItemSummary {
  product: PharmacyProduct;
  threshold: number;
}

export function getEffectiveMinThreshold(
  product: PharmacyProduct,
  defaultMinThreshold: number
): number {
  if (
    typeof product.minStockThreshold === 'number' &&
    Number.isFinite(product.minStockThreshold) &&
    product.minStockThreshold >= 0
  ) {
    return Math.floor(product.minStockThreshold);
  }
  return Math.max(0, Math.floor(defaultMinThreshold));
}

export function isProductLowStock(
  product: PharmacyProduct,
  defaultMinThreshold: number
): boolean {
  const threshold = getEffectiveMinThreshold(product, defaultMinThreshold);
  const qty = typeof product.quantity === 'number' ? product.quantity : 0;
  return qty <= threshold;
}

export function getLowStockProducts(
  products: PharmacyProduct[],
  defaultMinThreshold: number
): LowStockItemSummary[] {
  const results: LowStockItemSummary[] = [];
  for (const product of products) {
    const threshold = getEffectiveMinThreshold(product, defaultMinThreshold);
    const qty = typeof product.quantity === 'number' ? product.quantity : 0;
    if (qty <= threshold) {
      results.push({ product, threshold });
    }
  }
  results.sort((a, b) => a.product.quantity - b.product.quantity);
  return results;
}

export function getLocalIsoDate(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isProductExpired(
  product: PharmacyProduct,
  referenceDate: Date = new Date()
): boolean {
  const raw = typeof product.expiryDate === 'string' ? product.expiryDate.trim() : '';
  if (!raw) return false;

  const isoMatch = raw.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    // If only YYYY-MM is supplied, treat the last day of that month as expiry boundary
    const day = isoMatch[3]
      ? Number(isoMatch[3])
      : new Date(year, month, 0).getDate();
    const normalized = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return normalized < getLocalIsoDate(referenceDate);
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  return getLocalIsoDate(parsed) < getLocalIsoDate(referenceDate);
}

export function getExpiredProducts(
  products: PharmacyProduct[],
  referenceDate: Date = new Date()
): PharmacyProduct[] {
  return products.filter((product) => isProductExpired(product, referenceDate));
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function triggerBrowserStockNotification(
  lowStockItems: LowStockItemSummary[],
  pharmacyName: string
): boolean {
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  if (lowStockItems.length === 0) return false;

  try {
    const title =
      lowStockItems.length === 1
        ? `تنبيه مخزون منخفض — ${pharmacyName}`
        : `تنبيه: ${lowStockItems.length} أصناف وصلت للحد الأدنى — ${pharmacyName}`;

    const body =
      lowStockItems.length === 1
        ? `${lowStockItems[0].product.name}\nالكمية المتبقية: ${lowStockItems[0].product.quantity} (الحد الأدنى: ${lowStockItems[0].threshold})`
        : lowStockItems
            .slice(0, 4)
            .map(
              (entry) =>
                `• ${entry.product.name} (${entry.product.quantity} / حد: ${entry.threshold})`
            )
            .join('\n') +
          (lowStockItems.length > 4
            ? `\nو ${lowStockItems.length - 4} أصناف أخرى...`
            : '');

    new Notification(title, {
      body,
      dir: 'rtl',
      lang: 'ar',
      tag: 'pharmacy-low-stock-alert',
    });
    return true;
  } catch {
    return false;
  }
}

export function buildStockAlertMailtoUrl(
  toEmail: string,
  lowStockItems: LowStockItemSummary[],
  pharmacyName: string
): string {
  const subject = `تنبيه مخزون منخفض (${lowStockItems.length} صنف) — ${pharmacyName}`;
  const lines = [
    `مرحبًا صيدلي ${pharmacyName}،`,
    '',
    'الأصناف التالية وصلت إلى الحد الأدنى للكمية أو أقل وتحتاج إلى إعادة تزويد:',
    '',
    ...lowStockItems.map(
      ({ product, threshold }, idx) =>
        `${idx + 1}. ${product.name}\n   - الكمية الحالية: ${product.quantity} قطعة\n   - الحد الأدنى للتنبيه: ${threshold} قطعة${
          product.scientificName ? `\n   - الاسم العلمي: ${product.scientificName}` : ''
        }`
    ),
    '',
    'يرجى مراجعة المخزون وتحديث الكميات.',
  ];

  return `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export interface ServerEmailAlertResult {
  ok: boolean;
  sentViaServer: boolean;
  mailtoUrl: string;
  message: string;
}

export async function dispatchEmailStockAlert(
  settings: StockAlertSettings,
  lowStockItems: LowStockItemSummary[],
  pharmacyName: string
): Promise<ServerEmailAlertResult> {
  const email = settings.pharmacistEmail.trim();
  const mailtoUrl = buildStockAlertMailtoUrl(email, lowStockItems, pharmacyName);

  if (!email) {
    return {
      ok: false,
      sentViaServer: false,
      mailtoUrl,
      message: 'يرجى إدخال البريد الإلكتروني للصيدلي أولًا.',
    };
  }

  try {
    const res = await fetch('/api/pharmacy/send-stock-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: email,
        pharmacyName,
        items: lowStockItems.map(({ product, threshold }) => ({
          id: product.id,
          name: product.name,
          scientificName: product.scientificName || '',
          tradeName: product.tradeName || '',
          quantity: product.quantity,
          threshold,
        })),
      }),
    });

    const data = (await res.json()) as {
      sentViaServer?: boolean;
      mailtoUrl?: string;
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        sentViaServer: false,
        mailtoUrl,
        message: data.error || 'تعذر إرسال التنبيه عبر الخادم.',
      };
    }

    return {
      ok: true,
      sentViaServer: Boolean(data.sentViaServer),
      mailtoUrl: data.mailtoUrl || mailtoUrl,
      message: data.message || 'تم تجهيز تنبيه البريد الإلكتروني بنجاح.',
    };
  } catch {
    return {
      ok: true,
      sentViaServer: false,
      mailtoUrl,
      message: 'تم تجهيز رسالة التنبيه لإرسالها عبر تطبيق البريد الإلكتروني لديك.',
    };
  }
}

export function formatTimeArabic12h(hhmm: string): string {
  const match = hhmm.trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? 'م' : 'ص';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hour12).padStart(2, '0')}:${minute} ${period}`;
}

export function getNextScheduledCheckInfo(
  times: string[],
  now: Date = new Date()
): { time: string; isToday: boolean; label: string } | null {
  if (!times || times.length === 0) return null;
  const sorted = [...times].sort();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  for (const t of sorted) {
    const [hh, mm] = t.split(':').map(Number);
    if (Number.isFinite(hh) && Number.isFinite(mm) && hh * 60 + mm > currentMinutes) {
      return {
        time: t,
        isToday: true,
        label: `اليوم الساعة ${formatTimeArabic12h(t)}`,
      };
    }
  }

  return {
    time: sorted[0],
    isToday: false,
    label: `غدًا الساعة ${formatTimeArabic12h(sorted[0])}`,
  };
}

export function findDueScheduledSlotKey(
  settings: StockAlertSettings,
  now: Date = new Date()
): { slotKey: string; scheduledTime: string } | null {
  if (
    !settings.emailAlertsEnabled ||
    settings.emailDeliveryMode === 'instant' ||
    !settings.scheduledCheckTimes ||
    settings.scheduledCheckTimes.length === 0
  ) {
    return null;
  }

  const todayIso = getLocalIsoDate(now);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  for (const slotTime of settings.scheduledCheckTimes) {
    const [hh, mm] = slotTime.split(':').map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;
    const slotMinutes = hh * 60 + mm;
    const diff = currentMinutes - slotMinutes;
    // Trigger within a 2-minute window of the scheduled minute to absorb timer jitter
    if (diff >= 0 && diff <= 2) {
      const slotKey = `${todayIso}@${slotTime}`;
      if (settings.lastScheduledRunSlot !== slotKey) {
        return { slotKey, scheduledTime: slotTime };
      }
    }
  }

  return null;
}

export function buildScheduledSummaryMailtoUrl(params: {
  toEmail: string;
  pharmacyName: string;
  scheduledTimeLabel: string;
  totalProducts: number;
  lowStockItems: LowStockItemSummary[];
  expiredProducts: PharmacyProduct[];
}): string {
  const {
    toEmail,
    pharmacyName,
    scheduledTimeLabel,
    totalProducts,
    lowStockItems,
    expiredProducts,
  } = params;
  const outOfStockCount = lowStockItems.filter((item) => item.product.quantity === 0).length;
  const subject = `التقرير الملخص لفحص المخزون (${scheduledTimeLabel}) — ${pharmacyName}`;

  const lines = [
    `مرحبًا صيدلي ${pharmacyName}،`,
    '',
    `التقرير الملخص لفحص المخزون (${scheduledTimeLabel}):`,
    `- إجمالي الأصناف: ${totalProducts} صنف`,
    `- منخفضة المخزون: ${lowStockItems.length} صنف`,
    `- نافدة تمامًا (0): ${outOfStockCount} صنف`,
    `- منتهية الصلاحية: ${expiredProducts.length} صنف`,
    '',
    ...(lowStockItems.length > 0
      ? [
          'أولاً: الأصناف التي وصلت للحد الأدنى:',
          ...lowStockItems.map(
            ({ product, threshold }, idx) =>
              `${idx + 1}. ${product.name} — المتوفر: ${product.quantity} قطعة (الحد الأدنى: ${threshold})`
          ),
          '',
        ]
      : ['لا توجد أصناف منخفضة المخزون حاليًا.', '']),
    ...(expiredProducts.length > 0
      ? [
          'ثانيًا: الأصناف منتهية الصلاحية:',
          ...expiredProducts.map(
            (product, idx) =>
              `${idx + 1}. ${product.name} — تاريخ الانتهاء: ${product.expiryDate || 'غير محدد'}`
          ),
          '',
        ]
      : []),
    'مع تحيات نظام إدارة المخزون.',
  ];

  return `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export interface ScheduledSummaryDispatchResult extends ServerEmailAlertResult {
  lowStockCount: number;
  expiredCount: number;
}

export async function dispatchScheduledStockSummary(params: {
  settings: StockAlertSettings;
  products: PharmacyProduct[];
  pharmacyName: string;
  scheduledTime: string;
  allowEmptySummary?: boolean;
}): Promise<ScheduledSummaryDispatchResult> {
  const { settings, products, pharmacyName, scheduledTime, allowEmptySummary } = params;
  const email = settings.pharmacistEmail.trim();
  const lowStockItems = getLowStockProducts(products, settings.defaultMinThreshold);
  const expiredProducts = settings.scheduledIncludeExpired ? getExpiredProducts(products) : [];
  const outOfStockCount = lowStockItems.filter((item) => item.product.quantity === 0).length;
  const timeLabel = formatTimeArabic12h(scheduledTime);

  const mailtoUrl = buildScheduledSummaryMailtoUrl({
    toEmail: email,
    pharmacyName,
    scheduledTimeLabel: timeLabel,
    totalProducts: products.length,
    lowStockItems,
    expiredProducts,
  });

  if (!email) {
    return {
      ok: false,
      sentViaServer: false,
      mailtoUrl,
      lowStockCount: lowStockItems.length,
      expiredCount: expiredProducts.length,
      message: 'يرجى إدخال البريد الإلكتروني للصيدلي أولًا.',
    };
  }

  try {
    const res = await fetch('/api/pharmacy/send-stock-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: email,
        pharmacyName,
        reportType: 'scheduled-summary',
        scheduledTime: timeLabel,
        allowEmptySummary: Boolean(allowEmptySummary ?? settings.scheduledIncludeZeroLowStock),
        summaryStats: {
          totalProducts: products.length,
          lowStockCount: lowStockItems.length,
          outOfStockCount,
          expiredCount: expiredProducts.length,
        },
        items: lowStockItems.map(({ product, threshold }) => ({
          id: product.id,
          name: product.name,
          scientificName: product.scientificName || '',
          tradeName: product.tradeName || '',
          quantity: product.quantity,
          threshold,
        })),
        expiredItems: expiredProducts.map((product) => ({
          id: product.id,
          name: product.name,
          expiryDate: product.expiryDate || '',
          quantity: product.quantity,
        })),
      }),
    });

    const data = (await res.json()) as {
      sentViaServer?: boolean;
      mailtoUrl?: string;
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        sentViaServer: false,
        mailtoUrl,
        lowStockCount: lowStockItems.length,
        expiredCount: expiredProducts.length,
        message: data.error || 'تعذر تجهيز التقرير الملخص على الخادم.',
      };
    }

    return {
      ok: true,
      sentViaServer: Boolean(data.sentViaServer),
      mailtoUrl: data.mailtoUrl || mailtoUrl,
      lowStockCount: lowStockItems.length,
      expiredCount: expiredProducts.length,
      message: data.message || 'تم تجهيز التقرير الملخص لفحص المخزون بنجاح.',
    };
  } catch {
    return {
      ok: true,
      sentViaServer: false,
      mailtoUrl,
      lowStockCount: lowStockItems.length,
      expiredCount: expiredProducts.length,
      message: 'تم تجهيز التقرير الملخص لإرساله عبر تطبيق البريد الإلكتروني لديك.',
    };
  }
}

export function loadScheduledAlertLogs(): ScheduledAlertRunLog[] {
  try {
    const raw = localStorage.getItem(SCHEDULED_ALERT_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is ScheduledAlertRunLog =>
          Boolean(entry) &&
          typeof entry.id === 'string' &&
          typeof entry.slotKey === 'string' &&
          typeof entry.executedAt === 'number'
      )
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function appendScheduledAlertLog(
  entry: Omit<ScheduledAlertRunLog, 'id'>
): ScheduledAlertRunLog[] {
  const existing = loadScheduledAlertLogs();
  const next: ScheduledAlertRunLog[] = [
    {
      ...entry,
      id: `sch-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    },
    ...existing,
  ].slice(0, 10);
  try {
    localStorage.setItem(SCHEDULED_ALERT_LOGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearScheduledAlertLogs(): ScheduledAlertRunLog[] {
  try {
    localStorage.removeItem(SCHEDULED_ALERT_LOGS_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}
