import { ChangeEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  MapPin,
  Package,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import { AdminFingerprintConfig } from '../data/pharmacyDefaults';
import {
  PharmacyLocation,
  PharmacyProduct,
  PurchaseOrder,
  StockAlertSettings,
} from '../types/pharmacy';
import {
  PharmacyDatabaseBackup,
  loadLastBackupTimestamp,
  parseDatabaseBackupJson,
} from '../utils/databaseBackup';

interface BackupRestoreModalProps {
  isOpen: boolean;
  products: PharmacyProduct[];
  location: PharmacyLocation;
  stockAlerts: StockAlertSettings;
  fingerprint: AdminFingerprintConfig;
  purchaseOrders: PurchaseOrder[];
  favoriteIds: string[];
  onDownloadBackup: () => { ok: boolean; filename: string; exportedAt: string };
  onRestoreBackup: (backup: PharmacyDatabaseBackup) => void;
  onClose: () => void;
}

export function BackupRestoreModal({
  isOpen,
  products,
  location,
  stockAlerts,
  fingerprint,
  purchaseOrders,
  favoriteIds,
  onDownloadBackup,
  onRestoreBackup,
  onClose,
}: BackupRestoreModalProps) {
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => loadLastBackupTimestamp());
  const [downloadMessage, setDownloadMessage] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [pendingRestore, setPendingRestore] = useState<PharmacyDatabaseBackup | null>(null);
  const [restoreFileName, setRestoreFileName] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setLastBackupAt(loadLastBackupTimestamp());
    setDownloadMessage('');
    setRestoreError('');
    setPendingRestore(null);
    setRestoreFileName('');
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

  if (!isOpen) return null;

  const handleTriggerDownload = () => {
    const res = onDownloadBackup();
    if (res.ok) {
      setLastBackupAt(res.exportedAt);
      setDownloadMessage(`تم إنشاء وتحميل الملف: ${res.filename}`);
    }
  };

  const handleSelectRestoreFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError('');
    setPendingRestore(null);
    setRestoreFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = parseDatabaseBackupJson(content);
      if (result.ok) {
        setPendingRestore(result.backup);
      } else {
        setRestoreError(result.error);
      }
    };
    reader.onerror = () => {
      setRestoreError('تعذر قراءة الملف المختار من جهازك.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    onRestoreBackup(pendingRestore);
    setPendingRestore(null);
    onClose();
  };

  const formatBackupDate = (iso: string | null) => {
    if (!iso) return 'لم يتم حفظ نسخة احتياطية بعد';
    try {
      return new Date(iso).toLocaleString('ar-YE', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-restore-modal-title"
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
              <DatabaseBackup className="w-5 h-5 text-teal-700" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="backup-restore-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                النسخة الاحتياطية لقاعدة بيانات الصيدلية (JSON)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                تحميل وحفظ نسخة كاملة تشمل المنتجات، الإعدادات، المواقع، وطلبات الشراء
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
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Backup Summary Grid */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">محتويات النسخة الاحتياطية الحالية</h3>
              <span className="text-xs text-slate-500">
                آخر نسخة: <strong className="text-slate-700">{formatBackupDate(lastBackupAt)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-start gap-2.5">
                <Package className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="text-slate-500 block">المنتجات والمخزون</span>
                  <strong className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {products.length} صنف
                  </strong>
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="text-slate-500 block">بيانات وموقع الصيدلية</span>
                  <strong className="text-sm font-bold text-slate-900 truncate block mt-0.5">
                    {location.name}
                  </strong>
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-start gap-2.5">
                <Settings className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="text-slate-500 block">الإعدادات والطلبات</span>
                  <strong className="text-sm font-bold text-slate-900 tabular-nums mt-0.5 block">
                    {purchaseOrders.length} طلب شراء · تنبيهات {stockAlerts.defaultMinThreshold}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 text-[11px] text-slate-500">
              <span>
                بصمة الشاشة: {fingerprint.enabled ? 'مفعلة' : 'غير مفعلة'} · المفضلة المحفوظة:{' '}
                {favoriteIds.length}
              </span>
              <span>الصيغة: JSON (UTF-8)</span>
            </div>

            <button
              type="button"
              onClick={handleTriggerDownload}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تحميل وحفظ النسخة الاحتياطية الكاملة (JSON)</span>
            </button>

            {downloadMessage && (
              <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-teal-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>{downloadMessage}</span>
              </div>
            )}
          </div>

          {/* Restore Section */}
          <div className="p-4 border border-slate-200 rounded-xl space-y-3 bg-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <FileJson className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                  <span>استعادة البيانات من ملف نسخة احتياطية</span>
                </h3>
                <p className="text-xs text-slate-500">
                  اختر ملف JSON محفوظًا مسبقًا لاستعادة المنتجات، الإعدادات، والموقع إلى التطبيق.
                </p>
              </div>

              <label
                htmlFor="pharmacy-json-restore-input"
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>اختيار ملف JSON</span>
              </label>
              <input
                id="pharmacy-json-restore-input"
                type="file"
                accept="application/json,.json"
                onChange={handleSelectRestoreFile}
                className="sr-only"
              />
            </div>

            {restoreError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
              >
                {restoreError}
              </div>
            )}

            {pendingRestore && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                <div className="text-xs text-amber-950 space-y-1">
                  <p className="font-bold">
                    تمت قراءة الملف: {restoreFileName}
                  </p>
                  <p>
                    يحتوي على <strong>{pendingRestore.summary.productsCount}</strong> منتج،{' '}
                    بيانات موقع <strong>{pendingRestore.data.location.name}</strong>،{' '}
                    و<strong>{pendingRestore.summary.purchaseOrdersCount}</strong> طلب شراء (تاريخ
                    التصدير: {formatBackupDate(pendingRestore.exportedAt)}).
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRestore(null);
                      setRestoreFileName('');
                    }}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRestore}
                    className="min-h-[36px] px-4 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer"
                  >
                    تأكيد استعادة النسخة الاحتياطية
                  </button>
                </div>
              </div>
            )}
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
