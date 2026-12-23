import { FormEvent, useEffect, useRef, useState } from 'react';
import { BrowserQRCodeSvgWriter } from '@zxing/library';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MessageCircle,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import { PharmacyProduct } from '../types/pharmacy';
import {
  buildChromeLaunchHref,
  buildStandalonePageUrl,
  buildWhatsAppShareHref,
  copyTextToClipboard,
  fetchResolvedStandaloneUrl,
  getInitialStandaloneUrl,
  isAiStudioPreviewHost,
  isAndroidBrowser,
  loadCustomShareUrl,
  saveCustomShareUrl,
} from '../utils/shareLink';

interface ShareAppModalProps {
  isOpen: boolean;
  pharmacyName: string;
  product?: PharmacyProduct | null;
  onClose: () => void;
}

export function ShareAppModal({
  isOpen,
  pharmacyName,
  product = null,
  onClose,
}: ShareAppModalProps) {
  const [baseShareUrl, setBaseShareUrl] = useState<string>(() => getInitialStandaloneUrl());
  const [includeProductParam, setIncludeProductParam] = useState<boolean>(Boolean(product));
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');
  const [showCustomUrlEditor, setShowCustomUrlEditor] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState<string>(() => loadCustomShareUrl());
  const [customUrlError, setCustomUrlError] = useState('');
  const qrContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setCopied(false);
    setShareFeedback('');
    setCustomUrlError('');
    setIncludeProductParam(Boolean(product));
    setCustomUrlInput(loadCustomShareUrl());

    let cancelled = false;
    void fetchResolvedStandaloneUrl().then((resolved) => {
      if (!cancelled && resolved) {
        setBaseShareUrl(resolved);
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, product, onClose]);

  const activeShareUrl = buildStandalonePageUrl(
    baseShareUrl,
    includeProductParam && product ? product.id : null
  );

  useEffect(() => {
    if (!isOpen || !qrContainerRef.current || !activeShareUrl) return;
    try {
      const writer = new BrowserQRCodeSvgWriter();
      const svgEl = writer.write(activeShareUrl, 168, 168);
      svgEl.setAttribute('class', 'w-40 h-40 block');
      svgEl.setAttribute('aria-label', 'رمز QR لفتح الصفحة في المتصفح');
      qrContainerRef.current.replaceChildren(svgEl);
    } catch {
      qrContainerRef.current.replaceChildren();
    }
  }, [isOpen, activeShareUrl]);

  if (!isOpen) return null;

  const shareTitle =
    includeProductParam && product ? `${product.name} — ${pharmacyName}` : pharmacyName;
  const chromeHref = buildChromeLaunchHref(activeShareUrl);
  const whatsappHref = buildWhatsAppShareHref(shareTitle, activeShareUrl);
  const isAndroid = isAndroidBrowser();
  const isPreviewProxyHost = isAiStudioPreviewHost(activeShareUrl);

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(activeShareUrl);
    if (ok) {
      setCopied(true);
      setShareFeedback(
        isPreviewProxyHost
          ? 'تم نسخ رابط المعاينة (قد يطلب تسجيل الدخول بجوجل ما لم يتم نشر التطبيق عبر Deploy).'
          : 'تم نسخ الرابط المستقل — يفتح مباشرة في متصفح كروم دون جوجل استوديو.'
      );
      setTimeout(() => setCopied(false), 3000);
    } else {
      setShareFeedback('تعذر النسخ التلقائي؛ حدّد الرابط أعلاه وانسخه يدويًا.');
    }
  };

  const handleNativeShare = async () => {
    setShareFeedback('');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: `${shareTitle} — تصفح العروض والمنتجات مباشرة في المتصفح:`,
          url: activeShareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }
    await handleCopyLink();
  };

  const handleSaveCustomUrl = (e: FormEvent) => {
    e.preventDefault();
    const res = saveCustomShareUrl(customUrlInput);
    if (!res.ok) {
      setCustomUrlError(res.error || 'رابط غير صالح.');
      return;
    }
    setCustomUrlError('');
    setShowCustomUrlEditor(false);
    if (res.normalized) {
      setBaseShareUrl(res.normalized);
      setShareFeedback('تم حفظ الرابط المخصص بنجاح.');
    } else {
      void fetchResolvedStandaloneUrl().then((resolved) => {
        if (resolved) setBaseShareUrl(resolved);
      });
      setShareFeedback('تمت استعادة رابط الصفحة المستقلة التلقائي.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-app-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="share-app-modal-title"
                className="font-display text-lg font-bold text-slate-900 truncate"
              >
                مشاركة رابط المتجر (صفحة متصفح مستقلة)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isPreviewProxyHost
                  ? 'رابط المعاينة الحالي يتطلب حساب جوجل؛ وللفتح بدون جوجل استوديو انشر التطبيق أولًا'
                  : 'يفتح هذا الرابط في متصفح كروم مباشرةً ولا يدخل إلى تطبيق جوجل استوديو'}
              </p>
            </div>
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
        <div className="p-6 space-y-5">
          {/* Info banner */}
          {isPreviewProxyHost ? (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 leading-relaxed flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  ملاحظة مهمة: هذا رابط معاينة (<span dir="ltr" className="font-mono">ais-pre-...</span>) وليس رابط نشر عام بعد.
                </p>
                <p className="text-xs text-amber-900">
                  عند إرسال رابط المعاينة لآخرين قد يطلب منهم تسجيل الدخول بحساب جوجل استوديو.
                  للحصول على رابط عام يفتح في كروم لأي شخص بدون جوجل استوديو نهائيًا: اضغط زر{' '}
                  <strong className="font-bold">Deploy (نشر التطبيق)</strong> في أعلى جوجل استوديو، ثم انسخ رابط{' '}
                  <span dir="ltr" className="font-mono">*.run.app</span> المنشور وألصقه في{' '}
                  <button
                    type="button"
                    onClick={() => setShowCustomUrlEditor(true)}
                    className="font-bold underline text-amber-950 hover:text-teal-800 cursor-pointer"
                  >
                    تخصيص الرابط
                  </button>{' '}
                  أدناه.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 leading-relaxed flex items-start gap-2.5">
              <Globe className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                هذا رابط نشر عام ومستقل؛ عند إرساله عبر واتساب أو الرسائل يفتح صفحة الصيدلية مباشرة في
                متصفح كروم دون الدخول إلى جوجل استوديو أو طلب حساب مطور.
              </span>
            </div>
          )}

          {/* Product-specific toggle if opened from ProductDetailsModal */}
          {product && (
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-semibold text-slate-900">
                  توجيه الرابط مباشرة إلى منتج «{product.name}»
                </span>
                <span className="block text-[11px] text-slate-500">
                  عند إيقاف هذا الخيار ستتم مشاركة الصفحة الرئيسية للصيدلية بالكامل
                </span>
              </div>
              <input
                type="checkbox"
                checked={includeProductParam}
                onChange={(e) => setIncludeProductParam(e.target.checked)}
                className="w-4 h-4 accent-teal-700 shrink-0"
              />
            </label>
          )}

          {/* Shareable Standalone URL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-semibold text-slate-800">
                رابط الصفحة المستقلة للمشاركة
              </label>
              <button
                type="button"
                onClick={() => setShowCustomUrlEditor((prev) => !prev)}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                {showCustomUrlEditor ? 'إخفاء التعديل' : 'تخصيص الرابط'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div
                dir="ltr"
                className="flex-1 min-h-[44px] px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs sm:text-sm font-mono text-slate-800 select-all break-all flex items-center"
              >
                {activeShareUrl}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>نسخ الرابط</span>
                  </>
                )}
              </button>
            </div>

            {shareFeedback && (
              <p className="text-xs font-medium text-teal-800">{shareFeedback}</p>
            )}
          </div>

          {/* Optional Custom Domain Override */}
          {showCustomUrlEditor && (
            <form
              onSubmit={handleSaveCustomUrl}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <label
                htmlFor="custom-share-url-input"
                className="block text-xs font-semibold text-slate-700"
              >
                رابط النشر المخصص (اختياري — اتركه فارغًا لاستخدام الرابط التلقائي)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="custom-share-url-input"
                  type="text"
                  dir="ltr"
                  value={customUrlInput}
                  onChange={(e) => setCustomUrlInput(e.target.value)}
                  placeholder="https://your-app-name.run.app"
                  className="flex-1 min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  حفظ الرابط
                </button>
              </div>
              {customUrlError && (
                <p className="text-xs font-medium text-rose-700">{customUrlError}</p>
              )}
            </form>
          )}

          {/* Action Buttons: System Share, WhatsApp, Open in Chrome */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>مشاركة الرابط</span>
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>مشاركة عبر واتساب</span>
            </a>

            <a
              href={chromeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-semibold rounded-lg transition-colors"
            >
              <ExternalLink className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{isAndroid ? 'فتح في متصفح كروم' : 'فتح الصفحة في المتصفح'}</span>
            </a>
          </div>

          {/* Scannable QR Code */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center gap-4">
            <div
              ref={qrContainerRef}
              className="p-2.5 rounded-xl border border-slate-200 bg-white shrink-0 flex items-center justify-center min-w-[180px] min-h-[180px]"
            />
            <div className="space-y-1.5 text-center sm:text-right">
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <QrCode className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>رمز QR لفتح الصيدلية في كروم</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                يمكن للعملاء مسح هذا الرمز بكاميرا الهاتف لفتح صفحة الصيدلية مباشرة في المتصفح وتصفح
                العروض والمنتجات بدون الحاجة لأي تطبيق.
              </p>
              <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Link2 className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                <span>الرابط مضبوط لفتح صفحة الويب المستقلة مباشرة</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
