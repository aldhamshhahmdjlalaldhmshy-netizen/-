import { CompletedSaleOrder } from '../types/pharmacy';

const SALES_ARCHIVE_LOG_KEY = 'pharmacy_sales_archive_logs_v1';

export interface SalesArchiveLogEntry {
  id: string;
  archivedAt: string;
  cutoffMonths: number;
  cutoffIsoDate: string;
  ordersCount: number;
  unitsCount: number;
  totalRevenue: number;
  totalProfit: number;
  filename: string;
  purgedFromDatabase: boolean;
}

export interface ArchivePartitionResult {
  cutoffTimestamp: number;
  cutoffIsoDate: string;
  archivableOrders: CompletedSaleOrder[];
  remainingOrders: CompletedSaleOrder[];
  summary: {
    ordersCount: number;
    unitsCount: number;
    totalRevenue: number;
    totalProfit: number;
    estimatedBytesFreed: number;
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function getArchiveCutoffTimestamp(
  monthsAgo: number,
  referenceDate: Date = new Date()
): number {
  const safeMonths = Math.max(1, Math.floor(monthsAgo));
  const cutoffDate = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() - safeMonths,
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );
  return cutoffDate.getTime();
}

export function formatIsoDateLocal(timestamp: number): string {
  const d = new Date(timestamp);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function partitionOrdersForArchive(
  orders: CompletedSaleOrder[],
  monthsAgo: number,
  referenceDate: Date = new Date()
): ArchivePartitionResult {
  const cutoffTimestamp = getArchiveCutoffTimestamp(monthsAgo, referenceDate);
  const cutoffIsoDate = formatIsoDateLocal(cutoffTimestamp);

  const archivableOrders: CompletedSaleOrder[] = [];
  const remainingOrders: CompletedSaleOrder[] = [];

  for (const order of orders) {
    if (order.createdAt < cutoffTimestamp) {
      archivableOrders.push(order);
    } else {
      remainingOrders.push(order);
    }
  }

  archivableOrders.sort((a, b) => a.createdAt - b.createdAt);

  let unitsCount = 0;
  let totalRevenue = 0;
  let totalProfit = 0;

  for (const order of archivableOrders) {
    for (const item of order.items) {
      const qty = Math.max(1, item.quantity);
      const rev = item.unitPrice * qty;
      const cost = item.unitCost * qty;
      unitsCount += qty;
      totalRevenue += rev;
      totalProfit += Math.max(0, rev - cost);
    }
  }

  const estimatedBytesFreed =
    archivableOrders.length > 0 ? JSON.stringify(archivableOrders).length : 0;

  return {
    cutoffTimestamp,
    cutoffIsoDate,
    archivableOrders,
    remainingOrders,
    summary: {
      ordersCount: archivableOrders.length,
      unitsCount,
      totalRevenue: Math.round(totalRevenue),
      totalProfit: Math.round(totalProfit),
      estimatedBytesFreed,
    },
  };
}

export function exportArchivedOrdersToCsv(
  ordersToArchive: CompletedSaleOrder[],
  monthsAgo: number,
  pharmacyName?: string
): { ok: boolean; filename: string } {
  if (ordersToArchive.length === 0) {
    return { ok: false, filename: '' };
  }

  const sourceLabelMap: Record<CompletedSaleOrder['source'], string> = {
    proforma: 'فاتورة مبدئية',
    inquiry: 'طلب عبر الاستفسار',
    direct: 'مبيع مباشر',
  };

  const headers = [
    'م',
    'رقم الطلب',
    'تاريخ الطلب',
    'الشهر',
    'اسم العميل',
    'مصدر الطلب',
    'اسم الصنف',
    'التصنيف',
    'الكمية',
    'سعر الوحدة',
    'تكلفة الوحدة',
    'إجمالي المبيعات',
    'صافي الربح',
    'العملة',
  ];

  const rows: string[] = [];
  let rowIndex = 1;

  for (const order of ordersToArchive) {
    const orderIsoDate = formatIsoDateLocal(order.createdAt);
    const orderMonth = orderIsoDate.slice(0, 7);
    const customer = order.customerName?.trim() || 'عميل الصيدلية';
    const sourceLabel = sourceLabelMap[order.source] || 'مبيع مباشر';

    for (const item of order.items) {
      const qty = Math.max(1, item.quantity);
      const revenue = Math.round(item.unitPrice * qty);
      const profit = Math.round(Math.max(0, (item.unitPrice - item.unitCost) * qty));

      rows.push(
        [
          rowIndex,
          order.orderNumber,
          orderIsoDate,
          orderMonth,
          customer,
          sourceLabel,
          item.productName,
          item.category,
          qty,
          item.unitPrice,
          item.unitCost,
          revenue,
          profit,
          item.currency || 'ر.ي',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
      rowIndex += 1;
    }
  }

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStamp = formatIsoDateLocal(Date.now());
  const safePrefix = (pharmacyName || 'pharmacy')
    .trim()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
  const filename = `${safePrefix}-archive-orders-${monthsAgo}m-${dateStamp}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { ok: true, filename };
}

export function loadSalesArchiveLogs(): SalesArchiveLogEntry[] {
  try {
    const raw = localStorage.getItem(SALES_ARCHIVE_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SalesArchiveLogEntry =>
        Boolean(entry) &&
        typeof entry.id === 'string' &&
        typeof entry.archivedAt === 'string' &&
        typeof entry.ordersCount === 'number'
    );
  } catch {
    return [];
  }
}

export function appendSalesArchiveLog(
  entry: SalesArchiveLogEntry
): SalesArchiveLogEntry[] {
  const existing = loadSalesArchiveLogs();
  const next = [entry, ...existing].slice(0, 10);
  try {
    localStorage.setItem(SALES_ARCHIVE_LOG_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
