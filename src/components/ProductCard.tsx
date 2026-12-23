import { useState } from 'react';
import {
  AlertTriangle,
  CalendarX2,
  Camera,
  Check,
  FileSpreadsheet,
  FileText,
  Heart,
  MessageCircle,
  Package,
  Pencil,
  Trash2,
} from 'lucide-react';
import { PharmacyProduct } from '../types/pharmacy';
import { getEffectiveMinThreshold, isProductExpired } from '../utils/stockAlerts';

interface ProductCardProps {
  product: PharmacyProduct;
  canManage: boolean;
  canEditProduct?: boolean;
  canDeleteProduct?: boolean;
  isFavorite: boolean;
  cartQuantity?: number;
  defaultMinThreshold?: number;
  searchMatchHint?: string;
  onToggleFavorite: (id: string) => void;
  onAddToCart: (id: string) => void;
  onOpenProforma: () => void;
  onViewDetails: (product: PharmacyProduct) => void;
  onInquire: (product: PharmacyProduct) => void;
  onEdit: (product: PharmacyProduct) => void;
  onDelete: (id: string) => void;
}

export function ProductCard({
  product,
  canManage,
  canEditProduct = true,
  canDeleteProduct = true,
  isFavorite,
  cartQuantity = 0,
  defaultMinThreshold = 5,
  searchMatchHint,
  onToggleFavorite,
  onAddToCart,
  onOpenProforma,
  onViewDetails,
  onInquire,
  onEdit,
  onDelete,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const hasDiscount =
    typeof product.offerPrice === 'number' &&
    product.offerPrice > 0 &&
    product.offerPrice < product.originalPrice;

  const discountPercentage = hasDiscount
    ? Math.round(((product.originalPrice - (product.offerPrice as number)) / product.originalPrice) * 100)
    : 0;

  const displayPrice = hasDiscount ? (product.offerPrice as number) : product.originalPrice;
  const quantity = typeof product.quantity === 'number' ? product.quantity : 0;
  const threshold = getEffectiveMinThreshold(product, defaultMinThreshold);
  const isLowStock = quantity <= threshold;
  const isExpired = isProductExpired(product);
  const showAdminExpiredHighlight = canManage && isExpired;
  const showAdminLowStockHighlight = canManage && isLowStock && !isExpired;

  return (
    <article
      className={`border rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        showAdminExpiredHighlight
          ? 'bg-rose-50/45 border-rose-300'
          : showAdminLowStockHighlight
          ? 'bg-amber-50/45 border-amber-300'
          : 'bg-white border-slate-200'
      }`}
    >
      {/* Product Image Area (clickable to view full specs) + Customer Favorite Heart */}
      <div
        className={`aspect-[4/3] w-full bg-slate-100 relative overflow-hidden border-b ${
          showAdminExpiredHighlight
            ? 'border-rose-200/80'
            : showAdminLowStockHighlight
            ? 'border-amber-200/80'
            : 'border-slate-100'
        }`}
      >
        <button
          type="button"
          onClick={() => onViewDetails(product)}
          aria-label={`عرض مواصفات ${product.name}`}
          className="w-full h-full block text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          {!imgFailed && product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 bg-gradient-to-br from-slate-50 to-teal-50/60 text-center">
              <Package className="w-10 h-10 text-teal-700/70" aria-hidden="true" />
              <span className="text-xs font-medium text-slate-600 line-clamp-2 max-w-[200px]">
                {product.name}
              </span>
            </div>
          )}
        </button>

        {!canManage && (
          <button
            type="button"
            onClick={() => onToggleFavorite(product.id)}
            aria-label={isFavorite ? `إزالة ${product.name} من المفضلة` : `إضافة ${product.name} إلى المفضلة`}
            aria-pressed={isFavorite}
            title={isFavorite ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
            className={`absolute top-3 left-3 z-10 inline-flex items-center justify-center w-10 h-10 rounded-full border shadow-sm transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 ${
              isFavorite
                ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100 scale-105'
                : 'bg-white/95 border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-white'
            }`}
          >
            <Heart
              className={`w-5 h-5 transition-transform duration-150 ${
                isFavorite ? 'fill-rose-600 text-rose-600' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* Product Details */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          {/* Unboxed clean metadata (Zero-Pill discipline) */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span>{product.category}</span>
            {product.manufacturer && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="truncate max-w-[150px]">{product.manufacturer}</span>
              </>
            )}
            {hasDiscount && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-semibold text-teal-700 tabular-nums">
                  وفر {discountPercentage}%
                </span>
              </>
            )}
          </div>

          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 leading-snug line-clamp-2">
            <button
              type="button"
              onClick={() => onViewDetails(product)}
              className="text-right hover:text-teal-700 transition-colors cursor-pointer"
            >
              {product.name}
            </button>
          </h3>

          {(product.tradeName || product.scientificName || product.activeIngredient) && (
            <p className="text-xs text-teal-800 font-medium line-clamp-1">
              {[product.tradeName, product.scientificName, product.activeIngredient]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}

          {searchMatchHint && (
            <p className="text-[11px] font-medium text-teal-900 bg-teal-50/90 border border-teal-200/80 rounded-md px-2.5 py-1 line-clamp-1">
              {searchMatchHint}
            </p>
          )}

          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
            {product.specifications}
          </p>
        </div>

        <div className="space-y-4">
          {/* Pricing & Stock Block */}
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2.5 tabular-nums">
              {product.originalPrice > 0 ? (
                <>
                  <span className="text-xl font-bold text-teal-700">
                    {displayPrice.toLocaleString('ar-EG')} {product.currency}
                  </span>
                  {hasDiscount && (
                    <span className="text-sm text-slate-400 line-through">
                      {product.originalPrice.toLocaleString('ar-EG')} {product.currency}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-sm font-bold text-teal-700">السعر عند الاستفسار</span>
              )}
            </div>

            {canManage ? (
              isLowStock ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 tabular-nums">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                  <span>
                    {quantity === 0
                      ? 'نفدت الكمية (0)'
                      : `مخزون منخفض: ${quantity.toLocaleString('ar-EG')} قطع`}
                  </span>
                </span>
              ) : (
                <span className="text-xs text-slate-500 tabular-nums">
                  المتوفر: {quantity.toLocaleString('ar-EG')} قطعة
                </span>
              )
            ) : quantity === 0 ? (
              <span className="text-xs font-semibold text-rose-700">نفدت الكمية</span>
            ) : isLowStock ? (
              <span className="text-xs font-medium text-amber-800">كمية محدودة</span>
            ) : (
              <span className="text-xs font-medium text-teal-800">متوفر</span>
            )}
          </div>

          {canManage && product.expiryDate && (
            <div
              className={`flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                isExpired ? 'text-rose-700' : 'text-slate-500'
              }`}
            >
              <CalendarX2
                className={`w-3.5 h-3.5 shrink-0 ${
                  isExpired ? 'text-rose-600' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>
                {isExpired
                  ? `منتهي الصلاحية (${product.expiryDate})`
                  : `تاريخ الانتهاء: ${product.expiryDate}`}
              </span>
            </div>
          )}

          {canManage && product.referencePhotos && product.referencePhotos.length > 0 && (
            <button
              type="button"
              onClick={() => onViewDetails(product)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:underline tabular-nums cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
              <span>مرجع مرئي للعبوة للموظفين ({product.referencePhotos.length})</span>
            </button>
          )}

          {/* Actions Row */}
          <div
            className={`pt-3 border-t flex flex-wrap items-center gap-2 ${
              showAdminExpiredHighlight
                ? 'border-rose-200/70'
                : showAdminLowStockHighlight
                ? 'border-amber-200/70'
                : 'border-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={() => onInquire(product)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{canManage ? 'تواصل للطلب / استفسار' : 'طلب المنتج'}</span>
            </button>

            {!canManage && (
              <button
                type="button"
                onClick={() => (cartQuantity > 0 ? onOpenProforma() : onAddToCart(product.id))}
                title={
                  cartQuantity > 0
                    ? 'عرض الفاتورة المبدئية'
                    : 'إضافة الصنف إلى الفاتورة المبدئية'
                }
                className={`inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-2 border rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                  cartQuantity > 0
                    ? 'bg-teal-50 border-teal-600 text-teal-800 hover:bg-teal-100'
                    : 'bg-white border-slate-200 text-slate-700 hover:text-teal-800 hover:bg-slate-50'
                }`}
              >
                {cartQuantity > 0 ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>بالفاتورة ({cartQuantity})</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>+ فاتورة</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onViewDetails(product)}
              aria-label={`مواصفات ${product.name}`}
              title="عرض المواصفات الكاملة"
              className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-2 text-slate-700 hover:text-teal-800 hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>المواصفات</span>
            </button>

            {canManage && (
              <>
                {canEditProduct && (
                  <button
                    type="button"
                    onClick={() => onEdit(product)}
                    aria-label={`تعديل ${product.name}`}
                    title="تعديل المنتج"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 py-2 text-slate-600 hover:text-teal-800 hover:bg-teal-50 border border-slate-200 rounded-lg transition-colors duration-150 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                )}

                {canDeleteProduct && (
                  !confirmingDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(true)}
                      aria-label={`حذف ${product.name}`}
                      title="حذف المنتج"
                      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-3 py-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDelete(product.id)}
                        className="min-h-[44px] px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        تأكيد
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(false)}
                        className="min-h-[44px] px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  )
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
