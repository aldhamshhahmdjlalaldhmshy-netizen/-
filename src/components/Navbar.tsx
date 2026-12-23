import { Lock, Plus, Share2 } from 'lucide-react';

interface NavbarProps {
  pharmacyName: string;
  canManage: boolean;
  canAddProduct?: boolean;
  onOpenAddModal: () => void;
  onOpenAdminLogin: () => void;
  onOpenShareModal: () => void;
}

export function Navbar({
  pharmacyName,
  canManage,
  canAddProduct = true,
  onOpenAddModal,
  onOpenAdminLogin,
  onOpenShareModal,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 truncate max-w-[155px] sm:max-w-[260px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 rounded"
        >
          {pharmacyName}
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <a
            href="#products-catalog"
            className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 rounded"
          >
            العروض الحالية
          </a>
          <a
            href="#products-catalog"
            className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-offset-4 focus-visible:outline-teal-700 rounded"
          >
            التصنيفات
          </a>
          <a
            href="#pharmacy-location"
            className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 rounded"
          >
            موقع الصيدلية
          </a>
          <a
            href="#pharmacy-location"
            className="hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 rounded"
          >
            ساعات العمل
          </a>
        </nav>

        {/* Zone 3: Standalone share link + primary action button */}
        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenShareModal}
            aria-label="مشاركة رابط الصفحة في المتصفح"
            title="مشاركة رابط الصفحة ليفتح في متصفح كروم مباشرة"
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">مشاركة</span>
          </button>

          {canManage && canAddProduct ? (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 active:scale-[0.99] rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>إضافة منتج</span>
            </button>
          ) : canManage ? (
            <span className="inline-flex items-center min-h-[36px] px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg">
              وضع الصيدلي
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <Lock className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>دخول المدير</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
