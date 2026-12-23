import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  EmailAlertDeliveryMode,
  PharmacyProduct,
  ScheduledAlertRunLog,
  StockAlertSettings,
} from '../types/pharmacy';
import { normalizeScheduledTimesList } from '../data/pharmacyDefaults';
import {
  dispatchEmailStockAlert,
  dispatchScheduledStockSummary,
  formatTimeArabic12h,
  getBrowserNotificationPermission,
  getExpiredProducts,
  getLocalIsoDate,
  getLowStockProducts,
  getNextScheduledCheckInfo,
  requestBrowserNotificationPermission,
  triggerBrowserStockNotification,
} from '../utils/stockAlerts';

interface StockAlertModalProps {
  isOpen: boolean;
  products: PharmacyProduct[];
  pharmacyName: string;
  settings: StockAlertSettings;
  scheduledLogs: ScheduledAlertRunLog[];
  onSaveSettings: (nextSettings: StockAlertSettings) => void;
  onAppendScheduledLog: (entry: Omit<ScheduledAlertRunLog, 'id'>) => void;
  onClearScheduledLogs: () => void;
  onEditProduct: (product: PharmacyProduct) => void;
  onOpenPurchaseOrders: () => void;
  onClose: () => void;
}

const PRESET_CHECK_TIMES: Array<{ value: string; label: string }> = [
  { value: '09:00', label: '09:00 ص (بداية الدوام)' },
  { value: '14:00', label: '02:00 م (منتصف اليوم)' },
  { value: '18:00', label: '06:00 م (المساء)' },
  { value: '21:00', label: '09:00 م (نهاية اليوم)' },
];

