import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Database,
  DatabaseBackup,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { OWNER_ADMIN_EMAIL } from '../firebase';
import {
  DatabaseConnectivityReport,
  testDatabaseConnectivity,
} from '../services/pharmacyFirestore';
import { copyTextToClipboard } from '../utils/shareLink';

interface DatabaseConnectionModalProps {
  isOpen: boolean;
  firebaseUser: User | null;
  isCloudAdmin: boolean;
  cloudSyncing: boolean;
  counts: {
    products: number;
    eyePrints: number;
    subAccounts: number;
    purchaseOrders: number;
    completedOrders: number;
  };
  onGoogleAdminSignIn: () => Promise<{ ok: boolean; error?: string; openChromeHref?: string }>;
  onGoogleAdminRedirectSignIn: () => Promise<void>;
  onManualCloudSync: () => Promise<void>;
  onPullFromCloud: () => Promise<void>;
  onOpenBackupModal: () => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
  onClose: () => void;
}

export function DatabaseConnectionModal({
  isOpen,
  firebaseUser,
  isCloudAdmin,
  cloudSyncing,
  counts,
  onGoogleAdminSignIn,
  onGoogleAdminRedirectSignIn,
  onManualCloudSync,
  onPullFromCloud,
  onOpenBackupModal,
  onNotify,
  onClose,
}: DatabaseConnectionModalProps) {
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<DatabaseConnectivityReport | null>(null);
  const [authActionError, setAuthActionError] = useState('');
  const [chromeHref, setChromeHref] = useState('');

  const runConnectivityCheck = useCallback(async () => {
    setTesting(true);
    try {
      const res = await testDatabaseConnectivity();
      setReport(res);
    } finally {
      setTesting(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setAuthActionError('');
    setChromeHref('');
    void runConnectivityCheck();
  }, [isOpen, runConnectivityCheck]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="db-connection-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5 text-teal-700" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="db-connection-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                ربط التطبيق بقاعدة البيانات السحابية
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                إدارة الاتصال المباشر بقاعدة بيانات Cloud Firestore ومزامنة الأصناف وبصمات العين
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Connection Status & Live Ping */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {report?.ok ? (
                  <Wifi className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                )}
                <span className="text-sm font-bold text-slate-900">
                  {testing
                    ? 'جاري فحص الاتصال بالخادم...'
                    : report?.ok
                      ? 'قاعدة البيانات السحابية متصلة وتعمل'
                      : 'تعذر التحقق من الاتصال حاليًا'}
                </span>
              </div>

              <button
                type="button"
                disabled={testing}
                onClick={() => void runConnectivityCheck()}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                )}
                <span>اختبار الاتصال</span>
              </button>
            </div>

            {report && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">معرف المشروع (Project ID)</span>
                  <span dir="ltr" className="font-mono font-semibold text-slate-900 block mt-0.5 truncate">
                    {report.projectId || '—'}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">قاعدة البيانات (Database ID)</span>
                  <span dir="ltr" className="font-mono font-semibold text-slate-900 block mt-0.5 truncate">
                    {report.databaseId}
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">زمن الاستجابة الفعلي</span>
                  <span className="font-mono tabular-nums font-bold text-teal-700 block mt-0.5">
                    {report.latencyMs} ms
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-white border border-slate-200">
                  <span className="text-slate-500 block">الأصناف المنشورة للزوار حاليًا</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 block mt-0.5">
                    {report.cloudCatalogCount} صنف · {report.locationSynced ? 'الموقع مربوط' : 'الموقع بانتظار الرفع'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Cloud Admin Authorization & Sync Actions */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  {isCloudAdmin ? (
                    <Cloud className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <CloudOff className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isCloudAdmin
                      ? 'حساب المدير مربوط بقاعدة البيانات'
                      : 'ربط حساب المدير للمزامنة السحابية'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isCloudAdmin && firebaseUser?.email
                    ? `مسجل الدخول عبر ${firebaseUser.email}. أي تعديل في المنتجات أو بصمات العين أو الموقع ينعكس تلقائيًا للجميع.`
                    : `يتطلب الحفظ والكتابة في قاعدة البيانات ربط حساب Google الخاص بالمدير (${OWNER_ADMIN_EMAIL}).`}
                </p>
              </div>
            </div>

            {isCloudAdmin ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onManualCloudSync()}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  {cloudSyncing ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>مزامنة ورفع كافة البيانات الآن</span>
                </button>

                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onPullFromCloud()}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-900 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>تحديث وسحب من السحابة</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => {
                      setAuthActionError('');
                      setChromeHref('');
                      void onGoogleAdminSignIn().then((res) => {
                        if (!res.ok) {
                          if (res.error) setAuthActionError(res.error);
                          if (res.openChromeHref) setChromeHref(res.openChromeHref);
                        } else {
                          void runConnectivityCheck();
                        }
                      });
                    }}
                    className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>ربط حساب Google ومزامنة البيانات</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void onGoogleAdminRedirectSignIn()}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span>الدخول بالتحويل المباشر</span>
                  </button>
                </div>

                {authActionError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2"
                  >
                    <p className="font-medium leading-relaxed">{authActionError}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {chromeHref && (
                        <a
                          href={chromeHref}
                          target={chromeHref.startsWith('intent:') ? undefined : '_blank'}
                          rel={chromeHref.startsWith('intent:') ? undefined : 'noopener noreferrer'}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>فتح في متصفح كروم</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof window === 'undefined') return;
                          void copyTextToClipboard(window.location.href).then((copied) => {
                            onNotify?.(
                              copied
                                ? 'تم نسخ رابط التطبيق — الصقه في متصفح Google Chrome لإكمال الربط.'
                                : 'اضغط القائمة (⋮) بالأعلى واختر «الفتح في متصفح Chrome».',
                              copied ? 'success' : 'error'
                            );
                          });
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>نسخ الرابط لكروم</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Real Collections Summary Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">الجداول والمجموعات المربوطة</span>
              <span className="text-[11px] text-slate-500">Cloud Firestore</span>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {[
                { label: 'الأصناف والعروض العامة', path: 'products', count: counts.products },
                { label: 'بصمات العين المسجلة', path: 'eye_prints', count: counts.eyePrints },
                { label: 'حسابات الصيادلة والصلاحيات', path: 'sub_accounts', count: counts.subAccounts },
                { label: 'طلبات الشراء للموردين', path: 'purchase_orders', count: counts.purchaseOrders },
                { label: 'تقارير المبيعات المكتملة', path: 'completed_orders', count: counts.completedOrders },
              ].map((row) => (
                <div key={row.path} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold text-slate-900 block">{row.label}</span>
                    <span dir="ltr" className="font-mono text-[11px] text-slate-400">
                      /{row.path}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-slate-800">
                    {row.count} سجل
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Offline JSON Bridge */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs">
              <p className="font-bold text-slate-900">النسخ الاحتياطي المحلي (JSON)</p>
              <p className="text-slate-500 mt-0.5">
                تصدير أو استيراد نسخة كاملة تضم الأصناف وبصمات العين والطلبات.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBackupModal();
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <DatabaseBackup className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>إدارة النسخة الاحتياطية</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
