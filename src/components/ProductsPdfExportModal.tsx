import { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import { PharmacyLocation, PharmacyProduct } from '../types/pharmacy';
import { formatIsoDateLocal } from '../utils/salesArchive';
import {
  getEffectiveMinThreshold,
  isProductExpired,
  isProductLowStock,
} from '../utils/stockAlerts';

interface ProductsPdfExportModalProps {
  isOpen: boolean;
  allProducts: PharmacyProduct[];
  filteredProducts: PharmacyProduct[];
  location: PharmacyLocation;
  defaultMinThreshold: number;
  onExportSuccess?: (exportedCount: number, filename: string) => void;
  onClose: () => void;
}

const ITEMS_PER_FIRST_PAGE = 10;
const ITEMS_PER_NEXT_PAGE = 13;

function chunkProductsIntoPages(items: PharmacyProduct[]): PharmacyProduct[][] {
  if (items.length === 0) return [[]];
  const pages: PharmacyProduct[][] = [];
  pages.push(items.slice(0, ITEMS_PER_FIRST_PAGE));
  let offset = ITEMS_PER_FIRST_PAGE;
  while (offset < items.length) {
    pages.push(items.slice(offset, offset + ITEMS_PER_NEXT_PAGE));
    offset += ITEMS_PER_NEXT_PAGE;
  }
  return pages;
}

export function ProductsPdfExportModal({
  isOpen,
  allProducts,
  filteredProducts,
  location,
  defaultMinThreshold,
  onExportSuccess,
  onClose,
}: ProductsPdfExportModalProps) {
  const [scope, setScope] = useState<'all' | 'filtered'>('all');
  const [includeMedicalDetails, setIncludeMedicalDetails] = useState(true);
  const [includePurchasePrice, setIncludePurchasePrice] = useState(false);
  const [includeStockAndExpiry, setIncludeStockAndExpiry] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportSuccessMessage, setExportSuccessMessage] = useState('');

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (!isOpen) return;
    setScope('all');
    setIsExporting(false);
    setProgressText('');
    setExportError('');
    setExportSuccessMessage('');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  const targetProducts = useMemo(() => {
    if (scope === 'filtered' && filteredProducts.length > 0) {
      return filteredProducts;
    }
    return allProducts;
  }, [scope, allProducts, filteredProducts]);

  const pages = useMemo(
    () => chunkProductsIntoPages(targetProducts),
    [targetProducts]
  );

  const summary = useMemo(() => {
    let totalUnits = 0;
    let lowStockCount = 0;
    let expiredCount = 0;
    let totalInventoryRetailValue = 0;

    for (const item of targetProducts) {
      const qty = typeof item.quantity === 'number' ? item.quantity : 0;
      totalUnits += qty;
      if (isProductLowStock(item, defaultMinThreshold)) lowStockCount += 1;
      if (isProductExpired(item)) expiredCount += 1;

      const hasDiscount =
        typeof item.offerPrice === 'number' &&
        item.offerPrice > 0 &&
        item.offerPrice < item.originalPrice;
      const effectivePrice = hasDiscount
        ? (item.offerPrice as number)
        : item.originalPrice;
      totalInventoryRetailValue += effectivePrice * qty;
    }

    return {
      productsCount: targetProducts.length,
      totalUnits,
      lowStockCount,
      expiredCount,
      totalInventoryRetailValue: Math.round(totalInventoryRetailValue),
    };
  }, [targetProducts, defaultMinThreshold]);

  if (!isOpen) return null;

  const exportDateLabel = new Date().toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const handleDownloadPdf = async () => {
    if (targetProducts.length === 0) return;

    setIsExporting(true);
    setExportError('');
    setExportSuccessMessage('');

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const printableWidth = pageWidth - margin * 2;
      const maxPrintableHeight = pageHeight - margin * 2;

      for (let i = 0; i < pages.length; i += 1) {
        const pageNode = pageRefs.current[i];
        if (!pageNode) continue;

        setProgressText(
          `جاري تجهيز الصفحة ${(i + 1).toLocaleString('ar-EG')} من ${pages.length.toLocaleString('ar-EG')}...`
        );

        let dataUrl: string;
        try {
          dataUrl = await toPng(pageNode, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            cacheBust: true,
          });
        } catch {
          dataUrl = await toPng(pageNode, {
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            skipFonts: true,
          });
        }

        const img = new Image();
        img.src = dataUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('تعذر تحويل الصفحة إلى صورة'));
        });

        let drawWidth = printableWidth;
        let drawHeight = (img.height * drawWidth) / img.width;
        if (drawHeight > maxPrintableHeight) {
          drawHeight = maxPrintableHeight;
          drawWidth = (img.width * drawHeight) / img.height;
        }
        const xOffset = (pageWidth - drawWidth) / 2;

        if (i > 0) {
          pdf.addPage();
        }
        pdf.addImage(dataUrl, 'PNG', xOffset, margin, drawWidth, drawHeight);
      }

      const dateStamp = formatIsoDateLocal(Date.now());
      const safePrefix = (location.name || 'pharmacy')
        .trim()
        .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
      const filename = `${safePrefix}-products-${dateStamp}.pdf`;

      pdf.save(filename);
      setExportSuccessMessage(
        `تم إنشاء وتحميل ملف PDF (${filename}) ويحتوي على ${targetProducts.length.toLocaleString('ar-EG')} صنف.`
      );
      onExportSuccess?.(targetProducts.length, filename);
    } catch {
      setExportError(
        'تعذر إنشاء ملف PDF تلقائيًا في هذا المتصفح. يمكنك استخدام زر «طباعة / حفظ كـ PDF» البديل.'
      );
    } finally {
      setIsExporting(false);
      setProgressText('');
    }
  };

  return (
    <>
      {/* Modal Wrapper (hidden when printing natively) */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="products-pdf-export-title"
        onClick={() => {
          if (!isExporting) onClose();
        }}
      >
        <div
          className="w-full max-w-5xl max-h-[93vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="products-pdf-export-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900"
                >
                  تصدير قائمة الأصناف إلى ملف PDF
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                  معاينة وتنزيل كتالوج الأصناف بتنسيق A4 جاهز للطباعة والأرشفة (
                  {pages.length.toLocaleString('ar-EG')} صفحة)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={targetProducts.length === 0 || isExporting}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={targetProducts.length === 0 || isExporting}
                className="inline-flex items-center justify-center gap-2 min-h-[40px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {isExporting
                    ? progressText || 'جاري إنشاء PDF...'
                    : `تحميل PDF (${targetProducts.length.toLocaleString('ar-EG')} صنف)`}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                disabled={isExporting}
                aria-label="إغلاق"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Options Bar */}
          <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-700">نطاق التصدير:</span>
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer tabular-nums ${
                    scope === 'all'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  جميع الأصناف ({allProducts.length.toLocaleString('ar-EG')})
                </button>
                {filteredProducts.length !== allProducts.length && (
                  <button
                    type="button"
                    onClick={() => setScope('filtered')}
                    className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer tabular-nums ${
                      scope === 'filtered'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    المصفاة حاليًا ({filteredProducts.length.toLocaleString('ar-EG')})
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={includeMedicalDetails}
                  onChange={(e) => setIncludeMedicalDetails(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                />
                <span>الاسم العلمي والمادة الفعالة</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={includeStockAndExpiry}
                  onChange={(e) => setIncludeStockAndExpiry(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                />
                <span>الكمية وتاريخ الانتهاء</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={includePurchasePrice}
                  onChange={(e) => setIncludePurchasePrice(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                />
                <span>سعر الشراء</span>
              </label>
            </div>
          </div>

          {exportError && (
            <div
              role="alert"
              className="mx-6 mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium shrink-0"
            >
              {exportError}
            </div>
          )}

          {exportSuccessMessage && (
            <div
              role="status"
              className="mx-6 mt-4 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium flex items-center gap-2 shrink-0"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{exportSuccessMessage}</span>
            </div>
          )}

          {/* Scrollable A4 Preview Sheets */}
          <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 space-y-6">
            {targetProducts.length === 0 ? (
              <div className="max-w-lg mx-auto py-12 px-6 bg-white border border-slate-200 rounded-2xl text-center space-y-2">
                <p className="font-display text-base font-bold text-slate-900">
                  لا توجد أصناف متاحة للتصدير
                </p>
                <p className="text-xs text-slate-600">
                  أضف أصنافًا إلى الصيدلية أولًا لتتمكن من تصديرها إلى ملف PDF.
                </p>
              </div>
            ) : (
              pages.map((pageItems, pageIndex) => (
                <div
                  key={`pdf-page-${pageIndex}`}
                  ref={(el) => {
                    pageRefs.current[pageIndex] = el;
                  }}
                  dir="rtl"
                  className="mx-auto w-full max-w-[794px] bg-white text-slate-900 border border-slate-200 rounded-xl shadow-sm p-6 sm:p-8 space-y-5"
                >
                  {/* Page Header */}
                  <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-800">
                    <div className="space-y-1">
                      <h3 className="font-display text-xl font-bold text-slate-900">
                        {location.name}
                      </h3>
                      <p className="text-xs text-slate-600">{location.address}</p>
                      <p className="text-xs text-slate-600 tabular-nums" dir="ltr">
                        {location.phone}
                      </p>
                    </div>
                    <div className="text-left space-y-1">
                      <p className="font-display text-base font-bold text-teal-800">
                        كشف جميع الأصناف والأسعار
                      </p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        تاريخ الإصدار: {exportDateLabel}
                      </p>
                      <p className="text-xs font-semibold text-slate-700 tabular-nums">
                        صفحة {(pageIndex + 1).toLocaleString('ar-EG')} من{' '}
                        {pages.length.toLocaleString('ar-EG')}
                      </p>
                    </div>
                  </div>

                  {/* Summary Strip on First Page */}
                  {pageIndex === 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">إجمالي الأصناف</p>
                        <p className="font-display text-base font-bold text-slate-900 mt-0.5">
                          {summary.productsCount.toLocaleString('ar-EG')} صنف
                        </p>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">إجمالي الوحدات</p>
                        <p className="font-display text-base font-bold text-teal-800 mt-0.5">
                          {summary.totalUnits.toLocaleString('ar-EG')} قطعة
                        </p>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">مخزون منخفض / منتهي</p>
                        <p className="font-display text-base font-bold text-amber-800 mt-0.5">
                          {summary.lowStockCount.toLocaleString('ar-EG')} /{' '}
                          {summary.expiredCount.toLocaleString('ar-EG')}
                        </p>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">قيمة المخزون</p>
                        <p className="font-display text-base font-bold text-slate-900 mt-0.5">
                          {summary.totalInventoryRetailValue.toLocaleString('ar-EG')} ر.ي
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Products Table */}
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-bold">
                        <th className="p-2 border border-slate-300 text-center w-9">#</th>
                        <th className="p-2 border border-slate-300 text-right">
                          الصنف والتفاصيل
                        </th>
                        <th className="p-2 border border-slate-300 text-right w-28">
                          التصنيف
                        </th>
                        {includeStockAndExpiry && (
                          <th className="p-2 border border-slate-300 text-center w-28">
                            المخزون / الانتهاء
                          </th>
                        )}
                        {includePurchasePrice && (
                          <th className="p-2 border border-slate-300 text-right w-24">
                            سعر الشراء
                          </th>
                        )}
                        <th className="p-2 border border-slate-300 text-right w-24">
                          السعر الأساسي
                        </th>
                        <th className="p-2 border border-slate-300 text-right w-24">
                          سعر العرض
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems.map((product, itemIndex) => {
                        const pageStartIndex =
                          pageIndex === 0
                            ? 0
                            : ITEMS_PER_FIRST_PAGE +
                              (pageIndex - 1) * ITEMS_PER_NEXT_PAGE;
                        const rowNumber = pageStartIndex + itemIndex + 1;
                        const hasDiscount =
                          typeof product.offerPrice === 'number' &&
                          product.offerPrice > 0 &&
                          product.offerPrice < product.originalPrice;
                        const qty =
                          typeof product.quantity === 'number' ? product.quantity : 0;
                        const threshold = getEffectiveMinThreshold(
                          product,
                          defaultMinThreshold
                        );
                        const lowStock = qty <= threshold;
                        const expired = isProductExpired(product);

                        return (
                          <tr
                            key={`row-${product.id}`}
                            className="even:bg-slate-50/50 align-top"
                          >
                            <td className="p-2 border border-slate-300 text-center font-semibold text-slate-600 tabular-nums">
                              {rowNumber}
                            </td>
                            <td className="p-2 border border-slate-300 space-y-0.5">
                              <p className="font-bold text-slate-900 leading-snug">
                                {product.name}
                              </p>
                              {includeMedicalDetails &&
                                (product.tradeName ||
                                  product.scientificName ||
                                  product.activeIngredient) && (
                                  <p className="text-[11px] text-teal-800">
                                    {[
                                      product.tradeName,
                                      product.scientificName,
                                      product.activeIngredient,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                              {product.manufacturer && (
                                <p className="text-[10px] text-slate-500">
                                  الشركة: {product.manufacturer}
                                </p>
                              )}
                            </td>
                            <td className="p-2 border border-slate-300 text-slate-700">
                              {product.category}
                            </td>
                            {includeStockAndExpiry && (
                              <td className="p-2 border border-slate-300 text-center tabular-nums space-y-0.5">
                                <p
                                  className={`font-bold ${
                                    qty === 0
                                      ? 'text-rose-700'
                                      : lowStock
                                      ? 'text-amber-800'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {qty.toLocaleString('ar-EG')} قطعة
                                </p>
                                {product.expiryDate && (
                                  <p
                                    className={`text-[10px] font-semibold ${
                                      expired ? 'text-rose-700' : 'text-slate-500'
                                    }`}
                                  >
                                    {expired
                                      ? `منتهي: ${product.expiryDate}`
                                      : `انتهاء: ${product.expiryDate}`}
                                  </p>
                                )}
                              </td>
                            )}
                            {includePurchasePrice && (
                              <td className="p-2 border border-slate-300 tabular-nums whitespace-nowrap text-slate-700">
                                {typeof product.purchasePrice === 'number' &&
                                product.purchasePrice > 0
                                  ? `${product.purchasePrice.toLocaleString('ar-EG')} ${product.currency}`
                                  : '—'}
                              </td>
                            )}
                            <td className="p-2 border border-slate-300 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                              {product.originalPrice > 0
                                ? `${product.originalPrice.toLocaleString('ar-EG')} ${product.currency}`
                                : '—'}
                            </td>
                            <td className="p-2 border border-slate-300 font-bold tabular-nums whitespace-nowrap text-teal-800">
                              {hasDiscount
                                ? `${(product.offerPrice as number).toLocaleString('ar-EG')} ${product.currency}`
                                : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Page Footer */}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{location.name} — كشف الأصناف المعتمد</span>
                    <span className="tabular-nums">
                      {(pageIndex + 1).toLocaleString('ar-EG')} /{' '}
                      {pages.length.toLocaleString('ar-EG')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Print-Only View for Browser Print Fallback */}
      {targetProducts.length > 0 && (
        <section
          dir="rtl"
          aria-label="نسخة طباعة كشف الأصناف"
          className="hidden print:block bg-white text-slate-900 p-2 space-y-4"
        >
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-3">
            <div>
              <h1 className="font-display text-xl font-bold">{location.name}</h1>
              <p className="text-xs text-slate-600">{location.address}</p>
            </div>
            <div className="text-left text-xs">
              <p className="font-bold text-teal-800">كشف جميع الأصناف</p>
              <p className="tabular-nums">{exportDateLabel}</p>
              <p className="tabular-nums">
                الإجمالي: {targetProducts.length.toLocaleString('ar-EG')} صنف
              </p>
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="p-2 border border-slate-300 text-center">#</th>
                <th className="p-2 border border-slate-300 text-right">اسم الصنف</th>
                <th className="p-2 border border-slate-300 text-right">التصنيف</th>
                {includeStockAndExpiry && (
                  <th className="p-2 border border-slate-300 text-center">الكمية / الانتهاء</th>
                )}
                <th className="p-2 border border-slate-300 text-right">السعر الأساسي</th>
                <th className="p-2 border border-slate-300 text-right">سعر العرض</th>
              </tr>
            </thead>
            <tbody>
              {targetProducts.map((product, idx) => {
                const hasDiscount =
                  typeof product.offerPrice === 'number' &&
                  product.offerPrice > 0 &&
                  product.offerPrice < product.originalPrice;
                return (
                  <tr key={`print-prod-${product.id}`}>
                    <td className="p-2 border border-slate-300 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="p-2 border border-slate-300 font-semibold">
                      {product.name}
                    </td>
                    <td className="p-2 border border-slate-300">{product.category}</td>
                    {includeStockAndExpiry && (
                      <td className="p-2 border border-slate-300 text-center tabular-nums">
                        {product.quantity}
                        {product.expiryDate ? ` (${product.expiryDate})` : ''}
                      </td>
                    )}
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {product.originalPrice} {product.currency}
                    </td>
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {hasDiscount ? `${product.offerPrice} ${product.currency}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
