import { ChangeEvent, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  CurrencyCode,
  PRODUCT_CATEGORIES,
  PharmacyProduct,
  ProductCategory,
} from '../types/pharmacy';

interface WebSearchItemResult {
  tempId: string;
  queryName: string;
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
  originalPrice: number;
  currency: CurrencyCode;
  quantity: number;
  imageUrl: string;
  sources: Array<{ title: string; uri: string }>;
  googleWebSearchUrl: string;
  status: 'searching' | 'done' | 'error';
  errorMessage?: string;
  added: boolean;
}

interface AdminWebSearchPanelProps {
  onAddProducts: (newProducts: PharmacyProduct[]) => void;
}

export function AdminWebSearchPanel({ onAddProducts }: AdminWebSearchPanelProps) {
  const [rawInput, setRawInput] = useState('');
  const [results, setResults] = useState<WebSearchItemResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [inputError, setInputError] = useState('');

  const parseQueries = (text: string): string[] => {
    const lines = text
      .split(/\r?\n|،|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(lines));
  };

  const fetchSingleItem = async (queryName: string, _tempId: string): Promise<Partial<WebSearchItemResult>> => {
    const fallbackWebUrl = `https://www.google.com/search?q=${encodeURIComponent(
      `${queryName} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
    )}`;

    try {
      const res = await fetch('/api/pharmacy/search-product-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productName: queryName }),
      });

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
        error?: string;
      };

      if (!res.ok) {
        return {
          status: 'error',
          errorMessage: data.error || 'تعذر جلب البيانات الدوائية من الإنترنت.',
          sources: Array.isArray(data.sources) ? data.sources : [],
          googleWebSearchUrl: data.googleWebSearchUrl || fallbackWebUrl,
        };
      }

      return {
        name: queryName,
        scientificName: data.scientificName || '',
        tradeName: data.tradeName || queryName,
        activeIngredient: data.activeIngredient || '',
        composition: data.composition || '',
        indications: data.indications || '',
        dosage: data.dosage || '',
        manufacturer: data.manufacturer || '',
        category:
          data.category && PRODUCT_CATEGORIES.includes(data.category)
            ? data.category
            : 'أدوية وعلاجات',
        specifications:
          data.specifications ||
          data.indications ||
          'منتج صيدلاني — راجع الطبيب أو الصيدلي قبل الاستخدام.',
        sources: Array.isArray(data.sources) ? data.sources : [],
        googleWebSearchUrl: data.googleWebSearchUrl || fallbackWebUrl,
        status: 'done',
      };
    } catch {
      return {
        status: 'error',
        errorMessage: 'تعذر الاتصال بالخادم.',
        googleWebSearchUrl: fallbackWebUrl,
      };
    }
  };

  const handleSearch = async () => {
    const queries = parseQueries(rawInput);
    if (queries.length === 0) {
      setInputError('اكتب اسم علاج واحد أو عدة علاجات (كل صنف في سطر) ثم اضغط زر جلب المعلومات.');
      return;
    }

    setInputError('');
    setIsSearching(true);
    setProgress({ done: 0, total: queries.length });

    const initialCards: WebSearchItemResult[] = queries.map((q, idx) => ({
      tempId: `ws-${Date.now()}-${idx}`,
      queryName: q,
      name: q,
      category: 'أدوية وعلاجات',
      scientificName: '',
      tradeName: '',
      activeIngredient: '',
      composition: '',
      indications: '',
      dosage: '',
      manufacturer: '',
      specifications: '',
      originalPrice: 0,
      currency: 'ر.ي',
      quantity: 10,
      imageUrl: '',
      sources: [],
      googleWebSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `${q} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
      )}`,
      status: 'searching',
      added: false,
    }));

    setResults(initialCards);

    let completed = 0;
    for (let i = 0; i < initialCards.length; i += 2) {
      const chunk = initialCards.slice(i, i + 2);
      await Promise.all(
        chunk.map(async (card) => {
          const patch = await fetchSingleItem(card.queryName, card.tempId);
          completed += 1;
          setProgress({ done: completed, total: initialCards.length });
          setResults((prev) =>
            prev.map((item) => (item.tempId === card.tempId ? { ...item, ...patch } : item))
          );
        })
      );
    }

    setIsSearching(false);
  };

  const updateField = <K extends keyof WebSearchItemResult>(
    tempId: string,
    field: K,
    value: WebSearchItemResult[K]
  ) => {
    setResults((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, [field]: value } : item))
    );
  };

  const handleLocalImageUpload = (tempId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField(tempId, 'imageUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toPharmacyProduct = (item: WebSearchItemResult, offset = 0): PharmacyProduct => ({
    id: `prod-web-${Date.now()}-${offset}-${Math.random().toString(36).slice(2, 6)}`,
    name: item.name.trim() || item.queryName,
    category: item.category,
    scientificName: item.scientificName.trim(),
    tradeName: item.tradeName.trim(),
    activeIngredient: item.activeIngredient.trim(),
    composition: item.composition.trim(),
    indications: item.indications.trim(),
    dosage: item.dosage.trim(),
    manufacturer: item.manufacturer.trim(),
    specifications:
      item.specifications.trim() ||
      item.indications.trim() ||
      'منتج صيدلاني — استشر الصيدلي قبل الاستخدام.',
    originalPrice: Number(item.originalPrice) > 0 ? Number(item.originalPrice) : 0,
    currency: item.currency,
    quantity: Math.max(0, Math.floor(Number(item.quantity) || 0)),
    imageUrl: item.imageUrl.trim(),
    createdAt: Date.now() - offset,
  });

  const handleAddSingle = (tempId: string) => {
    const target = results.find((r) => r.tempId === tempId);
    if (!target || target.added) return;
    onAddProducts([toPharmacyProduct(target, 0)]);
    updateField(tempId, 'added', true);
  };

  const pendingToAdd = results.filter((r) => !r.added && r.status !== 'searching');

  const handleAddAll = () => {
    if (pendingToAdd.length === 0) return;
    const ready = pendingToAdd.map((item, idx) => toPharmacyProduct(item, idx));
    onAddProducts(ready);
    setResults((prev) =>
      prev.map((item) =>
        pendingToAdd.some((p) => p.tempId === item.tempId) ? { ...item, added: true } : item
      )
    );
  };

  return (
    <section
      id="admin-web-search"
      aria-labelledby="admin-web-search-title"
      className="bg-slate-50 border-b border-slate-200 py-8"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Panel Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2
                id="admin-web-search-title"
                className="font-display text-xl sm:text-2xl font-bold text-slate-900"
              >
                البحث الدوائي السريع (المادة الفعالة، التركيبة، لمن يُستخدم، وطريقة الاستخدام)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                سجّل اسم علاج واحد أو عدة علاجات (كل صنف في سطر) لجلب المادة الفعالة والتركيبة ولمن يُستخدم وطريقة الاستخدام تلقائيًا، ويمكنك إرفاق صورة كل علاج من جهازك قبل إضافته للمتجر.
              </p>
            </div>
          </div>

          {inputError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
            >
              {inputError}
            </div>
          )}

          <div className="space-y-3">
            <label htmlFor="admin-multi-search-input" className="block text-sm font-semibold text-slate-800">
              أسماء الأصناف المطلوب البحث عنها (صنف واحد أو عدة أصناف في أسطر منفصلة)
            </label>
            <textarea
              id="admin-multi-search-input"
              rows={3}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder={'مثال:\nPanadol Extra\nAugmentin 1g\nسيتافيل غسول للبشرة الدهنية'}
              className="w-full px-4 py-3 text-sm bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleSearch()}
                  disabled={isSearching}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {isSearching ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isSearching
                      ? `جاري جلب المعلومات (${progress.done} من ${progress.total})...`
                      : 'جلب المعلومات الدوائية'}
                  </span>
                </button>

                {results.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setResults([]);
                      setRawInput('');
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>مسح النتائج</span>
                  </button>
                )}
              </div>

              {pendingToAdd.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddAll}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>إضافة الكل للمتجر ({pendingToAdd.length})</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Search Result Cards */}
        {results.length > 0 && (
          <div className="space-y-4">
            {results.map((item) => (
              <div
                key={item.tempId}
                className={`bg-white border rounded-2xl p-5 transition-colors ${
                  item.added ? 'border-teal-300 bg-teal-50/30' : 'border-slate-200'
                }`}
              >
                {item.status === 'searching' ? (
                  <div className="flex items-center gap-3 py-6 justify-center text-sm text-teal-800 font-medium">
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                    <span>جاري البحث في الإنترنت عن «{item.queryName}»...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Manual Image Upload + Web Text Link */}
                    <div className="lg:col-span-4 space-y-3">
                      <div className="aspect-[4/3] rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            onError={() => updateField(item.tempId, 'imageUrl', '')}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1.5 p-4 text-center text-slate-400">
                            <ImageIcon className="w-8 h-8" aria-hidden="true" />
                            <span className="text-xs text-slate-500">
                              ارفع صورة العلاج من جهازك أو الصق رابطها أدناه
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>رفع صورة من جهازك</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleLocalImageUpload(item.tempId, e)}
                            className="sr-only"
                          />
                        </label>

                        <a
                          href={item.googleWebSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg"
                        >
                          <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                          <span>بحث دوائي (Chrome)</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                      </div>

                      <input
                        type="url"
                        dir="ltr"
                        value={item.imageUrl.startsWith('data:') ? '' : item.imageUrl}
                        onChange={(e) => updateField(item.tempId, 'imageUrl', e.target.value)}
                        placeholder="أو الصق رابط صورة العلاج هنا..."
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    {/* Pharmacological Fields */}
                    <div className="lg:col-span-8 space-y-3">
                      {item.errorMessage && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                          {item.errorMessage}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            اسم الصنف
                          </label>
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateField(item.tempId, 'name', e.target.value)}
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            الاسم العلمي
                          </label>
                          <input
                            type="text"
                            value={item.scientificName}
                            onChange={(e) => updateField(item.tempId, 'scientificName', e.target.value)}
                            placeholder="الاسم العلمي"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            الاسم التجاري
                          </label>
                          <input
                            type="text"
                            value={item.tradeName}
                            onChange={(e) => updateField(item.tempId, 'tradeName', e.target.value)}
                            placeholder="الاسم التجاري"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            المادة الفعالة
                          </label>
                          <input
                            type="text"
                            value={item.activeIngredient}
                            onChange={(e) => updateField(item.tempId, 'activeIngredient', e.target.value)}
                            placeholder="المادة الفعالة"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            التركيبة والتركيز
                          </label>
                          <input
                            type="text"
                            value={item.composition}
                            onChange={(e) => updateField(item.tempId, 'composition', e.target.value)}
                            placeholder="التركيبة"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            الشركة المصنعة
                          </label>
                          <input
                            type="text"
                            value={item.manufacturer}
                            onChange={(e) => updateField(item.tempId, 'manufacturer', e.target.value)}
                            placeholder="الشركة المصنعة"
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            لمن يُستخدم (دواعي الاستخدام)
                          </label>
                          <textarea
                            rows={2}
                            value={item.indications}
                            onChange={(e) => updateField(item.tempId, 'indications', e.target.value)}
                            className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 leading-relaxed"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            طريقة الاستخدام والجرعة
                          </label>
                          <textarea
                            rows={2}
                            value={item.dosage}
                            onChange={(e) => updateField(item.tempId, 'dosage', e.target.value)}
                            className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 leading-relaxed"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            التصنيف
                          </label>
                          <select
                            value={item.category}
                            onChange={(e) =>
                              updateField(item.tempId, 'category', e.target.value as ProductCategory)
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
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            الكمية
                          </label>
                          <input
                            type="number"
                            min="0"
                            dir="ltr"
                            value={item.quantity}
                            onChange={(e) =>
                              updateField(item.tempId, 'quantity', Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            السعر
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            dir="ltr"
                            value={item.originalPrice}
                            onChange={(e) =>
                              updateField(item.tempId, 'originalPrice', Number(e.target.value) || 0)
                            }
                            className="w-full min-h-[38px] px-3 py-1.5 text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            العملة
                          </label>
                          <select
                            value={item.currency}
                            onChange={(e) =>
                              updateField(item.tempId, 'currency', e.target.value as CurrencyCode)
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                          >
                            {CURRENCY_OPTIONS.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.code}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          {item.sources.length > 0 && <span>مصادر البحث:</span>}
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

                        {item.added ? (
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800">
                            <CheckCircle2 className="w-4 h-4 text-teal-700" aria-hidden="true" />
                            <span>تمت الإضافة للمتجر</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddSingle(item.tempId)}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>إضافة للمتجر</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
