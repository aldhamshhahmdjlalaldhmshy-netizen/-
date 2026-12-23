import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarX2,
  Camera,
  CheckCircle2,
  Heart,
  MessageCircle,
  Package,
  ScanBarcode,
  Share2,
  X,
} from 'lucide-react';
import { PharmacyProduct } from '../types/pharmacy';
import { getProductPrimaryBarcode } from '../utils/barcodeGenerator';
import { isProductExpired } from '../utils/stockAlerts';

interface ProductDetailsModalProps {
  product: PharmacyProduct | null;
  isAdminView: boolean;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onClose: () => void;
  onOrderProduct: (product: PharmacyProduct) => void;
  onShareProduct?: (product: PharmacyProduct) => void;
}

export function ProductDetailsModal({
  product,
  isAdminView,
  isFavorite,
  onToggleFavorite,
  onClose,
  onOrderProduct,
  onShareProduct,
}: ProductDetailsModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [selectedRefId, setSelectedRefId] = useState<string | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setSelectedRefId(null);
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const hasDiscount =
    typeof product.offerPrice === 'number' &&
    product.offerPrice > 0 &&
    product.offerPrice < product.originalPrice;

  const discountPercentage = hasDiscount
    ? Math.round(((product.originalPrice - (product.offerPrice as number)) / product.originalPrice) * 100)
    : 0;

  const displayPrice = hasDiscount ? (product.offerPrice as number) : product.originalPrice;
  const quantity = typeof product.quantity === 'number' ? product.quantity : 0;
  const isOutOfStock = quantity === 0;
  const isLowStock = quantity > 0 && quantity < 5;
  const isExpired = isProductExpired(product);

  const specsList = product.specifications
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean);

  const referencePhotos = isAdminView && Array.isArray(product.referencePhotos)
    ? product.referencePhotos
    : [];
  const activeReference = selectedRefId
    ? referencePhotos.find((ref) => ref.id === selectedRefId) || null
    : null;
  const displayImageUrl = activeReference ? activeReference.imageUrl : product.imageUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-details-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700">{product.category}</p>
            <h2
              id="product-details-title"
              className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate"
            >
              مواصفات وتفاصيل المنتج
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
            {/* Image */}
            <div className="sm:col-span-5 space-y-2">
              <div className="aspect-[4/3] rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                {!imgFailed && displayImageUrl ? (
                  <img
                    src={displayImageUrl}
                    alt={activeReference ? `${product.name} - ${activeReference.label}` : product.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className={`w-full h-full ${activeReference ? 'object-contain bg-slate-950' : 'object-cover'}`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-slate-400">
                    <Package className="w-9 h-9 text-teal-700/70" aria-hidden="true" />
                    <span className="text-xs text-slate-500 text-center">{product.name}</span>
                  </div>
                )}
              </div>
              {activeReference && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-teal-800 truncate">{activeReference.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRefId(null);
                      setImgFailed(false);
                    }}
                    className="text-slate-600 hover:text-slate-900 underline shrink-0 cursor-pointer"
                  >
                    الصورة الرئيسية
                  </button>
                </div>
              )}
            </div>

            {/* Key Summary */}
            <div className="sm:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{product.category}</span>
                {product.manufacturer && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>{product.manufacturer}</span>
                  </>
                )}
              </div>

              <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                {product.name}
              </h3>

              <div className="flex flex-wrap items-baseline gap-3 tabular-nums pt-1">
                <span className="text-2xl font-bold text-teal-700">
                  {displayPrice.toLocaleString('ar-EG')} {product.currency}
                </span>
                {hasDiscount && (
                  <>
                    <span className="text-sm text-slate-400 line-through">
                      {product.originalPrice.toLocaleString('ar-EG')} {product.currency}
                    </span>
                    <span className="text-xs font-semibold text-teal-800">
                      وفر {discountPercentage}%
                    </span>
                  </>
                )}
              </div>

              {/* Availability Status */}
              <div className="pt-1">
                {isOutOfStock ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>نفدت الكمية حاليًا</span>
                  </span>
                ) : isLowStock ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-800 tabular-nums">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                    <span>
                      {isAdminView
                        ? `مخزون منخفض: ${quantity.toLocaleString('ar-EG')} قطع متبقية`
                        : 'كمية محدودة متبقية في الصيدلية'}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-800 tabular-nums">
                    <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>
                      {isAdminView
                        ? `متوفر في المخزون (${quantity.toLocaleString('ar-EG')} قطعة)`
                        : 'متوفر للطلب الفوري'}
                    </span>
                  </span>
                )}
                {isAdminView && product.expiryDate && (
                  <p
                    className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                      isExpired ? 'text-rose-700' : 'text-slate-600'
                    }`}
                  >
                    <CalendarX2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {isExpired
                        ? `منتهي الصلاحية بتاريخ ${product.expiryDate}`
                        : `تاريخ انتهاء الصلاحية: ${product.expiryDate}`}
                    </span>
                  </p>
                )}
                {(product.barcode || isAdminView) && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <ScanBarcode className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>الباركود:</span>
                    <span dir="ltr" className="font-mono font-semibold text-slate-800 select-all">
                      {getProductPrimaryBarcode(product)}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Visual Packaging Reference Gallery for Staff / Pharmacists */}
          {referencePhotos.length > 0 && (
            <div className="pt-5 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-base font-bold text-slate-900 inline-flex items-center gap-2">
                  <Camera className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>المرجع المرئي لعبوة المنتج (للموظفين والصيادلة)</span>
                </h4>
                <span className="text-xs text-slate-500 tabular-nums">
                  {referencePhotos.length} صور محفوظة — اضغط للتكبير في المعاينة
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {referencePhotos.map((ref) => {
                  const isSelected = selectedRefId === ref.id;
                  return (
                    <button
                      key={ref.id}
                      type="button"
                      onClick={() => {
                        setSelectedRefId(isSelected ? null : ref.id);
                        setImgFailed(false);
                      }}
                      className={`text-right rounded-lg border overflow-hidden transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-teal-700 ring-2 ring-teal-600/30 bg-teal-50/40'
                          : 'border-slate-200 hover:border-teal-500 bg-slate-50'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={ref.imageUrl}
                          alt={ref.label}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-2 space-y-0.5">
                        <p className="text-xs font-semibold text-slate-800 line-clamp-1">
                          {ref.label}
                        </p>
                        <p className="text-[10px] text-slate-500 tabular-nums">
                          {new Date(ref.capturedAt).toLocaleDateString('ar-EG')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pharmacological Identity: Scientific Name, Trade Name, Active Ingredient, Composition, Indications, Dosage */}
          {(product.scientificName ||
            product.tradeName ||
            product.activeIngredient ||
            product.composition ||
            product.indications ||
            product.dosage ||
            product.manufacturer) && (
            <div className="pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {product.scientificName && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-500">الاسم العلمي</p>
                  <p className="text-slate-900 font-medium mt-0.5">{product.scientificName}</p>
                </div>
              )}
              {product.tradeName && (
                <div>
                  <p className="text-xs font-semibold text-slate-500">الاسم التجاري</p>
                  <p className="text-slate-900 font-medium mt-0.5">{product.tradeName}</p>
                </div>
              )}
              {product.manufacturer && (
                <div>
                  <p className="text-xs font-semibold text-slate-500">الشركة المصنعة</p>
                  <p className="text-slate-900 font-medium mt-0.5">{product.manufacturer}</p>
                </div>
              )}
              {product.activeIngredient && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-500">المادة الفعالة</p>
                  <p className="text-slate-900 font-medium mt-0.5">{product.activeIngredient}</p>
                </div>
              )}
              {product.composition && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-500">التركيبة</p>
                  <p className="text-slate-700 mt-0.5 leading-relaxed">{product.composition}</p>
                </div>
              )}
              {product.indications && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-500">لمن يُستخدم (دواعي الاستخدام)</p>
                  <p className="text-slate-700 mt-0.5 leading-relaxed">{product.indications}</p>
                </div>
              )}
              {product.dosage && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-500">كمية الجرعة المستخدمة عند الحاجة</p>
                  <p className="text-slate-700 mt-0.5 leading-relaxed">{product.dosage}</p>
                </div>
              )}
            </div>
          )}

          {/* Full Specifications */}
          <div className="pt-5 border-t border-slate-200 space-y-3">
            <h4 className="font-display text-base font-bold text-slate-900">
              المواصفات الكاملة وطريقة الاستخدام
            </h4>
            {specsList.length > 1 ? (
              <ul className="space-y-2 text-sm text-slate-700 leading-relaxed">
                {specsList.map((spec, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-teal-700 font-bold mt-0.5" aria-hidden="true">•</span>
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {product.specifications}
              </p>
            )}
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {!isAdminView && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(product.id)}
                  aria-pressed={isFavorite}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg border transition-colors cursor-pointer ${
                    isFavorite
                      ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-rose-600'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 shrink-0 ${isFavorite ? 'fill-rose-600 text-rose-600' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isFavorite ? 'محفوظ في المفضلة' : 'حفظ في المفضلة'}</span>
                </button>
              )}

              {onShareProduct && (
                <button
                  type="button"
                  onClick={() => onShareProduct(product)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>مشاركة الرابط</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOrderProduct(product);
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>طلب المنتج / استفسار</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
