import {
  CompletedSaleOrder,
  CurrencyCode,
  PharmacyProduct,
  ProductCategory,
} from '../types/pharmacy';

export interface TopRequestedProductStat {
  productId: string;
  shortName: string;
  fullName: string;
  category: ProductCategory;
  quantity: number;
  ordersCount: number;
  revenue: number;
  profit: number;
  currency: CurrencyCode;
}

export interface DailyProfitProjectionPoint {
  dayNumber: number;
  dayLabel: string;
  dailyRevenue: number;
  dailyProfit: number;
  actualCumulativeProfit: number | null;
  projectedCumulativeProfit: number | null;
}

export interface MonthlySalesReportSummary {
  monthKey: string;
  monthLabel: string;
  primaryCurrency: CurrencyCode;
  daysInMonth: number;
  elapsedDays: number;
  remainingDays: number;
  isCurrentMonth: boolean;
  totalOrders: number;
  totalUnits: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  profitMarginPercent: number;
  dailyAverageProfit: number;
  projectedMonthlyProfit: number;
  projectedMonthlyRevenue: number;
  usesEstimatedCostForSomeItems: boolean;
  topProducts: TopRequestedProductStat[];
  dailySeries: DailyProfitProjectionPoint[];
  monthOrders: CompletedSaleOrder[];
}

export function getMonthKeyFromTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
  });
}

