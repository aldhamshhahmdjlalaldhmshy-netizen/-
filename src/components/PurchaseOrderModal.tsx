import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  PharmacyLocation,
  PharmacyProduct,
  PurchaseOrder,
  StockAlertSettings,
} from '../types/pharmacy';
import { dispatchPurchaseOrderEmail } from '../utils/purchaseOrderUtils';
import { getLowStockProducts } from '../utils/stockAlerts';

interface PurchaseOrderModalProps {
  isOpen: boolean;
  products: PharmacyProduct[];
  location: PharmacyLocation;
  settings: StockAlertSettings;
  purchaseOrders: PurchaseOrder[];
  onSaveSettings: (nextSettings: StockAlertSettings) => void;
  onUpdatePurchaseOrders: (nextOrders: PurchaseOrder[]) => void;
  onGenerateAutoPurchaseOrders: () => number;
  onClose: () => void;
}

export function PurchaseOrderModal({
  isOpen,
  products,
  location,
  settings,
  purchaseOrders,
  onSaveSettings,
  onUpdatePurchaseOrders,
  onGenerateAutoPurchaseOrders,
  onClose,
}: PurchaseOrderModalProps) {
  const [selectedPoId, setSelectedPoId] = useState<string | null>(null);
  const [defaultSupplierName, setDefaultSupplierName] = useState(settings.defaultSupplierName);
  const [defaultSupplierEmail, setDefaultSupplierEmail] = useState(settings.defaultSupplierEmail);
  const [defaultReorderQuantity, setDefaultReorderQuantity] = useState(
    String(settings.defaultReorderQuantity)
  );
  const [autoGeneratePurchaseOrder, setAutoGeneratePurchaseOrder] = useState(
    settings.autoGeneratePurchaseOrder
  );

  const [addProductId, setAddProductId] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
    mailtoUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDefaultSupplierName(settings.defaultSupplierName);
    setDefaultSupplierEmail(settings.defaultSupplierEmail);
    setDefaultReorderQuantity(String(settings.defaultReorderQuantity));
    setAutoGeneratePurchaseOrder(settings.autoGeneratePurchaseOrder);
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (purchaseOrders.length > 0) {
      setSelectedPoId((prev) =>
        prev && purchaseOrders.some((po) => po.id === prev) ? prev : purchaseOrders[0].id
      );
    } else {
      setSelectedPoId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const lowStockCount = useMemo(
    () => getLowStockProducts(products, settings.defaultMinThreshold).length,
    [products, settings.defaultMinThreshold]
  );

  const activePo = useMemo(
    () => purchaseOrders.find((po) => po.id === selectedPoId) || purchaseOrders[0] || null,
    [purchaseOrders, selectedPoId]
  );

  const availableProductsToAdd = useMemo(() => {
    if (!activePo) return [];
    const existingIds = new Set(activePo.items.map((i) => i.productId));
    return products.filter((p) => !existingIds.has(p.id));
  }, [products, activePo]);

  if (!isOpen) return null;

  const updateActivePo = (patch: Partial<PurchaseOrder>) => {
    if (!activePo) return;
    const next = purchaseOrders.map((po) =>
      po.id === activePo.id ? { ...po, ...patch } : po
    );
    onUpdatePurchaseOrders(next);
  };

  const updateItemOrderQty = (productId: string, qty: number) => {
    if (!activePo) return;
    const nextItems = activePo.items.map((item) =>
      item.productId === productId
        ? { ...item, orderQuantity: Math.max(1, Math.floor(qty || 1)) }
        : item
    );
    updateActivePo({ items: nextItems });
  };

  const removeItemFromPo = (productId: string) => {
    if (!activePo) return;
    const nextItems = activePo.items.filter((item) => item.productId !== productId);
    updateActivePo({ items: nextItems });
  };

  const handleAddManualItem = () => {
    if (!activePo || !addProductId) return;
    const product = products.find((p) => p.id === addProductId);
    if (!product) return;

    const nextItem = {
      productId: product.id,
      productName: product.name,
      scientificName: product.scientificName || '',
      tradeName: product.tradeName || '',
      currentQuantity: product.quantity,
      threshold: product.minStockThreshold ?? settings.defaultMinThreshold,
      orderQuantity: Math.max(1, settings.defaultReorderQuantity || 20),
      unitPrice: product.originalPrice > 0 ? product.originalPrice : undefined,
      currency: product.currency,
    };
    updateActivePo({ items: [...activePo.items, nextItem] });
    setAddProductId('');
  };

  const handleDeletePo = (poId: string) => {
    const remaining = purchaseOrders.filter((po) => po.id !== poId);
    onUpdatePurchaseOrders(remaining);
    setSelectedPoId(remaining[0]?.id || null);
  };

  const handleSaveSupplierSettings = (e: FormEvent) => {
    e.preventDefault();
    const next: StockAlertSettings = {
      ...settings,
      defaultSupplierName: defaultSupplierName.trim() || 'المستودع الدوائي الرئيسي',
      defaultSupplierEmail: defaultSupplierEmail.trim(),
      defaultReorderQuantity: Math.max(1, Math.floor(Number(defaultReorderQuantity) || 20)),
      autoGeneratePurchaseOrder,
    };
    onSaveSettings(next);
    setFeedback({
      tone: 'success',
      message: 'تم حفظ إعدادات المورد والتوليد التلقائي لطلبات الشراء.',
    });
  };

  const handleGenerateNow = () => {
    const count = onGenerateAutoPurchaseOrders();
    if (count > 0) {
      setFeedback({
        tone: 'success',
        message: `تم توليد ${count} طلب شراء تلقائي للأصناف التي وصلت للحد الأدنى.`,
      });
    } else if (lowStockCount === 0) {
      setFeedback({
        tone: 'warning',
        message: 'لا توجد أصناف حاليًا وصلت إلى الحد الأدنى لتوليد طلب شراء تلقائي.',
      });
    } else {
      setFeedback({
        tone: 'success',
        message: 'تم تحديث مسودة طلب الشراء المفتوحة بالأصناف منخفضة المخزون الحالية.',
      });
    }
  };

  const handleSendPoByEmail = async () => {
    if (!activePo) return;
    if (activePo.items.length === 0) {
      setFeedback({ tone: 'error', message: 'أضف صنفًا واحدًا على الأقل داخل طلب الشراء.' });
      return;
    }

    setSendingEmail(true);
    setFeedback(null);
    const result = await dispatchPurchaseOrderEmail(activePo, location);
    setSendingEmail(false);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    updateActivePo({ status: 'sent', sentAt: Date.now() });
    setFeedback({
      tone: result.sentViaServer ? 'success' : 'warning',
      message: result.message,
      mailtoUrl: result.sentViaServer ? undefined : result.mailtoUrl,
    });
  };

  return (
    <>
      {/* Screen Modal */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="purchase-order-modal-title"
        onClick={onClose}
      >
        <div
          className="w-full max-w-6xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="purchase-order-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900"
                >
                  طلبات الشراء التلقائية للموردين (Purchase Orders)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  توليد طلبات شراء تلقائية عند وصول الكميات للحد الأدنى وإرسالها للمورد بالبريد الإلكتروني أو طباعتها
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

          {/* Split Body */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200">
            {/* Sidebar: Default Supplier Settings & PO List */}
            <div className="lg:col-span-4 p-5 space-y-5 bg-slate-50/70 overflow-y-auto">
              {/* Auto-Generation Action */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                    أصناف وصلت للحد الأدنى حاليًا: <strong>{lowStockCount}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateNow}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>توليد طلب شراء تلقائي للنواقص</span>
                </button>
              </div>

              {/* Generated POs List */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  طلبات الشراء المحفوظة ({purchaseOrders.length})
                </h3>

                {purchaseOrders.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 text-center">
                    لا توجد طلبات شراء مولّدة بعد.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {purchaseOrders.map((po) => {
                      const active = activePo?.id === po.id;
                      return (
                        <div
                          key={po.id}
                          className={`p-3 rounded-lg border transition-colors flex items-start justify-between gap-2 ${
                            active
                              ? 'bg-teal-50/70 border-teal-600'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedPoId(po.id)}
                            className="flex-1 text-right space-y-0.5 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {po.poNumber}
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  po.status === 'sent' ? 'text-teal-700' : 'text-amber-700'
                                }`}
                              >
                                {po.status === 'sent' ? 'تم الإرسال' : 'مسودة جاهزة'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 truncate">{po.supplierName}</p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {po.items.length} أصناف ·{' '}
                              {new Date(po.createdAt).toLocaleDateString('ar-EG')}
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeletePo(po.id)}
                            aria-label={`حذف طلب الشراء ${po.poNumber}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Default Supplier Settings */}
              <form
                onSubmit={handleSaveSupplierSettings}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <h3 className="font-display text-sm font-bold text-slate-900">
                  إعدادات المورد الافتراضي والتوليد التلقائي
                </h3>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoGeneratePurchaseOrder}
                    onChange={(e) => setAutoGeneratePurchaseOrder(e.target.checked)}
                    className="w-4 h-4 accent-teal-700 rounded"
                  />
                  <span>توليد طلب شراء تلقائي فور وصول أي منتج للحد الأدنى</span>
                </label>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    اسم المورد / المستودع الافتراضي
                  </label>
                  <input
                    type="text"
                    value={defaultSupplierName}
                    onChange={(e) => setDefaultSupplierName(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    البريد الإلكتروني للمورد الافتراضي
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={defaultSupplierEmail}
                    onChange={(e) => setDefaultSupplierEmail(e.target.value)}
                    placeholder="orders@supplier.com"
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    كمية إعادة الطلب المقترحة افتراضيًا
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    dir="ltr"
                    value={defaultReorderQuantity}
                    onChange={(e) => setDefaultReorderQuantity(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[38px] px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  حفظ إعدادات المورد
                </button>
              </form>
            </div>

            {/* Active Purchase Order Editor & Actions */}
            <div className="lg:col-span-8 p-6 space-y-5 overflow-y-auto">
              {feedback && (
                <div
                  role="status"
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    feedback.tone === 'success'
                      ? 'bg-teal-50 border-teal-200 text-teal-900'
                      : feedback.tone === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <span>{feedback.message}</span>
                  {feedback.mailtoUrl && (
                    <a
                      href={feedback.mailtoUrl}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>فتح البريد وإرسال طلب الشراء</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              {!activePo ? (
                <div className="py-16 px-6 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <ClipboardList className="w-9 h-9 text-teal-700/70 mx-auto" aria-hidden="true" />
                  <p className="font-display text-base font-bold text-slate-900">
                    اختر طلب شراء أو قم بتوليد طلب شراء تلقائي الآن
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                    عند تفعيل التوليد التلقائي، سيُنشأ طلب شراء للمورد تلقائيًا بمجرد وصول أي صنف إلى الحد الأدنى للكمية.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* PO Header & Supplier Inputs */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-slate-900 font-mono">
                          {activePo.poNumber}
                        </h3>
                        {activePo.status === 'sent' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تم الإرسال</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        تاريخ الإنشاء: {new Date(activePo.createdAt).toLocaleString('ar-EG')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        disabled={activePo.items.length === 0}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Printer className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                        <span>طباعة طلب الشراء</span>
                      </button>

                      <button
                        type="button"
                        disabled={sendingEmail || activePo.items.length === 0}
                        onClick={() => void handleSendPoByEmail()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {sendingEmail ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                        ) : (
                          <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>إرسال للمورد بالبريد الإلكتروني</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        اسم المورد
                      </label>
                      <input
                        type="text"
                        value={activePo.supplierName}
                        onChange={(e) => updateActivePo({ supplierName: e.target.value })}
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        البريد الإلكتروني للمورد
                      </label>
                      <input
                        type="email"
                        dir="ltr"
                        value={activePo.supplierEmail}
                        onChange={(e) => updateActivePo({ supplierEmail: e.target.value })}
                        placeholder="orders@supplier.com"
                        className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-right border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">الصنف</th>
                            <th className="py-2.5 px-3">المتوفر / الحد</th>
                            <th className="py-2.5 px-3">الكمية المطلوبة</th>
                            <th className="py-2.5 px-3">التكلفة التقديرية</th>
                            <th className="py-2.5 px-3 text-center">حذف</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                          {activePo.items.map((item, idx) => {
                            const itemCurrency = item.currency || 'ر.ي';
                            const estLineTotal =
                              typeof item.unitPrice === 'number' && item.unitPrice > 0
                                ? item.unitPrice * item.orderQuantity
                                : null;
                            return (
                              <tr key={item.productId}>
                                <td className="py-2.5 px-3 text-slate-500 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-3">
                                  <p className="font-semibold text-slate-900">{item.productName}</p>
                                  {item.scientificName && (
                                    <p className="text-[11px] text-slate-500">{item.scientificName}</p>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                                  <span className="font-semibold text-amber-800">
                                    {item.currentQuantity}
                                  </span>
                                  <span className="text-slate-400"> / حد {item.threshold}</span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={1}
                                    max={999}
                                    dir="ltr"
                                    value={item.orderQuantity}
                                    onChange={(e) =>
                                      updateItemOrderQty(
                                        item.productId,
                                        Number(e.target.value) || 1
                                      )
                                    }
                                    aria-label={`الكمية المطلوبة من ${item.productName}`}
                                    className="w-20 min-h-[34px] px-2 py-1 text-xs text-center font-bold tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                                  />
                                </td>
                                <td className="py-2.5 px-3 tabular-nums whitespace-nowrap text-xs font-semibold text-teal-800">
                                  {estLineTotal !== null ? (
                                    <span>
                                      {estLineTotal.toLocaleString('ar-EG')} {itemCurrency}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 font-normal">
                                      حسب تسعيرة المورد ({itemCurrency})
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => removeItemFromPo(item.productId)}
                                    aria-label={`حذف ${item.productName}`}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {activePo.items.some((i) => typeof i.unitPrice === 'number' && i.unitPrice > 0) && (
                      <div className="px-4 py-2.5 bg-teal-50/60 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-teal-900 tabular-nums">
                        <span>إجمالي التكلفة التقديرية لطلب الشراء</span>
                        <span>
                          {activePo.items
                            .reduce(
                              (sum, i) =>
                                sum +
                                (typeof i.unitPrice === 'number' && i.unitPrice > 0
                                  ? i.unitPrice * i.orderQuantity
                                  : 0),
                              0
                            )
                            .toLocaleString('ar-EG')}{' '}
                          {activePo.items[0]?.currency || 'ر.ي'}
                        </span>
                      </div>
                    )}

                    {availableProductsToAdd.length > 0 && (
                      <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2">
                        <select
                          value={addProductId}
                          onChange={(e) => setAddProductId(e.target.value)}
                          className="flex-1 min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                        >
                          <option value="">إضافة صنف آخر يدويًا إلى طلب الشراء...</option>
                          {availableProductsToAdd.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (المتوفر: {p.quantity})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!addProductId}
                          onClick={handleAddManualItem}
                          className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>إضافة</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ملاحظات للمورد
                    </label>
                    <textarea
                      rows={2}
                      value={activePo.notes || ''}
                      onChange={(e) => updateActivePo({ notes: e.target.value })}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>

      {/* Print-Only A4 Purchase Order Sheet */}
      {activePo && activePo.items.length > 0 && (
        <section
          id="purchase-order-print-sheet"
          dir="rtl"
          aria-label="نسخة طباعة طلب الشراء"
          className="hidden print:block bg-white text-slate-900 p-2 space-y-6"
        >
          <div className="flex items-start justify-between gap-6 border-b-2 border-slate-800 pb-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-slate-900">{location.name}</h1>
              <p className="text-xs text-slate-600">{location.address}</p>
              <p className="text-xs text-slate-600" dir="ltr">
                {location.phone}
              </p>
            </div>
            <div className="text-left space-y-1">
              <p className="font-display text-xl font-bold text-teal-800">طلب شراء للمورد</p>
              <p className="text-xs font-mono text-slate-700">PURCHASE ORDER</p>
              <p className="text-xs font-mono text-slate-800">رقم الطلب: {activePo.poNumber}</p>
              <p className="text-xs text-slate-700">
                التاريخ: {new Date(activePo.createdAt).toLocaleDateString('ar-EG')}
              </p>
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
            <p>
              <strong>المورد المستلم:</strong> {activePo.supplierName}
            </p>
            {activePo.supplierEmail && (
              <p>
                <strong>البريد الإلكتروني:</strong>{' '}
                <span dir="ltr" className="font-mono">
                  {activePo.supplierEmail}
                </span>
              </p>
            )}
          </div>

          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="p-2.5 border border-slate-300 text-center">#</th>
                <th className="p-2.5 border border-slate-300 text-right">اسم الصنف</th>
                <th className="p-2.5 border border-slate-300 text-right">الاسم العلمي / التجاري</th>
                <th className="p-2.5 border border-slate-300 text-center">الرصيد الحالي</th>
                <th className="p-2.5 border border-slate-300 text-center">الكمية المطلوبة</th>
                <th className="p-2.5 border border-slate-300 text-center">التكلفة التقديرية</th>
              </tr>
            </thead>
            <tbody>
              {activePo.items.map((item, idx) => {
                const itemCurrency = item.currency || 'ر.ي';
                const estLineTotal =
                  typeof item.unitPrice === 'number' && item.unitPrice > 0
                    ? item.unitPrice * item.orderQuantity
                    : null;
                return (
                  <tr key={`po-print-${item.productId}`}>
                    <td className="p-2.5 border border-slate-300 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="p-2.5 border border-slate-300 font-bold">{item.productName}</td>
                    <td className="p-2.5 border border-slate-300 text-slate-700">
                      {item.scientificName || item.tradeName || '—'}
                    </td>
                    <td className="p-2.5 border border-slate-300 text-center tabular-nums">
                      {item.currentQuantity}
                    </td>
                    <td className="p-2.5 border border-slate-300 text-center font-bold tabular-nums">
                      {item.orderQuantity}
                    </td>
                    <td className="p-2.5 border border-slate-300 text-center tabular-nums">
                      {estLineTotal !== null
                        ? `${estLineTotal.toLocaleString('ar-EG')} ${itemCurrency}`
                        : `حسب التسعيرة (${itemCurrency})`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {activePo.notes && (
            <p className="text-xs text-slate-700">
              <strong>ملاحظات للمورد:</strong> {activePo.notes}
            </p>
          )}
        </section>
      )}
    </>
  );
}