export function StockAlertModal({
  isOpen,
  products,
  pharmacyName,
  settings,
  scheduledLogs,
  onSaveSettings,
  onAppendScheduledLog,
  onClearScheduledLogs,
  onEditProduct,
  onOpenPurchaseOrders,
  onClose,
}: StockAlertModalProps) {
  const [defaultMinThreshold, setDefaultMinThreshold] = useState(
    String(settings.defaultMinThreshold)
  );
  const [pharmacistEmail, setPharmacistEmail] = useState(settings.pharmacistEmail);
  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState(
    settings.browserNotificationsEnabled
  );
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(settings.emailAlertsEnabled);
  const [emailDeliveryMode, setEmailDeliveryMode] = useState<EmailAlertDeliveryMode>(
    settings.emailDeliveryMode
  );
  const [scheduledCheckTimes, setScheduledCheckTimes] = useState<string[]>(
    settings.scheduledCheckTimes
  );
  const [newTimeInput, setNewTimeInput] = useState('12:00');
  const [scheduledIncludeExpired, setScheduledIncludeExpired] = useState(
    settings.scheduledIncludeExpired
  );
  const [scheduledIncludeZeroLowStock, setScheduledIncludeZeroLowStock] = useState(
    settings.scheduledIncludeZeroLowStock
  );

  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(
    () => getBrowserNotificationPermission()
  );
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingSummary, setSendingSummary] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
    mailtoUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDefaultMinThreshold(String(settings.defaultMinThreshold));
    setPharmacistEmail(settings.pharmacistEmail);
    setBrowserNotificationsEnabled(settings.browserNotificationsEnabled);
    setEmailAlertsEnabled(settings.emailAlertsEnabled);
    setEmailDeliveryMode(settings.emailDeliveryMode);
    setScheduledCheckTimes(settings.scheduledCheckTimes);
    setScheduledIncludeExpired(settings.scheduledIncludeExpired);
    setScheduledIncludeZeroLowStock(settings.scheduledIncludeZeroLowStock);
    setPermissionState(getBrowserNotificationPermission());
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
  }, [isOpen]);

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

  const parsedThreshold = Math.max(0, Math.floor(Number(defaultMinThreshold) || 0));

  const lowStockItems = useMemo(
    () => getLowStockProducts(products, parsedThreshold),
    [products, parsedThreshold]
  );

  const expiredProducts = useMemo(() => getExpiredProducts(products), [products]);

  const nextScheduledInfo = useMemo(
    () => getNextScheduledCheckInfo(scheduledCheckTimes),
    [scheduledCheckTimes]
  );

  if (!isOpen) return null;

  const isScheduleActive = emailDeliveryMode === 'scheduled' || emailDeliveryMode === 'both';

  const buildDraftSettings = (): StockAlertSettings => ({
    ...settings,
    defaultMinThreshold: parsedThreshold,
    pharmacistEmail: pharmacistEmail.trim(),
    browserNotificationsEnabled,
    emailAlertsEnabled,
    emailDeliveryMode,
    scheduledCheckTimes: normalizeScheduledTimesList(scheduledCheckTimes),
    scheduledIncludeExpired,
    scheduledIncludeZeroLowStock,
  });

  const handleAddScheduledTime = (timeToAdd: string) => {
    const normalized = normalizeScheduledTimesList([...scheduledCheckTimes, timeToAdd]);
    setScheduledCheckTimes(normalized);
  };

  const handleRemoveScheduledTime = (timeToRemove: string) => {
    setScheduledCheckTimes((prev) => prev.filter((item) => item !== timeToRemove));
  };

  const handleEnableBrowserNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setPermissionState(result);

    if (result === 'granted') {
      setBrowserNotificationsEnabled(true);
      const next = { ...buildDraftSettings(), browserNotificationsEnabled: true };
      onSaveSettings(next);

      if (lowStockItems.length > 0) {
        triggerBrowserStockNotification(lowStockItems, pharmacyName);
        setFeedback({
          tone: 'success',
          message: `تم تفعيل إشعارات المتصفح وإرسال تنبيه فوري لـ ${lowStockItems.length} صنف منخفض المخزون.`,
        });
      } else {
        try {
          new Notification(`تم تفعيل تنبيهات المخزون — ${pharmacyName}`, {
            body: 'سيتم إشعارك تلقائيًا هنا فور وصول أي صنف إلى الحد الأدنى للكمية.',
            dir: 'rtl',
            lang: 'ar',
          });
        } catch {
          // Ignore notification constructor edge errors
        }
        setFeedback({
          tone: 'success',
          message: 'تم تفعيل إشعارات المتصفح بنجاح.',
        });
      }
    } else if (result === 'denied') {
      setBrowserNotificationsEnabled(false);
      setFeedback({
        tone: 'error',
        message: 'تم حظر الإشعارات في متصفحك. يرجى السماح بالإشعارات من إعدادات الموقع في المتصفح.',
      });
    } else if (result === 'unsupported') {
      setBrowserNotificationsEnabled(false);
      setFeedback({
        tone: 'warning',
        message: 'متصفحك الحالي لا يدعم إشعارات الويب (Browser Notification).',
      });
    }
  };

  const handleTestBrowserNotification = () => {
    if (permissionState !== 'granted') {
      void handleEnableBrowserNotifications();
      return;
    }
    const itemsToNotify =
      lowStockItems.length > 0
        ? lowStockItems
        : products[0]
        ? [{ product: products[0], threshold: parsedThreshold }]
        : [];
    const sent = triggerBrowserStockNotification(itemsToNotify, pharmacyName);
    if (sent) {
      setFeedback({
        tone: 'success',
        message: 'تم إرسال إشعار اختبار عبر المتصفح بنجاح.',
      });
    } else {
      setFeedback({
        tone: 'warning',
        message: 'تعذر عرض الإشعار. تأكد من صلاحية الإشعارات في المتصفح.',
      });
    }
  };

  const handleSendInstantEmailReport = async () => {
    const draft = buildDraftSettings();
    if (!draft.pharmacistEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.pharmacistEmail)) {
      setFeedback({
        tone: 'error',
        message: 'يرجى إدخال بريد إلكتروني صحيح للصيدلي أولًا.',
      });
      return;
    }
    if (lowStockItems.length === 0) {
      setFeedback({
        tone: 'warning',
        message: 'جميع الأصناف حاليًا فوق الحد الأدنى للمخزون، لا توجد نواقص للتنبيه اللحظي.',
      });
      return;
    }

    onSaveSettings(draft);
    setSendingEmail(true);
    setFeedback(null);
    const result = await dispatchEmailStockAlert(draft, lowStockItems, pharmacyName);
    setSendingEmail(false);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    setFeedback({
      tone: result.sentViaServer ? 'success' : 'warning',
      message: result.message,
      mailtoUrl: result.sentViaServer ? undefined : result.mailtoUrl,
    });
  };

  const handleSendSummaryReportNow = async () => {
    const draft = buildDraftSettings();
    if (!draft.pharmacistEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.pharmacistEmail)) {
      setFeedback({
        tone: 'error',
        message: 'يرجى إدخال بريد إلكتروني صحيح للصيدلي قبل إرسال التقرير الملخص.',
      });
      return;
    }

    onSaveSettings(draft);
    setSendingSummary(true);
    setFeedback(null);
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}`;
    const result = await dispatchScheduledStockSummary({
      settings: draft,
      products,
      pharmacyName,
      scheduledTime: hhmm,
      allowEmptySummary: true,
    });
    setSendingSummary(false);

    onAppendScheduledLog({
      slotKey: `${getLocalIsoDate(now)}@manual-${hhmm}`,
      scheduledTime: hhmm,
      executedAt: Date.now(),
      lowStockCount: result.lowStockCount,
      expiredCount: result.expiredCount,
      status: !result.ok ? 'error' : result.sentViaServer ? 'sent_server' : 'mailto_ready',
      message: result.message,
      mailtoUrl: result.sentViaServer ? undefined : result.mailtoUrl,
    });

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    setFeedback({
      tone: result.sentViaServer ? 'success' : 'warning',
      message: result.message,
      mailtoUrl: result.sentViaServer ? undefined : result.mailtoUrl,
    });
  };

  const handleSaveForm = (e: FormEvent) => {
    e.preventDefault();
    const draft = buildDraftSettings();
    if (
      draft.emailAlertsEnabled &&
      (draft.emailDeliveryMode === 'scheduled' || draft.emailDeliveryMode === 'both') &&
      draft.scheduledCheckTimes.length === 0
    ) {
      setFeedback({
        tone: 'warning',
        message: 'يرجى إضافة وقت فحص واحد على الأقل لتفعيل التقارير المجدولة عبر البريد.',
      });
      return;
    }
    onSaveSettings(draft);
    setFeedback({
      tone: 'success',
      message:
        draft.emailDeliveryMode === 'scheduled'
          ? `تم حفظ الإعدادات — سيتم فحص المخزون وإرسال التقرير الملخص في (${draft.scheduledCheckTimes
              .map(formatTimeArabic12h)
              .join(' ، ')}) بدلاً من التنبيه اللحظي.`
          : draft.emailDeliveryMode === 'both'
          ? 'تم حفظ الإعدادات — تم تفعيل التنبيه اللحظي مع التقرير الملخص المجدول.'
          : 'تم حفظ إعدادات تنبيهات المخزون بنجاح.',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-alert-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-amber-700" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="stock-alert-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-slate-900"
              >
                إعدادات تنبيهات المخزون والتقارير المجدولة
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                تحديد الحد الأدنى وأوقات الفحص اليومية لإرسال تقرير ملخص عبر البريد الإلكتروني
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

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                feedback.tone === 'success'
                  ? 'bg-teal-50 border-teal-200 text-teal-900'
                  : feedback.tone === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <span>{feedback.message}</span>
              {feedback.mailtoUrl && (
                <a
                  href={feedback.mailtoUrl}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>فتح تطبيق البريد وإرسال التقرير</span>
                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {/* Settings Form */}
          <form onSubmit={handleSaveForm} className="space-y-5">
            {/* Threshold & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <label
                  htmlFor="alert-default-threshold"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  الحد الأدنى الافتراضي للكمية (قطعة)
                </label>
                <input
                  id="alert-default-threshold"
                  type="number"
                  min={0}
                  max={999}
                  step={1}
                  dir="ltr"
                  value={defaultMinThreshold}
                  onChange={(e) => setDefaultMinThreshold(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  يُطبق تلقائيًا على الأصناف التي لم يُحدد لها حد أدنى خاص في بطاقتها.
                </p>
              </div>

              <div>
                <label
                  htmlFor="alert-pharmacist-email"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  البريد الإلكتروني للصيدلي لتلقي التقارير والتنبيهات
                </label>
                <input
                  id="alert-pharmacist-email"
                  type="email"
                  dir="ltr"
                  value={pharmacistEmail}
                  onChange={(e) => setPharmacistEmail(e.target.value)}
                  placeholder="pharmacist@pharmacy.com"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  يُستخدم لإرسال تقرير النواقص الملخص أو التنبيهات اللحظية.
                </p>
              </div>
            </div>

            {/* Email Delivery Mode & Daily Schedule Card */}
            <div className="p-4 border border-slate-200 rounded-xl space-y-4 bg-white">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>نظام تقارير البريد الإلكتروني وجدولة الفحص اليومي</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    اختر بين التنبيه اللحظي الفوري أو فحص المخزون في أوقات محددة من اليوم وإرسال تقرير ملخص
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={emailAlertsEnabled}
                    onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
                    aria-label="تفعيل إرسال تقارير وتنبيهات البريد الإلكتروني"
                    className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                  />
                  <span>{emailAlertsEnabled ? 'مفعّل' : 'متوقف'}</span>
                </label>
              </div>

              {/* Delivery Mode Radio Options */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    value: 'scheduled' as const,
                    title: 'تقرير ملخص مجدول فقط',
                    desc: 'فحص المخزون وإرسال ملخص موحد في الأوقات المحددة يوميًا بدلاً من التنبيه اللحظي.',
                  },
                  {
                    value: 'both' as const,
                    title: 'لحظي + تقرير مجدول',
                    desc: 'إرسال تنبيه فوري عند التعديل بالإضافة إلى التقرير الملخص في أوقاته المحددة.',
                  },
                  {
                    value: 'instant' as const,
                    title: 'تنبيه لحظي فقط',
                    desc: 'إرسال بريد إلكتروني فوري في كل مرة يهبط فيها صنف إلى الحد الأدنى.',
                  },
                ].map((option) => {
                  const selected = emailDeliveryMode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setEmailDeliveryMode(option.value)}
                      className={`text-right p-3 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-50/70 border-teal-600 ring-1 ring-teal-600'
                          : 'bg-slate-50/60 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`text-xs font-bold ${
                            selected ? 'text-teal-900' : 'text-slate-800'
                          }`}
                        >
                          {option.title}
                        </span>
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            selected ? 'border-teal-700 bg-teal-700' : 'border-slate-400 bg-white'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-600">{option.desc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Scheduled Times Controls */}
              {isScheduleActive && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                      <span className="text-xs sm:text-sm font-bold text-slate-900">
                        الأوقات المحددة لفحص المخزون يوميًا
                      </span>
                    </div>

                    {nextScheduledInfo ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                        <CalendarClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>الفحص القادم: {nextScheduledInfo.label}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                        لم يتم تحديد أوقات بعد
                      </span>
                    )}
                  </div>

                  {/* Active Scheduled Times */}
                  {scheduledCheckTimes.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {scheduledCheckTimes.map((timeStr) => (
                        <div
                          key={timeStr}
                          className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 tabular-nums"
                        >
                          <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                          <span>{formatTimeArabic12h(timeStr)}</span>
                          <span className="text-[10px] text-slate-400">({timeStr})</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveScheduledTime(timeStr)}
                            aria-label={`إزالة وقت الفحص ${timeStr}`}
                            className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Custom Time + Quick Presets */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="flex items-center gap-2">
                      <label htmlFor="scheduled-time-picker" className="text-xs font-medium text-slate-700 shrink-0">
                        إضافة وقت مخصص:
                      </label>
                      <input
                        id="scheduled-time-picker"
                        type="time"
                        dir="ltr"
                        value={newTimeInput}
                        onChange={(e) => setNewTimeInput(e.target.value)}
                        className="min-h-[38px] px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddScheduledTime(newTimeInput)}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>إضافة</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">أوقات سريعة:</span>
                      {PRESET_CHECK_TIMES.map((preset) => {
                        const alreadyAdded = scheduledCheckTimes.includes(preset.value);
                        return (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() =>
                              alreadyAdded
                                ? handleRemoveScheduledTime(preset.value)
                                : handleAddScheduledTime(preset.value)
                            }
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                              alreadyAdded
                                ? 'bg-teal-700 border-teal-700 text-white'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Report Content Options */}
                  <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-700">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={scheduledIncludeExpired}
                        onChange={(e) => setScheduledIncludeExpired(e.target.checked)}
                        className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                      />
                      <span>
                        تضمين الأصناف منتهية الصلاحية في الملخص ({expiredProducts.length})
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={scheduledIncludeZeroLowStock}
                        onChange={(e) => setScheduledIncludeZeroLowStock(e.target.checked)}
                        className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                      />
                      <span>إرسال ملخص طمأنة حتى عند عدم وجود نواقص</span>
                    </label>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    يعمل المجدول تلقائيًا أثناء فتح التطبيق في المتصفح ويرسل التقرير الملخص مرة واحدة لكل موعد يومي، كما يمكنك فحص المخزون وإرسال التقرير يدويًا في أي وقت.
                  </p>
                </div>
              )}

              {/* Quick Send Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {isScheduleActive && (
                  <button
                    type="button"
                    disabled={sendingSummary}
                    onClick={() => void handleSendSummaryReportNow()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {sendingSummary ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      فحص وإرسال التقرير الملخص الآن ({lowStockItems.length} نواقص
                      {scheduledIncludeExpired && expiredProducts.length > 0
                        ? ` · ${expiredProducts.length} منتهي`
                        : ''}
                      )
                    </span>
                  </button>
                )}

                {emailDeliveryMode !== 'scheduled' && (
                  <button
                    type="button"
                    disabled={sendingEmail || lowStockItems.length === 0}
                    onClick={() => void handleSendInstantEmailReport()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {sendingEmail ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                    )}
                    <span>إرسال تنبيه لحظي بالبريد الآن ({lowStockItems.length})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Browser Notification Card */}
            <div className="p-4 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    إشعارات المتصفح (Browser Notification)
                  </h3>
                  <span className="text-xs text-slate-500">
                    —{' '}
                    <strong className="text-slate-700">
                      {permissionState === 'granted'
                        ? 'مسموح بها'
                        : permissionState === 'denied'
                        ? 'محظورة'
                        : permissionState === 'unsupported'
                        ? 'غير مدعومة'
                        : 'بانتظار الموافقة'}
                    </strong>
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  عرض إشعار على سطح المكتب عند هبوط المخزون أو عند تنفيذ الفحص المجدول.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={browserNotificationsEnabled && permissionState === 'granted'}
                    onChange={(e) => {
                      if (e.target.checked && permissionState !== 'granted') {
                        void handleEnableBrowserNotifications();
                      } else {
                        setBrowserNotificationsEnabled(e.target.checked);
                      }
                    }}
                    aria-label="تفعيل إشعارات المتصفح التلقائية"
                    className="w-4 h-4 accent-teal-700 rounded cursor-pointer"
                  />
                  <span>تفعيل</span>
                </label>

                {permissionState !== 'granted' ? (
                  <button
                    type="button"
                    onClick={() => void handleEnableBrowserNotifications()}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>طلب إذن وتفعيل</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleTestBrowserNotification}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                    <span>اختبار الإشعار</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[40px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                حفظ إعدادات التنبيه والجدولة
              </button>
            </div>
          </form>

          {/* Recent Scheduled Report History */}
          {scheduledLogs.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>سجل التقارير الملخصة الأخيرة ({scheduledLogs.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={onClearScheduledLogs}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>مسح السجل</span>
                </button>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {scheduledLogs.slice(0, 5).map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
                        <span>الموعد: {formatTimeArabic12h(entry.scheduledTime)}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 tabular-nums">
                          {new Date(entry.executedAt).toLocaleString('ar-EG', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            entry.status === 'sent_server'
                              ? 'bg-teal-100 text-teal-800'
                              : entry.status === 'mailto_ready'
                              ? 'bg-amber-100 text-amber-800'
                              : entry.status === 'skipped_clean'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {entry.status === 'sent_server'
                            ? 'تم الإرسال بالخادم'
                            : entry.status === 'mailto_ready'
                            ? 'جاهز للإرسال بالبريد'
                            : entry.status === 'skipped_clean'
                            ? 'المخزون سليم'
                            : 'تعذر الإرسال'}
                        </span>
                      </div>
                      <p className="text-slate-600 truncate">
                        نواقص: {entry.lowStockCount} | منتهي الصلاحية: {entry.expiredCount} —{' '}
                        {entry.message}
                      </p>
                    </div>

                    {entry.mailtoUrl && (
                      <a
                        href={entry.mailtoUrl}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-teal-800 font-semibold rounded-lg shrink-0"
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>فتح التقرير</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Low Stock Products List */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                <span>الأصناف التي وصلت للحد الأدنى ({lowStockItems.length})</span>
              </h3>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPurchaseOrders();
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <ClipboardList className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>طلبات الشراء للموردين</span>
              </button>
            </div>

            {lowStockItems.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-teal-700 mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800">
                  المخزون ممتاز — لا توجد أصناف عند الحد الأدنى حاليًا
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {lowStockItems.map(({ product, threshold }) => (
                  <div
                    key={product.id}
                    className="p-3.5 bg-amber-50/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-slate-900 truncate">{product.name}</p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        الكمية المتبقية:{' '}
                        <strong className={product.quantity === 0 ? 'text-rose-700' : 'text-amber-800'}>
                          {product.quantity} قطعة
                        </strong>
                        {' · '}
                        حد التنبيه: {threshold} قطعة
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditProduct(product);
                        }}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                        <span>تحديث الكمية</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