export function getAvailableReportMonths(
  orders: CompletedSaleOrder[],
  referenceDate: Date = new Date()
): string[] {
  const set = new Set<string>();
  set.add(getMonthKeyFromTimestamp(referenceDate.getTime()));
  for (const order of orders) {
    set.add(getMonthKeyFromTimestamp(order.createdAt));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

function truncateProductName(name: string, maxLength = 20): string {
  const clean = name.trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1)}…`;
}

export function analyzeMonthlySales(
  orders: CompletedSaleOrder[],
  products: PharmacyProduct[],
  monthKey: string,
  referenceDate: Date = new Date()
): MonthlySalesReportSummary {
  const [yearStr, monthStr] = monthKey.split('-');
  const targetYear = Number(yearStr) || referenceDate.getFullYear();
  const targetMonthIndex = (Number(monthStr) || referenceDate.getMonth() + 1) - 1;

  const daysInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
  const currentMonthKey = getMonthKeyFromTimestamp(referenceDate.getTime());
  const isCurrentMonth = monthKey === currentMonthKey;
  const isPastMonth = monthKey < currentMonthKey;

  const elapsedDays = isCurrentMonth
    ? Math.max(1, Math.min(daysInMonth, referenceDate.getDate()))
    : isPastMonth
    ? daysInMonth
    : 1;
  const remainingDays = Math.max(0, daysInMonth - elapsedDays);

  const productLookup = new Map(products.map((p) => [p.id, p]));

  const monthOrders = orders
    .filter((order) => order.status === 'completed' && getMonthKeyFromTimestamp(order.createdAt) === monthKey)
    .sort((a, b) => b.createdAt - a.createdAt);

  let totalUnits = 0;
  let totalRevenue = 0;
  let totalCost = 0;
  let usesEstimatedCostForSomeItems = false;

  const dailyRevenueMap = new Map<number, number>();
  const dailyProfitMap = new Map<number, number>();
  const productAggMap = new Map<string, TopRequestedProductStat>();

  for (const order of monthOrders) {
    const orderDate = new Date(order.createdAt);
    const dayNum = Math.max(1, Math.min(daysInMonth, orderDate.getDate()));
    const seenProductsInOrder = new Set<string>();

    for (const item of order.items) {
      const qty = Math.max(1, item.quantity);
      const liveProduct = productLookup.get(item.productId);
      const itemRevenue = item.unitPrice * qty;

      // Prefer explicit purchasePrice on live product if it was later updated, else order snapshot cost
      let unitCost = item.unitCost;
      let hasExplicitCost = item.hasExplicitCost;
      if (
        liveProduct &&
        typeof liveProduct.purchasePrice === 'number' &&
        Number.isFinite(liveProduct.purchasePrice) &&
        liveProduct.purchasePrice > 0
      ) {
        unitCost = liveProduct.purchasePrice;
        hasExplicitCost = true;
      }

      if (!hasExplicitCost) {
        usesEstimatedCostForSomeItems = true;
      }

      const itemCost = unitCost * qty;
      const itemProfit = Math.max(0, itemRevenue - itemCost);

      totalUnits += qty;
      totalRevenue += itemRevenue;
      totalCost += itemCost;

      dailyRevenueMap.set(dayNum, (dailyRevenueMap.get(dayNum) || 0) + itemRevenue);
      dailyProfitMap.set(dayNum, (dailyProfitMap.get(dayNum) || 0) + itemProfit);

      const prevStat = productAggMap.get(item.productId);
      const isNewOrderForProduct = !seenProductsInOrder.has(item.productId);
      seenProductsInOrder.add(item.productId);

      if (prevStat) {
        prevStat.quantity += qty;
        prevStat.ordersCount += isNewOrderForProduct ? 1 : 0;
        prevStat.revenue += itemRevenue;
        prevStat.profit += itemProfit;
      } else {
        productAggMap.set(item.productId, {
          productId: item.productId,
          shortName: truncateProductName(liveProduct?.name || item.productName),
          fullName: liveProduct?.name || item.productName,
          category: liveProduct?.category || item.category,
          quantity: qty,
          ordersCount: 1,
          revenue: itemRevenue,
          profit: itemProfit,
          currency: liveProduct?.currency || item.currency || 'ر.ي',
        });
      }
    }
  }

  const totalProfit = Math.max(0, totalRevenue - totalCost);
  const profitMarginPercent =
    totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 1000) / 10 : 0;

  const dailyAverageProfit = elapsedDays > 0 ? totalProfit / elapsedDays : 0;
  const dailyAverageRevenue = elapsedDays > 0 ? totalRevenue / elapsedDays : 0;

  const projectedMonthlyProfit = isCurrentMonth
    ? Math.round(totalProfit + dailyAverageProfit * remainingDays)
    : Math.round(totalProfit);

  const projectedMonthlyRevenue = isCurrentMonth
    ? Math.round(totalRevenue + dailyAverageRevenue * remainingDays)
    : Math.round(totalRevenue);

  const topProducts = Array.from(productAggMap.values())
    .sort((a, b) => {
      if (b.quantity !== a.quantity) return b.quantity - a.quantity;
      return b.revenue - a.revenue;
    })
    .slice(0, 7)
    .map((stat) => ({
      ...stat,
      revenue: Math.round(stat.revenue),
      profit: Math.round(stat.profit),
    }));

  const dailySeries: DailyProfitProjectionPoint[] = [];
  let runningActualProfit = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayRev = Math.round(dailyRevenueMap.get(day) || 0);
    const dayProf = Math.round(dailyProfitMap.get(day) || 0);

    if (day <= elapsedDays) {
      runningActualProfit += dayProf;
    }

    const actualCumulativeProfit = day <= elapsedDays ? runningActualProfit : null;
    const projectedCumulativeProfit =
      isCurrentMonth && day >= elapsedDays
        ? Math.round(runningActualProfit + dailyAverageProfit * (day - elapsedDays))
        : !isCurrentMonth && day <= elapsedDays
        ? runningActualProfit
        : null;

    dailySeries.push({
      dayNumber: day,
      dayLabel: String(day),
      dailyRevenue: dayRev,
      dailyProfit: dayProf,
      actualCumulativeProfit,
      projectedCumulativeProfit,
    });
  }

  return {
    monthKey,
    monthLabel: formatMonthKeyLabel(monthKey),
    primaryCurrency: 'ر.ي',
    daysInMonth,
    elapsedDays,
    remainingDays,
    isCurrentMonth,
    totalOrders: monthOrders.length,
    totalUnits,
    totalRevenue: Math.round(totalRevenue),
    totalCost: Math.round(totalCost),
    totalProfit: Math.round(totalProfit),
    profitMarginPercent,
    dailyAverageProfit: Math.round(dailyAverageProfit),
    projectedMonthlyProfit,
    projectedMonthlyRevenue,
    usesEstimatedCostForSomeItems,
    topProducts,
    dailySeries,
    monthOrders,
  };
}
