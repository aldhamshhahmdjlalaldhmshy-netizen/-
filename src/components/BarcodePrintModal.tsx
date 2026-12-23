import { useEffect, useMemo, useState } from 'react';
import { Barcode, CheckSquare, Printer, Square, X } from 'lucide-react';
import { PharmacyProduct } from '../types/pharmacy';
import {
  BarcodeSourceMode,
  deriveProductBarcodeValue,
  sanitizeAsciiCode,
} from '../utils/barcodeGenerator';
import { BarcodeSvg } from './BarcodeSvg';

interface BarcodePrintModalProps {
  isOpen: boolean;
  products: PharmacyProduct[];
  pharmacyName: string;
  onClose: () => void;
}

type LabelColumns = 2 | 3 | 4;

interface LabelItemState {
  selected: boolean;
  copies: number;
  customCode: string;
}

function ShelfBarcodeLabel({
  product,
  barcodeValue,
  pharmacyName,
  showPharmacyName,
  showPrice,
  showPharmacology,
  compact,
}: {
  product: PharmacyProduct;
  barcodeValue: string;
  pharmacyName: string;
  showPharmacyName: boolean;
  showPrice: boolean;
  showPharmacology: boolean;
  compact: boolean;
}) {
  const hasDiscount =
    typeof product.offerPrice === 'number' &&
    product.offerPrice > 0 &&
    product.offerPrice < product.originalPrice;
  const displayPrice = hasDiscount ? (product.offerPrice as number) : product.originalPrice;
  const pharmaHint = product.activeIngredient || product.scientificName || product.tradeName;

  return (
    <div
      className={`barcode-label-card border border-dashed border-slate-400 rounded-lg bg-white flex flex-col justify-between gap-2 text-right ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div className="space-y-1">
        {showPharmacyName && (
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
            <span className="text-[10px] font-bold text-teal-800 truncate">{pharmacyName}</span>
            <span className="text-[9px] text-slate-500 shrink-0">{product.category}</span>
          </div>
        )}

        <h3
          className={`font-display font-bold text-slate-900 leading-snug line-clamp-2 ${
            compact ? 'text-xs' : 'text-sm'
          }`}
        >
          {product.name}
        </h3>

        {showPharmacology && pharmaHint && (
          <p className="text-[10px] text-slate-600 line-clamp-1">{pharmaHint}</p>
        )}
      </div>

      {showPrice && (
        <div className="flex items-baseline justify-between gap-2 tabular-nums">
          {product.originalPrice > 0 ? (
            <div className="flex items-baseline gap-1.5">
              <span className={`font-bold text-slate-900 ${compact ? 'text-sm' : 'text-base'}`}>
                {displayPrice.toLocaleString('ar-EG')} {product.currency}
              </span>
              {hasDiscount && (
                <span className="text-[10px] text-slate-400 line-through">
                  {product.originalPrice.toLocaleString('ar-EG')}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[11px] font-semibold text-slate-700">حسب التسعيرة</span>
          )}
          {hasDiscount && (
            <span className="text-[10px] font-bold text-teal-800">عرض خاص</span>
          )}
        </div>
      )}

      <div className="pt-1 border-t border-slate-100">
        <BarcodeSvg value={barcodeValue} height={compact ? 38 : 44} />
      </div>
    </div>
  );
}

export function BarcodePrintModal({
  isOpen,
  products,
  pharmacyName,
  onClose,
}: BarcodePrintModalProps) {
  const [sourceMode, setSourceMode] = useState<BarcodeSourceMode>('id');
  const [columns, setColumns] = useState<LabelColumns>(3);
  const [showPharmacyName, setShowPharmacyName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showPharmacology, setShowPharmacology] = useState(true);
  const [itemStates, setItemStates] = useState<Record<string, LabelItemState>>({});
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setItemStates((prev) => {
      const next: Record<string, LabelItemState> = {};
      for (const product of products) {
        next[product.id] = prev[product.id] || {
          selected: true,
          copies: 1,
          customCode: product.barcode || '',
        };
      }
      return next;
    });
  }, [isOpen, products]);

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

  const filteredConfigProducts = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.tradeName || '').toLowerCase().includes(q) ||
        (p.activeIngredient || '').toLowerCase().includes(q)
    );
  }, [products, filterText]);

  const printableStickers = useMemo(() => {
    const list: Array<{
      key: string;
      product: PharmacyProduct;
      barcodeValue: string;
    }> = [];

    for (const product of products) {
      const state = itemStates[product.id];
      if (!state || !state.selected) continue;
      const copies = Math.max(1, Math.min(20, Math.floor(state.copies || 1)));
      const cleanCustom = sanitizeAsciiCode(state.customCode);
      const barcodeValue = cleanCustom || deriveProductBarcodeValue(product, sourceMode);

      for (let i = 0; i < copies; i += 1) {
        list.push({
          key: `${product.id}-copy-${i}`,
          product,
          barcodeValue,
        });
      }
    }
    return list;
  }, [products, itemStates, sourceMode]);

  if (!isOpen) return null;

  const selectedCount = products.filter((p) => itemStates[p.id]?.selected).length;

  const toggleAll = (selected: boolean) => {
    setItemStates((prev) => {
      const next = { ...prev };
      for (const product of products) {
        const current = next[product.id] || { selected: true, copies: 1, customCode: '' };
        next[product.id] = { ...current, selected };
      }
      return next;
    });
  };

  const updateItemState = (productId: string, patch: Partial<LabelItemState>) => {
    setItemStates((prev) => {
      const current = prev[productId] || { selected: true, copies: 1, customCode: '' };
      return {
        ...prev,
        [productId]: { ...current, ...patch },
      };
    });
  };

  const gridColsClass =
    columns === 2
      ? 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
      : columns === 4
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3';

  return (
    <>
      {/* Interactive Configuration & Live A4 Preview Modal (hidden when printing) */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="barcode-print-modal-title"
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
                <Barcode className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="barcode-print-modal-title"
                  className="font-display text-lg sm:text-xl font-bold text-slate-900"
                >
                  تجهيز وطباعة ملصقات الباركود للأرفف
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  توليد باركود Code 128 قياسي لكل صنف بناءً على معرّفه الفريد أو اسمه وجاهز للطباعة على ورق A4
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

          {/* Main Split Body */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-200">
            {/* Configuration Sidebar */}
            <div className="lg:col-span-5 p-5 space-y-5 bg-slate-50/70 overflow-y-auto">
              {/* Settings */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  إعدادات صفحة الطباعة والباركود
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="barcode-source-mode"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      مصدر رمز الباركود
                    </label>
                    <select
                      id="barcode-source-mode"
                      value={sourceMode}
                      onChange={(e) => setSourceMode(e.target.value as BarcodeSourceMode)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    >
                      <option value="id">المعرّف الفريد للصنف (ID / SKU)</option>
                      <option value="numeric">كود رقمي موحد (من الاسم والمعرّف)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="barcode-columns"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      حجم الملصقات في الصفحة (A4)
                    </label>
                    <select
                      id="barcode-columns"
                      value={columns}
                      onChange={(e) => setColumns(Number(e.target.value) as LabelColumns)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    >
                      <option value={2}>عمودان (ملصقات أرفف كبيرة)</option>
                      <option value={3}>٣ أعمدة (ملصقات أرفف قياسية)</option>
                      <option value={4}>٤ أعمدة (ملصقات مدمجة للعبوات)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs font-medium text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPrice}
                      onChange={(e) => setShowPrice(e.target.checked)}
                      className="w-4 h-4 accent-teal-700 rounded"
                    />
                    <span>إظهار السعر</span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPharmacyName}
                      onChange={(e) => setShowPharmacyName(e.target.checked)}
                      className="w-4 h-4 accent-teal-700 rounded"
                    />
                    <span>اسم الصيدلية</span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPharmacology}
                      onChange={(e) => setShowPharmacology(e.target.checked)}
                      className="w-4 h-4 accent-teal-700 rounded"
                    />
                    <span>المادة الفعالة / العلمي</span>
                  </label>
                </div>
              </div>

              {/* Product Selection & Copies */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    اختيار الأصناف ({selectedCount} من {products.length})
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleAll(true)}
                      className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-semibold cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تحديد الكل</span>
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => toggleAll(false)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>إلغاء الكل</span>
                    </button>
                  </div>
                </div>

                <input
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="تصفية الأصناف بالاسم أو المعرّف..."
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-teal-700"
                />

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {filteredConfigProducts.map((product) => {
                    const state = itemStates[product.id] || {
                      selected: true,
                      copies: 1,
                      customCode: '',
                    };
                    const autoCode = deriveProductBarcodeValue(product, sourceMode);

                    return (
                      <div key={product.id} className="p-2.5 space-y-2 bg-white">
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={state.selected}
                              onChange={(e) =>
                                updateItemState(product.id, { selected: e.target.checked })
                              }
                              className="w-4 h-4 accent-teal-700 rounded mt-0.5 shrink-0"
                            />
                            <span className="text-xs font-semibold text-slate-800 leading-snug line-clamp-2">
                              {product.name}
                            </span>
                          </label>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[11px] text-slate-500">النسخ:</span>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              dir="ltr"
                              value={state.copies}
                              disabled={!state.selected}
                              onChange={(e) =>
                                updateItemState(product.id, {
                                  copies: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                                })
                              }
                              aria-label={`عدد نسخ الباركود لصنف ${product.name}`}
                              className="w-14 min-h-[32px] px-1.5 text-xs text-center tabular-nums border border-slate-300 rounded focus:outline-none focus:border-teal-700 disabled:opacity-50"
                            />
                          </div>
                        </div>

                        {state.selected && (
                          <div className="flex items-center gap-2 pr-6">
                            <span className="text-[10px] text-slate-500 shrink-0">الكود:</span>
                            <input
                              type="text"
                              dir="ltr"
                              value={state.customCode}
                              onChange={(e) =>
                                updateItemState(product.id, { customCode: e.target.value })
                              }
                              placeholder={autoCode}
                              aria-label={`رمز الباركود لصنف ${product.name}`}
                              className="flex-1 min-h-[30px] px-2 py-1 text-[11px] font-mono bg-slate-50 border border-slate-200 rounded text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-teal-700"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Printable Sheet Preview */}
            <div className="lg:col-span-7 p-6 bg-slate-100/80 overflow-y-auto">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="font-display text-sm font-bold text-slate-800">
                  معاينة صفحة الطباعة ({printableStickers.length} ملصق جاهز)
                </h3>
                <span className="text-xs text-slate-500">قصّ الملصقات على الخط المتقطع ولصقها على الأرفف</span>
              </div>

              {printableStickers.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
                  <p className="font-display text-base font-bold text-slate-800">
                    لم يتم تحديد أي صنف للطباعة
                  </p>
                  <p className="text-xs text-slate-500">
                    حدد صنفًا واحدًا على الأقل من القائمة الجانبية لمعاينة ملصقات الباركود وطباعتها.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                  <div className={`grid gap-3 ${gridColsClass}`}>
                    {printableStickers.map((sticker) => (
                      <ShelfBarcodeLabel
                        key={sticker.key}
                        product={sticker.product}
                        barcodeValue={sticker.barcodeValue}
                        pharmacyName={pharmacyName}
                        showPharmacyName={showPharmacyName}
                        showPrice={showPrice}
                        showPharmacology={showPharmacology}
                        compact={columns === 4}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
              إجمالي الملصقات في هذه الطباعة: <strong className="text-slate-900">{printableStickers.length}</strong> ملصق
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={printableStickers.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>طباعة صفحة الملصقات (A4)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Print-Only Unclipped Sheet (rendered only during @media print) */}
      <section
        id="barcode-print-sheet"
        dir="rtl"
        aria-label="صفحة طباعة ملصقات الباركود"
        className="hidden print:block bg-white text-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-300 pb-2 mb-4 text-xs text-slate-600">
          <span className="font-bold text-slate-900">{pharmacyName} — ملصقات الباركود للأرفف</span>
          <span className="tabular-nums">إجمالي الملصقات: {printableStickers.length}</span>
        </div>

        <div className={`grid gap-3 ${gridColsClass}`}>
          {printableStickers.map((sticker) => (
            <ShelfBarcodeLabel
              key={`print-${sticker.key}`}
              product={sticker.product}
              barcodeValue={sticker.barcodeValue}
              pharmacyName={pharmacyName}
              showPharmacyName={showPharmacyName}
              showPrice={showPrice}
              showPharmacology={showPharmacology}
              compact={columns === 4}
            />
          ))}
        </div>
      </section>
    </>
  );
}
