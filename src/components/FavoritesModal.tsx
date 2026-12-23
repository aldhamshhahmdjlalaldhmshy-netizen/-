import { useEffect } from 'react';
import { Heart, MessageCircle, Package, Trash2, X } from 'lucide-react';
import { PharmacyProduct } from '../types/pharmacy';

interface FavoritesModalProps {
  isOpen: boolean;
  favoriteProducts: PharmacyProduct[];
  onClose: () => void;
  onRemoveFavorite: (productId: string) => void;
  onClearFavorites: () => void;
  onViewDetails: (product: PharmacyProduct) => void;
  onOrderProduct: (product: PharmacyProduct) => void;
}

export function FavoritesModal({
  isOpen,
  favoriteProducts,
  onClose,
  onRemoveFavorite,
  onClearFavorites,
  onViewDetails,
  onOrderProduct,
}: FavoritesModalProps) {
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

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="favorites-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 text-rose-600 fill-rose-600" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="favorites-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                قائمتي المفضلة ({favoriteProducts.length})
              </h2>
              <p className="text-xs text-slate-500">
                الأصناف المحفوظة في متصفحك للرجوع إليها وطلبها لاحقًا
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
        <div className="flex-1 overflow-y-auto p-6">
          {favoriteProducts.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center mx-auto text-slate-400">
                <Heart className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-display text-base font-bold text-slate-900">
                قائمة المفضلة فارغة حاليًا
              </p>
              <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto">
                اضغط على أيقونة القلب على أي منتج لحفظه هنا والوصول إليه بسرعة في أي وقت.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {favoriteProducts.map((product) => {
                const hasDiscount =
                  typeof product.offerPrice === 'number' &&
                  product.offerPrice > 0 &&
                  product.offerPrice < product.originalPrice;
                const displayPrice = hasDiscount
                  ? (product.offerPrice as number)
                  : product.originalPrice;

                return (
                  <li
                    key={product.id}
                    className="p-3.5 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-4 hover:border-slate-300 transition-colors"
                  >
                    {/* Thumbnail */}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onViewDetails(product);
                      }}
                      className="w-full sm:w-20 h-28 sm:h-20 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 cursor-pointer"
                    >
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-teal-700/60">
                          <Package className="w-6 h-6" aria-hidden="true" />
                        </div>
                      )}
                    </button>

                    {/* Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-[11px] font-medium text-slate-500">{product.category}</p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewDetails(product);
                        }}
                        className="font-display text-sm sm:text-base font-bold text-slate-900 hover:text-teal-700 text-right line-clamp-2 cursor-pointer"
                      >
                        {product.name}
                      </button>
                      <div className="flex items-baseline gap-2 tabular-nums">
                        {product.originalPrice > 0 ? (
                          <>
                            <span className="text-sm font-bold text-teal-700">
                              {displayPrice.toLocaleString('ar-EG')} {product.currency}
                            </span>
                            {hasDiscount && (
                              <span className="text-xs text-slate-400 line-through">
                                {product.originalPrice.toLocaleString('ar-EG')} {product.currency}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs font-semibold text-teal-700">
                            السعر عند الاستفسار
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOrderProduct(product);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>طلب</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveFavorite(product.id)}
                        aria-label={`إزالة ${product.name} من المفضلة`}
                        title="إزالة من المفضلة"
                        className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] px-2.5 py-2 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          {favoriteProducts.length > 0 ? (
            <button
              type="button"
              onClick={onClearFavorites}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>إفراغ القائمة</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
