import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { buildSaleOrderItemFromProduct } from '../data/pharmacyDefaults';
import {
  CompletedSaleOrder,
  CurrencyCode,
  OrderCartItem,
  PharmacyLocation,
  PharmacyProduct,
} from '../types/pharmacy';

interface ProformaInvoiceModalProps {
  isOpen: boolean;
  products: PharmacyProduct[];
  cartItems: OrderCartItem[];
  location: PharmacyLocation;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onAddProduct: (productId: string) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onCompleteOrder?: (order: CompletedSaleOrder) => void;
  onClose: () => void;
}

interface InvoiceLine {
  product: PharmacyProduct;
  quantity: number;
  unitPrice: number;
  originalUnitPrice: number;
  hasDiscount: boolean;
  lineTotal: number;
  lineSavings: number;
}

export function ProformaInvoiceModal({
  isOpen,
  products,
  cartItems,
  location,
  onUpdateQuantity,
  onAddProduct,
  onRemoveItem,
  onClearCart,
  onCompleteOrder,
  onClose,
}: ProformaInvoiceModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedAddProductId, setSelectedAddProductId] = useState('');
  const [copied, setCopied] = useState(false);

  const [invoiceMeta] = useState(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const code = String(now.getTime()).slice(-4);
    return {
      number: `PRO-${yyyy}${mm}${dd}-${code}`,
      dateLabel: now.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
    };
  });

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const lines: InvoiceLine[] = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const result: InvoiceLine[] = [];

    for (const item of cartItems) {
      const product = productMap.get(item.productId);
      if (!product) continue;
      const hasDiscount =
        typeof product.offerPrice === 'number' &&
        product.offerPrice > 0 &&
        product.offerPrice < product.originalPrice;
      const unitPrice = hasDiscount ? (product.offerPrice as number) : product.originalPrice;
      const qty = Math.max(1, item.quantity);
      const lineTotal = unitPrice * qty;
      const lineSavings = hasDiscount ? (product.originalPrice - unitPrice) * qty : 0;

      result.push({
        product,
        quantity: qty,
        unitPrice,
        originalUnitPrice: product.originalPrice,
        hasDiscount,
        lineTotal,
        lineSavings,
      });
    }
    return result;
  }, [products, cartItems]);

  const totalsByCurrency = useMemo(() => {
    const map = new Map<CurrencyCode, { total: number; savings: number; itemsCount: number }>();
    for (const line of lines) {
      const prev = map.get(line.product.currency) || {
        total: 0,
        savings: 0,
        itemsCount: 0,
      };
      map.set(line.product.currency, {
        total: prev.total + line.lineTotal,
        savings: prev.savings + line.lineSavings,
        itemsCount: prev.itemsCount + line.quantity,
      });
    }
    return Array.from(map.entries());
  }, [lines]);

  const availableToAdd = useMemo(() => {
    const cartIds = new Set(cartItems.map((c) => c.productId));
    return products.filter((p) => !cartIds.has(p.id));
  }, [products, cartItems]);

  if (!isOpen) return null;

  const summaryText = [
    `فاتورة مبدئية رقم: ${invoiceMeta.number}`,
    `الصيدلية: ${location.name}`,
    customerName.trim() ? `اسم العميل: ${customerName.trim()}` : '',
    customerPhone.trim() ? `هاتف العميل: ${customerPhone.trim()}` : '',
    '',
    'الأصناف المطلوبة:',
    ...lines.map(
      (line, idx) =>
        `${idx + 1}. ${line.product.name} — الكمية: ${line.quantity} × ${line.unitPrice} ${line.product.currency} = ${line.lineTotal} ${line.product.currency}`
    ),
    '',
    ...totalsByCurrency.map(
      ([currency, data]) =>
        `الإجمالي (${currency}): ${data.total.toLocaleString('ar-EG')} ${currency}${
          data.savings > 0 ? ` (وفّرت ${data.savings.toLocaleString('ar-EG')} ${currency})` : ''
        }`
    ),
    notes.trim() ? `ملاحظات: ${notes.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const sanitizedDigits = location.phone.replace(/[^\d]/g, '');
  const whatsappHref = sanitizedDigits
    ? `https://wa.me/${sanitizedDigits}?text=${encodeURIComponent(summaryText)}`
    : `https://wa.me/?text=${encodeURIComponent(summaryText)}`;

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleConfirmCompletedOrder = () => {
    if (!onCompleteOrder || lines.length === 0) return;
    const completedOrder: CompletedSaleOrder = {
      id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: invoiceMeta.number.replace(/^PRO-/, 'ORD-'),
      customerName: customerName.trim() || 'عميل فاتورة مبدئية',
      source: 'proforma',
      status: 'completed',
      createdAt: Date.now(),
      items: lines.map((line) =>
        buildSaleOrderItemFromProduct(line.product, line.quantity)
      ),
    };
    onCompleteOrder(completedOrder);
    onClose();
  };

  return (
    <>
      {/* Screen Modal (hidden during printing) */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="proforma-modal-title"
        onClick={onClose}
      >
        <div
          className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="proforma-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900"
                >
                  الفاتورة المبدئية القابلة للطباعة (Proforma Invoice)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 tabular-nums">
                  رقم المرجع: {invoiceMeta.number} · {invoiceMeta.dateLabel}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Customer Details & Quick Add Product */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <label
                  htmlFor="proforma-customer-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  اسم العميل <span className="font-normal text-slate-400">(اختياري)</span>
                </label>
                <input
                  id="proforma-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="الاسم الكامل للعميل"
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label
                  htmlFor="proforma-customer-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  رقم الهاتف <span className="font-normal text-slate-400">(اختياري)</span>
                </label>
                <input
                  id="proforma-customer-phone"
                  type="tel"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+9665..."
                  className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label
                  htmlFor="proforma-add-product"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  إضافة صنف إضافي للفاتورة
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="proforma-add-product"
                    value={selectedAddProductId}
                    onChange={(e) => setSelectedAddProductId(e.target.value)}
                    className="flex-1 min-w-0 min-h-[40px] px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    <option value="">اختر صنفًا...</option>
                    {availableToAdd.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedAddProductId}
                    onClick={() => {
                      if (!selectedAddProductId) return;
                      onAddProduct(selectedAddProductId);
                      setSelectedAddProductId('');
                    }}
                    className="min-h-[40px] px-3 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  >
                    إضافة
                  </button>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            {lines.length === 0 ? (
              <div className="py-12 px-6 text-center bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <p className="font-display text-base font-bold text-slate-900">
                  لم تُختر أي أصناف في الفاتورة المبدئية بعد
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  اضغط على «أضف للفاتورة» في أي بطاقة منتج أو اختر صنفًا من القائمة أعلاه لتجميع الأصناف وحساب الإجمالي تلقائيًا.
                </p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">#</th>
                        <th className="py-3 px-4">الصنف</th>
                        <th className="py-3 px-4">سعر الوحدة</th>
                        <th className="py-3 px-4">الكمية</th>
                        <th className="py-3 px-4">الإجمالي الفرعي</th>
                        <th className="py-3 px-4 text-center">إزالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {lines.map((line, idx) => (
                        <tr key={line.product.id} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 text-slate-500 tabular-nums">{idx + 1}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{line.product.name}</p>
                            {(line.product.tradeName || line.product.scientificName) && (
                              <p className="text-xs text-slate-500 mt-0.5">
                                {line.product.tradeName || line.product.scientificName}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                            {line.unitPrice > 0 ? (
                              <div>
                                <span className="font-semibold text-slate-800">
                                  {line.unitPrice.toLocaleString('ar-EG')} {line.product.currency}
                                </span>
                                {line.hasDiscount && (
                                  <span className="block text-[11px] text-slate-400 line-through">
                                    {line.originalUnitPrice.toLocaleString('ar-EG')}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">حسب التسعيرة</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(line.product.id, Math.max(1, line.quantity - 1))
                                }
                                aria-label="إنقاص الكمية"
                                className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                max={99}
                                dir="ltr"
                                value={line.quantity}
                                onChange={(e) =>
                                  onUpdateQuantity(
                                    line.product.id,
                                    Math.max(1, Math.min(99, Number(e.target.value) || 1))
                                  )
                                }
                                aria-label={`كمية ${line.product.name}`}
                                className="w-11 h-8 text-center text-xs font-bold tabular-nums border-x border-slate-200 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQuantity(line.product.id, Math.min(99, line.quantity + 1))
                                }
                                aria-label="زيادة الكمية"
                                className="w-8 h-8 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-bold text-teal-800 tabular-nums whitespace-nowrap">
                            {line.lineTotal > 0
                              ? `${line.lineTotal.toLocaleString('ar-EG')} ${line.product.currency}`
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => onRemoveItem(line.product.id)}
                              aria-label={`إزالة ${line.product.name}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals Bar */}
                <div className="bg-slate-50 border-t border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1">
                    <label
                      htmlFor="proforma-notes"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      ملاحظات الطلب <span className="font-normal text-slate-400">(اختياري)</span>
                    </label>
                    <input
                      id="proforma-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="مثال: الاستلام من فرع الصيدلية أو توصيل..."
                      className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>

                  <div className="space-y-1 text-left sm:text-right tabular-nums shrink-0">
                    {totalsByCurrency.map(([currency, data]) => (
                      <div key={currency} className="space-y-0.5">
                        <p className="text-base sm:text-lg font-bold text-slate-900">
                          الإجمالي ({currency}):{' '}
                          <span className="text-teal-700">
                            {data.total.toLocaleString('ar-EG')} {currency}
                          </span>
                        </p>
                        {data.savings > 0 && (
                          <p className="text-xs font-semibold text-teal-700">
                            إجمالي التوفير من العروض: {data.savings.toLocaleString('ar-EG')} {currency}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {lines.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>إفراغ القائمة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>نسخ ملخص الفاتورة</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {lines.length > 0 && (
                <>
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>إرسال عبر واتساب</span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>طباعة الفاتورة</span>
                  </button>

                  {onCompleteOrder && (
                    <button
                      type="button"
                      onClick={handleConfirmCompletedOrder}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>تأكيد وإتمام الطلب</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Print-Only A4 Proforma Invoice Sheet */}
      {lines.length > 0 && (
        <section
          id="proforma-print-sheet"
          dir="rtl"
          aria-label="نسخة طباعة الفاتورة المبدئية"
          className="hidden print:block bg-white text-slate-900 p-2 space-y-6"
        >
          {/* Pharmacy & Invoice Header */}
          <div className="flex items-start justify-between gap-6 border-b-2 border-slate-800 pb-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-slate-900">{location.name}</h1>
              <p className="text-xs text-slate-600">{location.address}</p>
              <p className="text-xs text-slate-600 tabular-nums" dir="ltr">
                {location.phone}
              </p>
            </div>

            <div className="text-left space-y-1">
              <p className="font-display text-xl font-bold text-teal-800">فاتورة مبدئية</p>
              <p className="text-xs font-mono text-slate-700">PROFORMA INVOICE</p>
              <p className="text-xs text-slate-700 tabular-nums">رقم المرجع: {invoiceMeta.number}</p>
              <p className="text-xs text-slate-700">التاريخ: {invoiceMeta.dateLabel}</p>
            </div>
          </div>

          {/* Customer Info */}
          {(customerName.trim() || customerPhone.trim()) && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap gap-6 text-xs">
              {customerName.trim() && (
                <div>
                  <span className="text-slate-500">اسم العميل: </span>
                  <strong className="text-slate-900">{customerName.trim()}</strong>
                </div>
              )}
              {customerPhone.trim() && (
                <div>
                  <span className="text-slate-500">رقم الهاتف: </span>
                  <strong dir="ltr" className="text-slate-900 font-mono">
                    {customerPhone.trim()}
                  </strong>
                </div>
              )}
            </div>
          )}

          {/* Items Table */}
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="p-2.5 border border-slate-300 text-center">#</th>
                <th className="p-2.5 border border-slate-300 text-right">اسم الصنف والمواصفات</th>
                <th className="p-2.5 border border-slate-300 text-right">سعر الوحدة</th>
                <th className="p-2.5 border border-slate-300 text-center">الكمية</th>
                <th className="p-2.5 border border-slate-300 text-right">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => (
                <tr key={`print-${line.product.id}`}>
                  <td className="p-2.5 border border-slate-300 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="p-2.5 border border-slate-300">
                    <p className="font-bold text-slate-900">{line.product.name}</p>
                    {line.product.scientificName && (
                      <p className="text-[11px] text-slate-600">{line.product.scientificName}</p>
                    )}
                  </td>
                  <td className="p-2.5 border border-slate-300 tabular-nums">
                    {line.unitPrice.toLocaleString('ar-EG')} {line.product.currency}
                  </td>
                  <td className="p-2.5 border border-slate-300 text-center font-bold tabular-nums">
                    {line.quantity}
                  </td>
                  <td className="p-2.5 border border-slate-300 font-bold tabular-nums">
                    {line.lineTotal.toLocaleString('ar-EG')} {line.product.currency}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Grand Total */}
          <div className="flex items-start justify-between gap-6 pt-2">
            <div className="text-xs text-slate-600 space-y-1 max-w-md">
              {notes.trim() && (
                <p>
                  <strong>ملاحظات:</strong> {notes.trim()}
                </p>
              )}
              <p>
                * هذه فاتورة مبدئية استرشادية بالأسعار الحالية المتوفرة في الصيدلية وتُعتمد عند تأكيد الصرف.
              </p>
            </div>

            <div className="border border-slate-300 rounded-lg p-3.5 min-w-[220px] space-y-1.5 tabular-nums bg-slate-50">
              {totalsByCurrency.map(([currency, data]) => (
                <div key={`print-total-${currency}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-4 text-sm font-bold text-slate-900">
                    <span>الإجمالي ({currency}):</span>
                    <span>
                      {data.total.toLocaleString('ar-EG')} {currency}
                    </span>
                  </div>
                  {data.savings > 0 && (
                    <div className="flex items-center justify-between gap-4 text-[11px] text-teal-800">
                      <span>التوفير من العروض:</span>
                      <span>
                        {data.savings.toLocaleString('ar-EG')} {currency}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
