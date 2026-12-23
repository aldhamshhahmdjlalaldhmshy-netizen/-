import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  CurrencyCode,
  PRODUCT_CATEGORIES,
  PharmacyProduct,
  ProductCategory,
} from '../types/pharmacy';

interface ExtractedPdfItem {
  tempId: string;
  selected: boolean;
  name: string;
  category: ProductCategory;
  scientificName: string;
  tradeName: string;
  activeIngredient: string;
  composition: string;
  indications: string;
  dosage: string;
  manufacturer: string;
  specifications: string;
  purchasePrice: number;
  originalPrice: number;
  offerPrice?: number;
  currency: CurrencyCode;
  quantity: number;
  searchQuery: string;
  imageUrl: string;
  sources: Array<{ title: string; uri: string }>;
  googleWebSearchUrl: string;
  infoStatus: 'idle' | 'searching' | 'found' | 'not-found' | 'error';
}

interface RawPdfApiProduct {
  tempId: string;
  name: string;
  category: ProductCategory;
  scientificName?: string;
  tradeName?: string;
  activeIngredient?: string;
  composition?: string;
  indications?: string;
  dosage?: string;
  manufacturer: string;
  specifications: string;
  purchasePrice?: number;
  originalPrice: number;
  offerPrice?: number;
  currency: CurrencyCode;
  quantity: number;
  searchQuery: string;
}

function computeSellingPrice(
  purchasePrice: number,
  applyMarkup: boolean,
  markupPercent: number
): number {
  const safePurchase = Number.isFinite(purchasePrice) && purchasePrice > 0 ? purchasePrice : 0;
  if (safePurchase === 0) return 0;
  if (!applyMarkup) return safePurchase;
  const safePercent = Number.isFinite(markupPercent) ? Math.max(0, markupPercent) : 0;
  return Math.round(safePurchase * (1 + safePercent / 100) * 100) / 100;
}

/**
 * خطوة معالجة الأسعار: قراءة سعر الشراء من ملف PDF وإضافة نسبة الربح (20% افتراضيًا)
 * لتوليد سعر البيع النهائي قبل الحفظ في قائمة المنتجات.
 */
