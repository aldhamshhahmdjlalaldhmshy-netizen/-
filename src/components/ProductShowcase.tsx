import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Barcode,
  CalendarX2,
  DatabaseBackup,
  Download,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Heart,
  Package,
  Plus,
  RotateCcw,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { FULL_ADMIN_PERMISSIONS } from '../data/pharmacyDefaults';
import {
  CompletedSaleOrder,
  OrderCartItem,
  PRODUCT_CATEGORIES,
  PharmacistPermissions,
  PharmacyProduct,
  ProductCategory,
} from '../types/pharmacy';
import {
  SEARCH_SCOPE_OPTIONS,
  SearchScope,
  evaluateProductSearch,
} from '../utils/productSearch';
import { isProductExpired, isProductLowStock } from '../utils/stockAlerts';
import { ProductCard } from './ProductCard';
import { SalesReportsPanel } from './SalesReportsPanel';

export type AdminStatusTab = 'all' | 'lowStock' | 'expired' | 'salesReports';

interface ProductShowcaseProps {
  products: PharmacyProduct[];
  canManage: boolean;
  permissions?: PharmacistPermissions;
  defaultMinThreshold: number;
  favoriteIds: string[];
  cartItems: OrderCartItem[];
  activeAdminTab?: AdminStatusTab;
  onAdminTabChange?: (tab: AdminStatusTab) => void;
  completedOrders?: CompletedSaleOrder[];
  onRecordCompletedOrder?: (
    order: CompletedSaleOrder,
    deductInventory?: boolean
  ) => void;
  onDeleteCompletedOrder?: (orderId: string) => void;
  onArchiveOldOrders?: (
    remainingOrders: CompletedSaleOrder[],
    summary: {
      archivedCount: number;
      filename: string;
      monthsAgo: number;
      purgedFromDb: boolean;
    }
  ) => void;
  onResetSampleOrders?: () => void;
  pharmacyName?: string;
  onToggleFavorite: (id: string) => void;
  onAddToCart: (id: string) => void;
  onOpenFavoritesModal: () => void;
  onOpenProformaModal: () => void;
  onOpenAddModal: () => void;
  onOpenPdfImport: () => void;
  onOpenBarcodePrint: (targetProducts: PharmacyProduct[]) => void;
  onOpenBarcodeScanner: () => void;
  onViewDetails: (product: PharmacyProduct) => void;
  onInquire: (product: PharmacyProduct) => void;
  onEditProduct: (product: PharmacyProduct) => void;
  onDeleteProduct: (id: string) => void;
  onRestoreDefaults: () => void;
  onExportCsv: (productsToExport: PharmacyProduct[]) => void;
  onOpenPdfExport?: (filteredToExport: PharmacyProduct[]) => void;
  onExportJsonBackup: () => void;
}

type FilterOption = 'الكل' | ProductCategory;

