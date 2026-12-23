import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, FileSpreadsheet, Phone, X } from 'lucide-react';
import { PharmacyLocation, PharmacyProduct } from '../types/pharmacy';

interface OrderInquiryModalProps {
  product: PharmacyProduct | null;
  location: PharmacyLocation;
  onAddToProforma?: (productId: string) => void;
  onRecordDirectOrder?: (product: PharmacyProduct) => void;
  onClose: () => void;
}

export function OrderInquiryModal({
  product,
  location,
  onAddToProforma,
  onRecordDirectOrder,
  onClose,
}: OrderInquiryModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!product) return;
    setCopied(false);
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

  const activePrice = hasDiscount ? (product.offerPrice as number) : product.originalPrice;

  const inquiryText = `مرحبًا ${location.name}، أرغب في الاستفسار وطلب المنتج التالي:\n- الصنف: ${product.name}\n- السعر المعروض: ${activePrice} ${product.currency}`;

  const sanitizedDigits = location.phone.replace(/[^\d]/g, '');
  const whatsappHref = sanitizedDigits
    ? `https://wa.me/${sanitizedDigits}?text=${encodeURIComponent(inquiryText)}`
    : `https://wa.me/?text=${encodeURIComponent(inquiryText)}`;

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(inquiryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inquiry-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="inquiry-modal-title" className="font-display text-lg font-bold text-slate-900">
            تواصل للطلب أو الاستفسار
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Selected Product Summary */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
            <p className="text-xs text-slate-500">{product.category}</p>
            <p className="font-display font-bold text-slate-900 text-base leading-snug">
              {product.name}
            </p>
            <div className="flex items-baseline gap-2 tabular-nums pt-1">
              <span className="text-lg font-bold text-teal-700">
                {activePrice.toLocaleString('ar-EG')} {product.currency}
              </span>
              {hasDiscount && (
                <span className="text-xs text-slate-400 line-through">
                  {product.originalPrice.toLocaleString('ar-EG')} {product.currency}
                </span>
              )}
            </div>
          </div>

          {/* Pre-filled Inquiry Text */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">نص رسالة الطلب الجاهز</span>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>نسخ النص</span>
                  </>
                )}
              </button>
            </div>
            <p className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 whitespace-pre-line leading-relaxed">
              {inquiryText}
            </p>
          </div>

          {/* Direct Contact Actions */}
          <div className="space-y-2.5 pt-1">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              <span>إرسال الطلب عبر واتساب</span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>

            {onRecordDirectOrder && (
              <button
                type="button"
                onClick={() => {
                  onRecordDirectOrder(product);
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-teal-50 hover:bg-teal-100 border border-teal-300 text-teal-900 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>تأكيد تسجيل الطلب المباشر</span>
              </button>
            )}

            {onAddToProforma && (
              <button
                type="button"
                onClick={() => {
                  onAddToProforma(product.id);
                  onClose();
                }}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
                <span>إضافة إلى الفاتورة المبدئية القابلة للطباعة</span>
              </button>
            )}

            <a
              href={`tel:${location.phone.replace(/\s+/g, '')}`}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors"
            >
              <Phone className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>اتصال مباشر بالصيدلية</span>
              <span dir="ltr" className="font-mono tabular-nums text-xs text-slate-500">
                ({location.phone})
              </span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