function processPdfPurchasePricing(
  rawProducts: RawPdfApiProduct[],
  applyMarkup: boolean,
  markupPercent: number
): ExtractedPdfItem[] {
  return rawProducts.map<ExtractedPdfItem>((p) => {
    const queryStr = `${p.name} ${p.manufacturer || ''}`.trim();
    const rawPurchase =
      Number(p.purchasePrice) > 0
        ? Number(p.purchasePrice)
        : Number(p.originalPrice) > 0
        ? Number(p.originalPrice)
        : 0;
    const finalSellingPrice = computeSellingPrice(rawPurchase, applyMarkup, markupPercent);

    return {
      tempId: p.tempId,
      selected: true,
      name: p.name,
      category: PRODUCT_CATEGORIES.includes(p.category) ? p.category : 'أدوية وعلاجات',
      scientificName: p.scientificName || '',
      tradeName: p.tradeName || '',
      activeIngredient: p.activeIngredient || '',
      composition: p.composition || '',
      indications: p.indications || '',
      dosage: p.dosage || '',
      manufacturer: p.manufacturer || '',
      specifications: p.specifications,
      purchasePrice: rawPurchase,
      originalPrice: finalSellingPrice,
      offerPrice: applyMarkup ? undefined : p.offerPrice,
      currency: p.currency === 'ر.س' ? 'ر.س' : 'ر.ي',
      quantity: p.quantity,
      searchQuery: p.searchQuery || p.name,
      imageUrl: '',
      sources: [],
      googleWebSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${queryStr} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
      )}`,
      infoStatus: 'idle',
    };
  });
}

interface PdfImportModalProps {
  isOpen: boolean;
  canManagePricing?: boolean;
  onClose: () => void;
  onImportProducts: (newProducts: PharmacyProduct[]) => void;
}

export function PdfImportModal({
  isOpen,
  canManagePricing = true,
  onClose,
  onImportProducts,
}: PdfImportModalProps) {
  const [fileName, setFileName] = useState('');
  const [parsingPdf, setParsingPdf] = useState(false);
  const [parseError, setParseError] = useState('');
  const [items, setItems] = useState<ExtractedPdfItem[]>([]);
  const [applyMarkup, setApplyMarkup] = useState(true);
  const [markupPercent, setMarkupPercent] = useState(20);
  const markupConfigRef = useRef({ applyMarkup: true, markupPercent: 20 });
  markupConfigRef.current = { applyMarkup, markupPercent };
  const [batchSearching, setBatchSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState({ done: 0, total: 0 });
  const abortBatchRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      abortBatchRef.current = true;
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const searchSingleItemPharmaInfo = async (
    item: ExtractedPdfItem
  ): Promise<Partial<ExtractedPdfItem>> => {
    const queryStr = `${item.name} ${item.manufacturer}`.trim();
    const fallbackWebUrl = `https://www.google.com/search?q=${encodeURIComponent(
      `${queryStr} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
    )}`;

    try {
      const res = await fetch('/api/pharmacy/search-product-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: item.name,
          searchQuery: item.searchQuery,
          manufacturer: item.manufacturer,
        }),
      });

      if (!res.ok) {
        return {
          infoStatus: 'error',
          googleWebSearchUrl: fallbackWebUrl,
        };
      }

      const data = (await res.json()) as {
        scientificName?: string;
        tradeName?: string;
        activeIngredient?: string;
        composition?: string;
        indications?: string;
        dosage?: string;
        manufacturer?: string;
        category?: ProductCategory;
        specifications?: string;
        sources?: Array<{ title: string; uri: string }>;
        googleWebSearchUrl?: string;
      };

      const hasPharmaInfo = Boolean(
        data.activeIngredient || data.composition || data.indications || data.dosage || data.tradeName
      );
      return {
        scientificName: data.scientificName || item.scientificName,
        tradeName: data.tradeName || item.tradeName,
        activeIngredient: data.activeIngredient || item.activeIngredient,
        composition: data.composition || item.composition,
        indications: data.indications || item.indications,
        dosage: data.dosage || item.dosage,
        manufacturer: data.manufacturer || item.manufacturer,
        specifications: data.specifications || item.specifications,
        category:
          data.category && PRODUCT_CATEGORIES.includes(data.category)
            ? data.category
            : item.category,
        sources: Array.isArray(data.sources) ? data.sources : [],
        googleWebSearchUrl: data.googleWebSearchUrl || fallbackWebUrl,
        infoStatus: hasPharmaInfo ? 'found' : 'not-found',
      };
    } catch {
      return {
        infoStatus: 'error',
        googleWebSearchUrl: fallbackWebUrl,
      };
    }
  };

  const runBatchWebSearch = async (targetItems: ExtractedPdfItem[]) => {
    if (targetItems.length === 0) return;
    abortBatchRef.current = false;
    setBatchSearching(true);
    setSearchProgress({ done: 0, total: targetItems.length });

    let completed = 0;
    for (let i = 0; i < targetItems.length; i += 2) {
      if (abortBatchRef.current) break;
      const chunk = targetItems.slice(i, i + 2);

      setItems((prev) =>
        prev.map((p) =>
          chunk.some((c) => c.tempId === p.tempId) ? { ...p, infoStatus: 'searching' } : p
        )
      );

      await Promise.all(
        chunk.map(async (item) => {
          if (abortBatchRef.current) return;
          const result = await searchSingleItemPharmaInfo(item);
          completed += 1;
          setSearchProgress({ done: completed, total: targetItems.length });
          setItems((prev) =>
            prev.map((p) => (p.tempId === item.tempId ? { ...p, ...result } : p))
          );
        })
      );
    }

    setBatchSearching(false);
  };

  const handlePdfUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|heic|bmp)$/i.test(lowerName);

    if (!isPdf && !isImage) {
      setParseError('يرجى اختيار ملف PDF أو صورة قائمة (JPG / PNG).');
      return;
    }

    setFileName(file.name);
    setParseError('');
    setParsingPdf(true);
    setItems([]);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultDataUrl = typeof reader.result === 'string' ? reader.result : '';
        const res = await fetch('/api/pharmacy/import-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || (isPdf ? 'application/pdf' : 'image/jpeg'),
            pdfBase64: resultDataUrl,
          }),
        });

        const payload = (await res.json()) as {
          products?: RawPdfApiProduct[];
          error?: string;
        };

        if (!res.ok) {
          setParseError(payload.error || 'تعذر قراءة ملف PDF.');
          setParsingPdf(false);
          return;
        }

        const { applyMarkup: currentApplyMarkup, markupPercent: currentMarkupPercent } =
          markupConfigRef.current;

        const extracted = processPdfPurchasePricing(
          payload.products || [],
          currentApplyMarkup,
          currentMarkupPercent
        );

        if (extracted.length === 0) {
          setParseError(
            'لم يتم العثور على أسماء أصناف واضحة داخل الملف. إذا كان مصورًا عبر CamScanner تأكد من وضوح النص والإضاءة أو جرّب رفع صورة الصفحة مباشرة.'
          );
          setParsingPdf(false);
          return;
        }

        setItems(extracted);
        setParsingPdf(false);
        void runBatchWebSearch(extracted);
      } catch {
        setParseError('حدث خطأ أثناء الاتصال بالخادم لتحليل ملف PDF.');
        setParsingPdf(false);
      }
    };
    reader.onerror = () => {
      setParseError('تعذر قراءة ملف PDF من جهازك.');
      setParsingPdf(false);
    };
    reader.readAsDataURL(file);
  };

  const handleRetrySingleItem = async (tempId: string) => {
    const target = items.find((i) => i.tempId === tempId);
    if (!target) return;
    setItems((prev) =>
      prev.map((i) => (i.tempId === tempId ? { ...i, infoStatus: 'searching' } : i))
    );
    const result = await searchSingleItemPharmaInfo(target);
    setItems((prev) => prev.map((i) => (i.tempId === tempId ? { ...i, ...result } : i)));
  };

  const handleLocalImageForItem = (tempId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        setItems((prev) =>
          prev.map((i) =>
            i.tempId === tempId ? { ...i, imageUrl: dataUrl } : i
          )
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const updateItemField = <K extends keyof ExtractedPdfItem>(
    tempId: string,
    field: K,
    value: ExtractedPdfItem[K]
  ) => {
    setItems((prev) => prev.map((i) => (i.tempId === tempId ? { ...i, [field]: value } : i)));
  };

  const handlePurchasePriceChange = (tempId: string, rawPurchase: number) => {
    const cleanPurchase = Number.isFinite(rawPurchase) && rawPurchase >= 0 ? rawPurchase : 0;
    setItems((prev) =>
      prev.map((i) =>
        i.tempId === tempId
          ? {
              ...i,
              purchasePrice: cleanPurchase,
              originalPrice: computeSellingPrice(cleanPurchase, applyMarkup, markupPercent),
            }
          : i
      )
    );
  };

  const handleToggleMarkup = (enabled: boolean) => {
    setApplyMarkup(enabled);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        originalPrice: computeSellingPrice(i.purchasePrice, enabled, markupPercent),
        offerPrice: enabled ? undefined : i.offerPrice,
      }))
    );
  };

  const handleMarkupPercentChange = (nextPercent: number) => {
    const cleanPercent = Number.isFinite(nextPercent) ? Math.max(0, Math.min(500, nextPercent)) : 0;
    setMarkupPercent(cleanPercent);
    if (applyMarkup) {
      setItems((prev) =>
        prev.map((i) => ({
          ...i,
          originalPrice: computeSellingPrice(i.purchasePrice, true, cleanPercent),
          offerPrice: undefined,
        }))
      );
    }
  };

  const handleReapplyMarkupAll = () => {
    setApplyMarkup(true);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        originalPrice: computeSellingPrice(i.purchasePrice, true, markupPercent),
        offerPrice: undefined,
      }))
    );
  };

  const selectedItems = items.filter((i) => i.selected && i.name.trim());
  const pricedSelectedCount = selectedItems.filter((i) => i.purchasePrice > 0).length;
  const totalPurchaseCost =
    Math.round(selectedItems.reduce((sum, i) => sum + (Number(i.purchasePrice) || 0), 0) * 100) / 100;
  const totalSellingValue =
    Math.round(selectedItems.reduce((sum, i) => sum + (Number(i.originalPrice) || 0), 0) * 100) / 100;
  const totalMarkupMargin = Math.round((totalSellingValue - totalPurchaseCost) * 100) / 100;

  const handleConfirmImport = () => {
    if (selectedItems.length === 0) return;
    const baseTime = Date.now();
    const readyProducts: PharmacyProduct[] = selectedItems.map((item, idx) => {
      const safePurchase = Number(item.purchasePrice) > 0 ? Number(item.purchasePrice) : 0;
      const computedSelling =
        Number(item.originalPrice) > 0
          ? Number(item.originalPrice)
          : computeSellingPrice(safePurchase, applyMarkup, markupPercent);

      return {
        id: `prod-pdf-${baseTime}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        name: item.name.trim(),
        category: item.category,
        scientificName: item.scientificName.trim(),
        tradeName: item.tradeName.trim(),
        activeIngredient: item.activeIngredient.trim(),
        composition: item.composition.trim(),
        indications: item.indications.trim(),
        dosage: item.dosage.trim(),
        manufacturer: item.manufacturer.trim(),
        specifications: item.specifications.trim(),
        purchasePrice: safePurchase > 0 ? safePurchase : undefined,
        originalPrice: computedSelling,
        offerPrice:
          item.offerPrice && Number(item.offerPrice) > 0 && Number(item.offerPrice) < computedSelling
            ? Number(item.offerPrice)
            : undefined,
        currency: item.currency,
        quantity: Math.max(0, Math.floor(Number(item.quantity) || 0)),
        imageUrl: item.imageUrl.trim(),
        createdAt: baseTime - idx,
      };
    });

    onImportProducts(readyProducts);
    setItems([]);
    setFileName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-import-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <h2 id="pdf-import-modal-title" className="font-display text-lg sm:text-xl font-bold text-slate-900">
              استيراد PDF وجلب المادة الفعالة والتركيبة وطريقة الاستخدام
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              استخراج الأصناف تلقائيًا من ملف الصيدلية وجلب المادة الفعالة والتركيبة ولمن يُستخدم وطريقة الاستخدام
            </p>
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Step 1: PDF File Upload */}
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-slate-900">
                  ١. اختر ملف PDF الخاص بنظام الصيدلية
                </h3>
                <p className="text-xs text-slate-600">
                  يستخرج النظام أسماء الأصناف ثم يجلب تلقائيًا المادة الفعالة والتركيبة ولمن يُستخدم وطريقة الاستخدام، مع إمكانية رفع صورة كل علاج من جهازك.
                </p>
              </div>

              <label
                htmlFor="pharmacy-pdf-upload"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {parsingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{parsingPdf ? 'جاري قراءة الملف (OCR)...' : 'اختيار PDF أو صورة'}</span>
              </label>
              <input
                id="pharmacy-pdf-upload"
                type="file"
                accept="application/pdf,.pdf,image/*"
                onChange={handlePdfUpload}
                disabled={parsingPdf}
                className="sr-only"
              />
            </div>

            <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyMarkup}
                  disabled={!canManagePricing}
                  onChange={(e) => handleToggleMarkup(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 rounded disabled:opacity-50"
                />
                <span>إضافة نسبة ربح تلقائية فوق سعر الشراء الموجود في الليستا</span>
              </label>

              <div className="flex items-center gap-2">
                <label htmlFor="pdf-markup-percent" className="text-xs font-semibold text-slate-600">
                  النسبة المضافة:
                </label>
                <div className="relative w-24">
                  <input
                    id="pdf-markup-percent"
                    type="number"
                    min={0}
                    max={500}
                    step="1"
                    dir="ltr"
                    disabled={!applyMarkup || !canManagePricing}
                    value={markupPercent}
                    onChange={(e) => handleMarkupPercentChange(Number(e.target.value))}
                    className="w-full min-h-[36px] pl-6 pr-2.5 py-1 text-sm font-bold tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 disabled:opacity-50"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                    %
                  </span>
                </div>
              </div>
            </div>

            {fileName && (
              <div className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                <FileText className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>الملف المختار: <strong className="font-semibold">{fileName}</strong></span>
              </div>
            )}

            {parseError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
              >
                {parseError}
              </div>
            )}
          </div>

          {/* Step 2: Purchase Price Processing (+20% Markup Step) */}
          {items.length > 0 && (
            <div className="p-4 sm:p-5 bg-teal-50/70 border border-teal-200 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Calculator className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                      ٢. معالجة أسعار الشراء وتوليد سعر البيع النهائي (+{applyMarkup ? markupPercent : 0}%)
                    </h3>
                    <p className="text-xs text-slate-600">
                      تمت قراءة سعر الشراء من الملف ({pricedSelectedCount} من {selectedItems.length} صنف محدد) وحساب سعر البيع النهائي تلقائيًا قبل الحفظ في قائمة المنتجات.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReapplyMarkupAll}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-white hover:bg-teal-100 text-teal-800 border border-teal-300 rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>إعادة احتساب (+{markupPercent}%) للجميع</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 bg-white border border-teal-100 rounded-lg">
                  <span className="text-slate-500 block">إجمالي سعر الشراء (من الملف)</span>
                  <strong className="text-sm sm:text-base font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {totalPurchaseCost.toLocaleString('en-US')} {selectedItems[0]?.currency || 'ر.ي'}
                  </strong>
                </div>
                <div className="p-3 bg-white border border-teal-100 rounded-lg">
                  <span className="text-slate-500 block">
                    الزيادة التلقائية ({applyMarkup ? `+${markupPercent}%` : 'معطلة'})
                  </span>
                  <strong className="text-sm sm:text-base font-bold text-teal-800 tabular-nums mt-0.5 block">
                    +{totalMarkupMargin.toLocaleString('en-US')} {selectedItems[0]?.currency || 'ر.ي'}
                  </strong>
                </div>
                <div className="p-3 bg-teal-700 text-white rounded-lg">
                  <span className="text-teal-100 block">إجمالي سعر البيع النهائي</span>
                  <strong className="text-sm sm:text-base font-bold tabular-nums mt-0.5 block">
                    {totalSellingValue.toLocaleString('en-US')} {selectedItems[0]?.currency || 'ر.ي'}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Extracted Items & Web Search Results */}
          {items.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="space-y-0.5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    ٣. مراجعة الأصناف ونتائج البحث قبل الحفظ ({items.length} صنف)
                  </h3>
                  {batchSearching ? (
                    <p className="text-xs text-teal-800 font-medium flex items-center gap-1.5 tabular-nums">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      <span>
                        جاري جلب المادة الفعالة والتركيبة وطريقة الاستخدام ({searchProgress.done} من {searchProgress.total})...
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">
                      راجع المعلومات الدوائية وأسعار البيع النهائية المولدة وأرفق الصور من جهازك ثم اضغط استيراد.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {batchSearching ? (
                    <button
                      type="button"
                      onClick={() => {
                        abortBatchRef.current = true;
                        setBatchSearching(false);
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
                    >
                      إيقاف البحث
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void runBatchWebSearch(items)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>تحديث البحث للجميع</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {items.map((item) => (
                  <div
                    key={item.tempId}
                    className={`p-4 border rounded-xl transition-colors ${
                      item.selected ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200 opacity-65'
                    }`}
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      {/* Image Preview & Chrome Links */}
                      <div className="lg:col-span-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={(e) => updateItemField(item.tempId, 'selected', e.target.checked)}
                              className="w-4 h-4 accent-teal-700 rounded"
                            />
                            <span>تضمين في الاستيراد</span>
                          </label>

                          {item.infoStatus === 'searching' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                              <span>جاري الجلب...</span>
                            </span>
                          )}
                          {item.infoStatus === 'found' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>تم جلب البيانات</span>
                            </span>
                          )}
                        </div>

                        <div className="aspect-[4/3] rounded-lg border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              onError={() => updateItemField(item.tempId, 'imageUrl', '')}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-1.5 p-3 text-center text-slate-400">
                              <ImageIcon className="w-7 h-7" aria-hidden="true" />
                              <span className="text-[11px] text-slate-500">
                                ارفع صورة العلاج من جهازك أو الصق رابطها
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleRetrySingleItem(item.tempId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>جلب المعلومات</span>
                          </button>

                          <a
                            href={item.googleWebSearchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded"
                          >
                            <Globe className="w-3 h-3 shrink-0 text-teal-700" aria-hidden="true" />
                            <span>بحث التركيبة (Chrome)</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>

                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded cursor-pointer">
                            <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>رفع صورة</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleLocalImageForItem(item.tempId, e)}
                              className="sr-only"
                            />
                          </label>
                        </div>

                        <input
                          type="url"
                          dir="ltr"
                          value={item.imageUrl.startsWith('data:') ? '' : item.imageUrl}
                          onChange={(e) => updateItemField(item.tempId, 'imageUrl', e.target.value)}
                          placeholder="أو الصق رابط الصورة هنا..."
                          className="w-full min-h-[36px] px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-teal-700"
                        />
                      </div>

                      {/* Editable Pharmacological & Inventory Fields */}
                      <div className="lg:col-span-8 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              اسم الصنف
                            </label>
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) => updateItemField(item.tempId, 'name', e.target.value)}
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              الاسم التجاري
                            </label>
                            <input
                              type="text"
                              value={item.tradeName}
                              onChange={(e) => updateItemField(item.tempId, 'tradeName', e.target.value)}
                              placeholder="الاسم التجاري"
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              المادة الفعالة
                            </label>
                            <input
                              type="text"
                              value={item.activeIngredient}
                              onChange={(e) =>
                                updateItemField(item.tempId, 'activeIngredient', e.target.value)
                              }
                              placeholder="المادة الفعالة"
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              الشركة المصنعة
                            </label>
                            <input
                              type="text"
                              value={item.manufacturer}
                              onChange={(e) => updateItemField(item.tempId, 'manufacturer', e.target.value)}
                              placeholder="اختياري"
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            الاسم العلمي
                          </label>
                          <input
                            type="text"
                            value={item.scientificName}
                            onChange={(e) => updateItemField(item.tempId, 'scientificName', e.target.value)}
                            placeholder="الاسم العلمي"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            التركيبة والتركيز
                          </label>
                          <input
                            type="text"
                            value={item.composition}
                            onChange={(e) => updateItemField(item.tempId, 'composition', e.target.value)}
                            placeholder="التركيبة الكاملة والتركيز"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              لمن يُستخدم (دواعي الاستخدام)
                            </label>
                            <textarea
                              rows={2}
                              value={item.indications}
                              onChange={(e) => updateItemField(item.tempId, 'indications', e.target.value)}
                              className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 leading-relaxed"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              طريقة الاستخدام والجرعة
                            </label>
                            <textarea
                              rows={2}
                              value={item.dosage}
                              onChange={(e) => updateItemField(item.tempId, 'dosage', e.target.value)}
                              className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 leading-relaxed"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              التصنيف
                            </label>
                            <select
                              value={item.category}
                              onChange={(e) =>
                                updateItemField(item.tempId, 'category', e.target.value as ProductCategory)
                              }
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                            >
                              {PRODUCT_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              الكمية
                            </label>
                            <input
                              type="number"
                              min="0"
                              dir="ltr"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItemField(item.tempId, 'quantity', Math.max(0, Number(e.target.value) || 0))
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              سعر الشراء (الليستا)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              dir="ltr"
                              disabled={!canManagePricing}
                              value={item.purchasePrice}
                              onChange={(e) =>
                                handlePurchasePriceChange(item.tempId, Number(e.target.value) || 0)
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm tabular-nums bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-teal-800 mb-1">
                              {applyMarkup
                                ? `سعر البيع (+${markupPercent}%)`
                                : 'سعر البيع الأساسي'}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              dir="ltr"
                              disabled={!canManagePricing}
                              value={item.originalPrice}
                              onChange={(e) =>
                                updateItemField(item.tempId, 'originalPrice', Number(e.target.value) || 0)
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 text-sm font-bold tabular-nums text-teal-900 bg-teal-50/60 border border-teal-300 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </div>

                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              العملة
                            </label>
                            <select
                              disabled={!canManagePricing}
                              value={item.currency}
                              onChange={(e) =>
                                updateItemField(item.tempId, 'currency', e.target.value as CurrencyCode)
                              }
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-100 disabled:text-slate-400"
                            >
                              {CURRENCY_OPTIONS.map((opt) => (
                                <option key={opt.code} value={opt.code}>
                                  {opt.code}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {item.purchasePrice > 0 && (
                          <div className="px-3 py-1.5 bg-teal-50/60 border border-teal-200/80 rounded-lg text-[11px] text-teal-900 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                            <span>
                              معادلة التسعير: سعر الشراء ({item.purchasePrice.toLocaleString('en-US')})
                              {applyMarkup
                                ? ` + ${markupPercent}% (+${(
                                    Math.round((item.originalPrice - item.purchasePrice) * 100) / 100
                                  ).toLocaleString('en-US')})`
                                : ' (بدون زيادة)'}
                            </span>
                            <strong className="font-bold">
                              سعر البيع النهائي: {item.originalPrice.toLocaleString('en-US')} {item.currency}
                            </strong>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            مواصفات المنتج وطريقة الاستخدام
                          </label>
                          <textarea
                            rows={2}
                            value={item.specifications}
                            onChange={(e) => updateItemField(item.tempId, 'specifications', e.target.value)}
                            className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 leading-relaxed"
                          />
                        </div>

                        {item.sources.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>مصادر البحث:</span>
                            {item.sources.slice(0, 3).map((src) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-teal-700 hover:underline truncate max-w-[180px]"
                              >
                                {src.title}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm text-slate-600 tabular-nums">
            {items.length > 0
              ? `تم تحديد ${selectedItems.length} من أصل ${items.length} صنف للاستيراد`
              : 'ارفع ملف PDF لبدء استخراج الأصناف والبحث عن صورها ومعلوماتها الدوائية'}
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0 || parsingPdf}
              onClick={handleConfirmImport}
              className="min-h-[44px] px-6 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              استيراد {selectedItems.length} صنف إلى المتجر
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