export function ProductShowcase({
  products,
  canManage,
  permissions = FULL_ADMIN_PERMISSIONS,
  defaultMinThreshold,
  favoriteIds,
  cartItems,
  activeAdminTab,
  onAdminTabChange,
  completedOrders = [],
  onRecordCompletedOrder,
  onDeleteCompletedOrder,
  onArchiveOldOrders,
  onResetSampleOrders,
  pharmacyName,
  onToggleFavorite,
  onAddToCart,
  onOpenFavoritesModal,
  onOpenProformaModal,
  onOpenAddModal,
  onOpenPdfImport,
  onOpenBarcodePrint,
  onOpenBarcodeScanner,
  onViewDetails,
  onInquire,
  onEditProduct,
  onDeleteProduct,
  onRestoreDefaults,
  onExportCsv,
  onOpenPdfExport,
  onExportJsonBackup,
}: ProductShowcaseProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [selectedCategory, setSelectedCategory] = useState<FilterOption>('الكل');
  const [internalAdminTab, setInternalAdminTab] = useState<AdminStatusTab>('all');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const adminStatusTab = activeAdminTab ?? internalAdminTab;
  const setAdminStatusTab = (tab: AdminStatusTab) => {
    setInternalAdminTab(tab);
    onAdminTabChange?.(tab);
  };

  useEffect(() => {
    if (!canManage && adminStatusTab !== 'all') {
      setInternalAdminTab('all');
      onAdminTabChange?.('all');
    }
  }, [canManage, adminStatusTab, onAdminTabChange]);

  const filterTabs: FilterOption[] = ['الكل', ...PRODUCT_CATEGORIES];

  const statusTabCounts = useMemo(() => {
    let lowStock = 0;
    let expired = 0;
    for (const item of products) {
      if (isProductLowStock(item, defaultMinThreshold)) {
        lowStock += 1;
      }
      if (isProductExpired(item)) {
        expired += 1;
      }
    }
    return {
      all: products.length,
      lowStock,
      expired,
      salesReports: completedOrders.length,
    };
  }, [products, defaultMinThreshold, completedOrders.length]);

  const favoriteIdSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cartItems) {
      map.set(item.productId, item.quantity);
    }
    return map;
  }, [cartItems]);
  const totalCartUnits = useMemo(
    () =>
      cartItems.reduce((sum, item) => {
        const exists = products.some((p) => p.id === item.productId);
        return exists ? sum + item.quantity : sum;
      }, 0),
    [cartItems, products]
  );
  const savedFavoritesCount = useMemo(
    () => products.filter((item) => favoriteIdSet.has(item.id)).length,
    [products, favoriteIdSet]
  );

  const currentScopeOption =
    SEARCH_SCOPE_OPTIONS.find((opt) => opt.value === searchScope) || SEARCH_SCOPE_OPTIONS[0];

  const quickSearchSuggestions = useMemo(() => {
    const terms: Array<{ label: string; query: string; scope: SearchScope }> = [];
    for (const item of products) {
      const active = (item.activeIngredient || '').split(/[+(،]/)[0]?.trim();
      if (active && !terms.some((t) => t.query === active)) {
        terms.push({ label: active, query: active, scope: 'activeIngredient' });
      }
      const sci = (item.scientificName || '').split(/[+(]/)[0]?.trim();
      if (sci && !terms.some((t) => t.query === sci)) {
        terms.push({ label: sci, query: sci, scope: 'scientificName' });
      }
      if (terms.length >= 4) break;
    }
    return terms.slice(0, 4);
  }, [products]);

  const matchedEntries = useMemo(() => {
    const hasQuery = searchQuery.trim().length > 0;
    const entries: Array<{ product: PharmacyProduct; score: number; matchHint?: string }> = [];

    for (const item of products) {
      if (canManage) {
        if (adminStatusTab === 'lowStock' && !isProductLowStock(item, defaultMinThreshold)) {
          continue;
        }
        if (adminStatusTab === 'expired' && !isProductExpired(item)) {
          continue;
        }
      }

      const matchesCategory =
        selectedCategory === 'الكل' || item.category === selectedCategory;
      const isDiscounted =
        typeof item.offerPrice === 'number' &&
        item.offerPrice > 0 &&
        item.offerPrice < item.originalPrice;
      const matchesDiscount = !onlyDiscounted || isDiscounted;
      const matchesFavorites = !onlyFavorites || canManage || favoriteIdSet.has(item.id);

      if (!matchesCategory || !matchesDiscount || !matchesFavorites) {
        continue;
      }

      const evaluation = evaluateProductSearch(item, searchQuery, searchScope);
      if (!evaluation.matches) {
        continue;
      }

      entries.push({
        product: item,
        score: evaluation.score,
        matchHint: hasQuery ? evaluation.matchHint : undefined,
      });
    }

    if (hasQuery) {
      entries.sort((a, b) => b.score - a.score);
    }

    return entries;
  }, [
    products,
    searchQuery,
    searchScope,
    selectedCategory,
    adminStatusTab,
    defaultMinThreshold,
    onlyDiscounted,
    onlyFavorites,
    canManage,
    favoriteIdSet,
  ]);

  const filteredProducts = useMemo(
    () => matchedEntries.map((entry) => entry.product),
    [matchedEntries]
  );

  const resetFilters = () => {
    setSearchQuery('');
    setSearchScope('all');
    setSelectedCategory('الكل');
    setAdminStatusTab('all');
    setOnlyDiscounted(false);
    setOnlyFavorites(false);
  };

  return (
    <section id="products-catalog" className="py-12 sm:py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              العروض والمنتجات المتوفرة
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              {canManage
                ? 'إدارة الأصناف والأسعار والمخزون، وتصدير نسخة احتياطية كاملة بصيغة JSON أو CSV.'
                : 'اطلع على أحدث العروض والأسعار ومواصفات كل منتج واطلب مباشرة من الصيدلية.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="text-xs sm:text-sm text-slate-500 tabular-nums">
              عرض {filteredProducts.length} من أصل {products.length}
            </span>
            {!canManage && (
              <>
                <button
                  type="button"
                  onClick={onOpenProformaModal}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>الفاتورة المبدئية ({totalCartUnits.toLocaleString('ar-EG')})</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFavoritesModal}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                >
                  <Heart
                    className={`w-4 h-4 shrink-0 ${savedFavoritesCount > 0 ? 'fill-rose-600 text-rose-600' : 'text-rose-600'}`}
                    aria-hidden="true"
                  />
                  <span>قائمتي المفضلة ({savedFavoritesCount.toLocaleString('ar-EG')})</span>
                </button>
              </>
            )}
            {canManage && (
              <>
                {permissions.manageInventoryAlerts && (
                  <button
                    type="button"
                    onClick={() => onOpenBarcodePrint(filteredProducts)}
                    disabled={filteredProducts.length === 0}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Barcode className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>طباعة باركود الأرفف</span>
                  </button>
                )}
                {permissions.importPdf && (
                  <button
                    type="button"
                    onClick={onOpenPdfImport}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FileUp className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>استيراد PDF</span>
                  </button>
                )}
                {permissions.exportData && (
                  <>
                    {onOpenPdfExport && (
                      <button
                        type="button"
                        onClick={() => onOpenPdfExport(filteredProducts)}
                        disabled={products.length === 0}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FileDown className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                        <span>تصدير PDF</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onExportCsv(filteredProducts)}
                      disabled={filteredProducts.length === 0}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Download className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>تصدير CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExportJsonBackup}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <DatabaseBackup className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>نسخة احتياطية JSON</span>
                    </button>
                  </>
                )}
                {permissions.manageProducts && (
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>إضافة صنف جديد</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Admin Product Status Tabs */}
        {canManage && (
          <div
            role="tablist"
            aria-label="تصنيف عرض المنتجات للمدير حسب الحالة"
            className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 border border-slate-200 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={adminStatusTab === 'all'}
              onClick={() => setAdminStatusTab('all')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                adminStatusTab === 'all'
                  ? 'bg-white border-slate-200 text-teal-800 shadow-sm'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>جميع المنتجات ({statusTabCounts.all.toLocaleString('ar-EG')})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={adminStatusTab === 'lowStock'}
              onClick={() => setAdminStatusTab('lowStock')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                adminStatusTab === 'lowStock'
                  ? 'bg-amber-50 border-amber-300 text-amber-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:text-amber-900 hover:bg-amber-50/60'
              }`}
            >
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  adminStatusTab === 'lowStock' || statusTabCounts.lowStock > 0
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>منخفضة المخزون ({statusTabCounts.lowStock.toLocaleString('ar-EG')})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={adminStatusTab === 'expired'}
              onClick={() => setAdminStatusTab('expired')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                adminStatusTab === 'expired'
                  ? 'bg-rose-50 border-rose-300 text-rose-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:text-rose-900 hover:bg-rose-50/60'
              }`}
            >
              <CalendarX2
                className={`w-4 h-4 shrink-0 ${
                  adminStatusTab === 'expired' || statusTabCounts.expired > 0
                    ? 'text-rose-600'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>منتهية الصلاحية ({statusTabCounts.expired.toLocaleString('ar-EG')})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={adminStatusTab === 'salesReports'}
              onClick={() => setAdminStatusTab('salesReports')}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                adminStatusTab === 'salesReports'
                  ? 'bg-teal-50 border-teal-300 text-teal-900 shadow-sm'
                  : 'border-transparent text-slate-600 hover:text-teal-900 hover:bg-teal-50/60'
              }`}
            >
              <BarChart3
                className={`w-4 h-4 shrink-0 ${
                  adminStatusTab === 'salesReports' ? 'text-teal-700' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>تقارير المبيعات ({statusTabCounts.salesReports.toLocaleString('ar-EG')})</span>
            </button>
          </div>
        )}

        {canManage && adminStatusTab === 'salesReports' ? (
          <SalesReportsPanel
            products={products}
            completedOrders={completedOrders}
            pharmacyName={pharmacyName}
            canManageProducts={permissions.manageProducts}
            canExportData={permissions.exportData}
            onRecordCompletedOrder={(order, deduct) =>
              onRecordCompletedOrder?.(order, deduct)
            }
            onDeleteCompletedOrder={(orderId) => onDeleteCompletedOrder?.(orderId)}
            onArchiveOldOrders={onArchiveOldOrders}
            onResetSampleOrders={() => onResetSampleOrders?.()}
          />
        ) : (
          <>
            {/* Search & Filter Toolbar */}
            <div className="space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            {/* Advanced Search Input + Scope Selector + Camera Barcode Scanner */}
            <div className="w-full xl:max-w-2xl space-y-2">
              <div className="flex flex-col sm:flex-row items-stretch gap-2">
                <div className="flex-1 flex flex-col sm:flex-row items-stretch bg-slate-50 border border-slate-200 rounded-lg focus-within:bg-white focus-within:border-teal-700 focus-within:ring-1 focus-within:ring-teal-700 transition-colors overflow-hidden">
                  <div className="relative flex-1">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={currentScopeOption.placeholder}
                      aria-label="بحث متقدم بالاسم التجاري أو العلمي أو المادة الفعالة"
                      className="w-full min-h-[44px] pr-10 pl-9 py-2 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="مسح البحث"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="sm:border-r border-t sm:border-t-0 border-slate-200 bg-slate-100/70 flex items-center shrink-0">
                    <label htmlFor="product-search-scope" className="sr-only">
                      نطاق البحث
                    </label>
                    <select
                      id="product-search-scope"
                      value={searchScope}
                      onChange={(e) => setSearchScope(e.target.value as SearchScope)}
                      aria-label="تحديد نطاق البحث"
                      className="w-full sm:w-auto min-h-[40px] sm:min-h-[44px] px-3 py-1.5 text-xs sm:text-sm font-semibold text-teal-800 bg-transparent focus:outline-none cursor-pointer"
                    >
                      {SEARCH_SCOPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenBarcodeScanner}
                  disabled={products.length === 0 && !canManage}
                  aria-label="مسح باركود المنتج بالكاميرا"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <ScanBarcode className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>مسح باركود</span>
                </button>
              </div>

              {quickSearchSuggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>بحث سريع بالمادة الفعالة أو العلمي:</span>
                  {quickSearchSuggestions.map((item, idx) => (
                    <span key={`${item.scope}-${item.query}`} className="inline-flex items-center gap-2">
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchScope(item.scope);
                          setSearchQuery(item.query);
                        }}
                        className="text-teal-700 hover:text-teal-900 hover:underline underline-offset-4 font-medium cursor-pointer"
                      >
                        {item.label}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

          {/* Interactive Category Filter Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="تصفية حسب التصنيف"
              className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg"
            >
              {filterTabs.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-teal-800 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setOnlyDiscounted((prev) => !prev)}
              aria-pressed={onlyDiscounted}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyDiscounted
                  ? 'bg-teal-50 border-teal-600 text-teal-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>العروض المخفضة فقط</span>
            </button>

            {!canManage && (
              <button
                type="button"
                onClick={() => setOnlyFavorites((prev) => !prev)}
                aria-pressed={onlyFavorites}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  onlyFavorites
                    ? 'bg-rose-50 border-rose-500 text-rose-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 shrink-0 ${
                    onlyFavorites || savedFavoritesCount > 0 ? 'fill-rose-600 text-rose-600' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>المفضلة فقط ({savedFavoritesCount.toLocaleString('ar-EG')})</span>
              </button>
            )}
          </div>
          </div>
        </div>

        {/* Product Grid or Empty States */}
        {products.length === 0 ? (
          <div className="py-16 px-6 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
            <p className="font-display text-lg font-bold text-slate-900">
              لا توجد منتجات مضافة حاليًا
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {canManage
                ? 'يمكنك إضافة منتج جديد من لوحة المدير أو استعادة المنتجات التجريبية الافتراضية.'
                : 'يجري حاليًا تحديث قائمة العروض والمنتجات في الصيدلية.'}
            </p>
            {canManage && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="min-h-[44px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  إضافة أول منتج
                </button>
                <button
                  type="button"
                  onClick={onRestoreDefaults}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>استعادة العينات الافتراضية</span>
                </button>
              </div>
            )}
          </div>
        ) : matchedEntries.length === 0 ? (
          <div className="py-14 px-6 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <p className="font-display text-lg font-bold text-slate-900">
              {canManage && adminStatusTab === 'lowStock' && statusTabCounts.lowStock === 0
                ? 'لا توجد منتجات منخفضة المخزون حاليًا'
                : canManage && adminStatusTab === 'expired' && statusTabCounts.expired === 0
                ? 'لا توجد منتجات منتهية الصلاحية حاليًا'
                : 'لم يتم العثور على منتجات مطابقة'}
            </p>
            <p className="text-sm text-slate-600">
              {canManage && adminStatusTab === 'lowStock' && statusTabCounts.lowStock === 0
                ? 'جميع الأصناف متوفرة بكميات أعلى من الحد الأدنى المحدد لتنبيه المخزون.'
                : canManage && adminStatusTab === 'expired' && statusTabCounts.expired === 0
                ? 'جميع الأصناف المسجلة بتاريخ انتهاء لا تزال صالحة. يمكنك تعديل أي صنف لإضافة تاريخ انتهاء الصلاحية ومتابعته هنا.'
                : searchScope !== 'all' && searchQuery.trim()
                ? `لا توجد نتائج مطابقة في نطاق «${currentScopeOption.label}». جرب التبديل إلى البحث الشامل أو تغيير كلمات البحث.`
                : 'جرب تغيير كلمة البحث أو إعادة ضبط فلاتر التصنيف.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {searchScope !== 'all' && searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchScope('all')}
                  className="min-h-[44px] px-5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  البحث في جميع الحقول
                </button>
              )}
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                عرض جميع المنتجات
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {matchedEntries.map(({ product, matchHint }) => (
              <ProductCard
                key={product.id}
                product={product}
                canManage={canManage}
                canEditProduct={permissions.manageProducts || permissions.managePricing}
                canDeleteProduct={permissions.manageProducts}
                defaultMinThreshold={defaultMinThreshold}
                isFavorite={favoriteIdSet.has(product.id)}
                cartQuantity={cartQtyMap.get(product.id) || 0}
                searchMatchHint={matchHint}
                onToggleFavorite={onToggleFavorite}
                onAddToCart={onAddToCart}
                onOpenProforma={onOpenProformaModal}
                onViewDetails={onViewDetails}
                onInquire={onInquire}
                onEdit={onEditProduct}
                onDelete={onDeleteProduct}
              />
            ))}
          </div>
        )}
          </>
        )}
      </div>
    </section>
  );
}
