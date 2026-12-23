import {
  AdminFingerprintConfig,
  DEFAULT_PHARMACY_LOCATION,
  DEFAULT_STOCK_ALERT_SETTINGS,
  normalizeAttendanceLog,
  normalizeEyePrints,
  normalizeScheduledTimesList,
} from '../data/pharmacyDefaults';
import {
  CompletedSaleOrder,
  EyePrintProfile,
  PRODUCT_CATEGORIES,
  PharmacistAccount,
  PharmacyLocation,
  PharmacyProduct,
  ProductCategory,
  PurchaseOrder,
  StockAlertSettings,
} from '../types/pharmacy';

const LAST_BACKUP_TIMESTAMP_KEY = 'pharmacy_last_backup_at_v1';

export interface PharmacyDatabaseBackup {
  schemaVersion: 1;
  appName: string;
  exportedAt: string;
  pharmacyName: string;
  summary: {
    productsCount: number;
    purchaseOrdersCount: number;
    favoritesCount: number;
  };
  data: {
    products: PharmacyProduct[];
    location: PharmacyLocation;
    settings: {
      stockAlerts: StockAlertSettings;
      fingerprint: AdminFingerprintConfig;
    };
    purchaseOrders: PurchaseOrder[];
    favoriteIds: string[];
    subAccounts?: PharmacistAccount[];
    completedOrders?: CompletedSaleOrder[];
    eyePrints?: EyePrintProfile[];
  };
}

export interface BackupPayloadInput {
  products: PharmacyProduct[];
  location: PharmacyLocation;
  stockAlerts: StockAlertSettings;
  fingerprint: AdminFingerprintConfig;
  purchaseOrders: PurchaseOrder[];
  favoriteIds: string[];
  subAccounts?: PharmacistAccount[];
  completedOrders?: CompletedSaleOrder[];
  eyePrints?: EyePrintProfile[];
}

export function loadLastBackupTimestamp(): string | null {
  try {
    const val = localStorage.getItem(LAST_BACKUP_TIMESTAMP_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function saveLastBackupTimestamp(isoDate: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_TIMESTAMP_KEY, isoDate);
  } catch {
    // Ignore storage quota errors
  }
}

export function buildDatabaseBackup(input: BackupPayloadInput): PharmacyDatabaseBackup {
  return {
    schemaVersion: 1,
    appName: 'نظام إدارة صيدلية الرعاية الطبية',
    exportedAt: new Date().toISOString(),
    pharmacyName: input.location.name,
    summary: {
      productsCount: input.products.length,
      purchaseOrdersCount: input.purchaseOrders.length,
      favoritesCount: input.favoriteIds.length,
    },
    data: {
      products: input.products,
      location: input.location,
      settings: {
        stockAlerts: input.stockAlerts,
        fingerprint: input.fingerprint,
      },
      purchaseOrders: input.purchaseOrders,
      favoriteIds: input.favoriteIds,
      subAccounts: input.subAccounts || [],
      completedOrders: input.completedOrders || [],
      eyePrints: input.eyePrints || [],
    },
  };
}

export function exportFullDatabaseBackupJson(input: BackupPayloadInput): {
  ok: boolean;
  filename: string;
  exportedAt: string;
} {
  const backup = buildDatabaseBackup(input);
  const jsonContent = JSON.stringify(backup, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStamp = backup.exportedAt.slice(0, 10);
  const safePrefix = (input.location.name || 'pharmacy')
    .trim()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
  const filename = `${safePrefix}-backup-${dateStamp}.json`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  saveLastBackupTimestamp(backup.exportedAt);

  return {
    ok: true,
    filename,
    exportedAt: backup.exportedAt,
  };
}

export function parseDatabaseBackupJson(
  rawText: string
): { ok: true; backup: PharmacyDatabaseBackup } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<PharmacyDatabaseBackup> & {
      products?: PharmacyProduct[];
      location?: PharmacyLocation;
    };

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'ملف النسخة الاحتياطية غير صالح.' };
    }

    const dataNode = parsed.data && typeof parsed.data === 'object' ? parsed.data : null;
    const rawProducts = dataNode?.products ?? parsed.products;

    if (!Array.isArray(rawProducts)) {
      return {
        ok: false,
        error: 'لم يتم العثور على قائمة المنتجات داخل ملف JSON المرفق.',
      };
    }

    const validCategories = new Set<ProductCategory>(PRODUCT_CATEGORIES);
    const normalizedProducts: PharmacyProduct[] = rawProducts
      .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim()
            : `restored-${Date.now()}-${idx}`,
        barcode:
          typeof item.barcode === 'string' && item.barcode.trim()
            ? item.barcode.trim()
            : undefined,
        name: item.name.trim(),
        category: validCategories.has(item.category) ? item.category : 'أدوية وعلاجات',
        scientificName: typeof item.scientificName === 'string' ? item.scientificName : '',
        tradeName: typeof item.tradeName === 'string' ? item.tradeName : '',
        activeIngredient: typeof item.activeIngredient === 'string' ? item.activeIngredient : '',
        composition: typeof item.composition === 'string' ? item.composition : '',
        indications: typeof item.indications === 'string' ? item.indications : '',
        dosage: typeof item.dosage === 'string' ? item.dosage : '',
        manufacturer: typeof item.manufacturer === 'string' ? item.manufacturer : '',
        specifications:
          typeof item.specifications === 'string' && item.specifications.trim()
            ? item.specifications
            : 'منتج صيدلاني معتمد.',
        purchasePrice:
          typeof item.purchasePrice === 'number' && Number.isFinite(item.purchasePrice) && item.purchasePrice > 0
            ? item.purchasePrice
            : undefined,
        originalPrice:
          typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice) && item.originalPrice >= 0
            ? item.originalPrice
            : 0,
        offerPrice:
          typeof item.offerPrice === 'number' &&
          Number.isFinite(item.offerPrice) &&
          item.offerPrice > 0 &&
          item.offerPrice < item.originalPrice
            ? item.offerPrice
            : undefined,
        currency: item.currency === 'ر.س' ? 'ر.س' : 'ر.ي',
        quantity:
          typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity >= 0
            ? Math.floor(item.quantity)
            : 0,
        minStockThreshold:
          typeof item.minStockThreshold === 'number' &&
          Number.isFinite(item.minStockThreshold) &&
          item.minStockThreshold >= 0
            ? Math.floor(item.minStockThreshold)
            : undefined,
        expiryDate:
          typeof item.expiryDate === 'string' && item.expiryDate.trim()
            ? item.expiryDate.trim()
            : undefined,
        supplierName: typeof item.supplierName === 'string' ? item.supplierName : '',
        supplierEmail: typeof item.supplierEmail === 'string' ? item.supplierEmail : '',
        imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : '',
        referencePhotos: Array.isArray(item.referencePhotos)
          ? item.referencePhotos
              .filter(
                (p) =>
                  p &&
                  typeof p.imageUrl === 'string' &&
                  p.imageUrl.trim().length > 0
              )
              .map((p, pIdx) => ({
                id:
                  typeof p.id === 'string' && p.id.trim()
                    ? p.id.trim()
                    : `ref-restored-${Date.now()}-${pIdx}`,
                imageUrl: p.imageUrl.trim(),
                label:
                  typeof p.label === 'string' && p.label.trim()
                    ? p.label.trim()
                    : 'صورة العبوة للموظفين',
                capturedAt:
                  typeof p.capturedAt === 'number' && Number.isFinite(p.capturedAt)
                    ? p.capturedAt
                    : Date.now(),
              }))
          : [],
        createdAt:
          typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
            ? item.createdAt
            : Date.now() - idx,
      }));

    const rawLocation = dataNode?.location ?? parsed.location;
    const normalizedLocation: PharmacyLocation =
      rawLocation && typeof rawLocation.name === 'string' && rawLocation.name.trim()
        ? {
            ...DEFAULT_PHARMACY_LOCATION,
            ...rawLocation,
            updatedAt: Date.now(),
          }
        : DEFAULT_PHARMACY_LOCATION;

    const rawStockAlerts = dataNode?.settings?.stockAlerts;
    const normalizedStockAlerts: StockAlertSettings =
      rawStockAlerts && typeof rawStockAlerts === 'object'
        ? {
            ...DEFAULT_STOCK_ALERT_SETTINGS,
            ...rawStockAlerts,
            emailDeliveryMode:
              rawStockAlerts.emailDeliveryMode === 'instant' ||
              rawStockAlerts.emailDeliveryMode === 'scheduled' ||
              rawStockAlerts.emailDeliveryMode === 'both'
                ? rawStockAlerts.emailDeliveryMode
                : DEFAULT_STOCK_ALERT_SETTINGS.emailDeliveryMode,
            scheduledCheckTimes: Array.isArray(rawStockAlerts.scheduledCheckTimes)
              ? normalizeScheduledTimesList(rawStockAlerts.scheduledCheckTimes)
              : DEFAULT_STOCK_ALERT_SETTINGS.scheduledCheckTimes,
          }
        : DEFAULT_STOCK_ALERT_SETTINGS;

    const rawFingerprint = dataNode?.settings?.fingerprint;
    const normalizedFingerprint: AdminFingerprintConfig =
      rawFingerprint && typeof rawFingerprint === 'object'
        ? {
            enabled: Boolean(rawFingerprint.enabled),
            enrolledAt:
              typeof rawFingerprint.enrolledAt === 'number' ? rawFingerprint.enrolledAt : 0,
            webAuthnCredentialId:
              typeof rawFingerprint.webAuthnCredentialId === 'string' &&
              rawFingerprint.webAuthnCredentialId.trim()
                ? rawFingerprint.webAuthnCredentialId.trim()
                : undefined,
            attendanceLog: normalizeAttendanceLog(rawFingerprint.attendanceLog),
          }
        : { enabled: false, enrolledAt: 0, attendanceLog: [] };

    const normalizedPurchaseOrders: PurchaseOrder[] = Array.isArray(dataNode?.purchaseOrders)
      ? dataNode.purchaseOrders.filter(
          (po): po is PurchaseOrder =>
            Boolean(po) &&
            typeof po.id === 'string' &&
            typeof po.poNumber === 'string' &&
            Array.isArray(po.items)
        )
      : [];

    const normalizedFavorites: string[] = Array.isArray(dataNode?.favoriteIds)
      ? Array.from(
          new Set(
            dataNode.favoriteIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0
            )
          )
        )
      : [];

    const normalizedSubAccounts: PharmacistAccount[] = Array.isArray(dataNode?.subAccounts)
      ? dataNode.subAccounts
          .filter(
            (acc): acc is PharmacistAccount =>
              Boolean(acc) &&
              typeof acc.id === 'string' &&
              typeof acc.name === 'string' &&
              typeof acc.pin === 'string' &&
              Boolean(acc.permissions)
          )
          .map((acc) => ({
            ...acc,
            webAuthnCredentialId:
              typeof acc.webAuthnCredentialId === 'string' && acc.webAuthnCredentialId.trim()
                ? acc.webAuthnCredentialId.trim()
                : undefined,
            attendanceLog: normalizeAttendanceLog(acc.attendanceLog),
          }))
      : [];

    const normalizedCompletedOrders: CompletedSaleOrder[] = Array.isArray(dataNode?.completedOrders)
      ? dataNode.completedOrders.filter(
          (order): order is CompletedSaleOrder =>
            Boolean(order) &&
            typeof order.id === 'string' &&
            typeof order.orderNumber === 'string' &&
            Array.isArray(order.items)
        )
      : [];

    const normalizedEyePrints: EyePrintProfile[] = normalizeEyePrints(dataNode?.eyePrints);

    return {
      ok: true,
      backup: {
        schemaVersion: 1,
        appName: parsed.appName || 'نظام إدارة صيدلية الرعاية الطبية',
        exportedAt: parsed.exportedAt || new Date().toISOString(),
        pharmacyName: normalizedLocation.name,
        summary: {
          productsCount: normalizedProducts.length,
          purchaseOrdersCount: normalizedPurchaseOrders.length,
          favoritesCount: normalizedFavorites.length,
        },
        data: {
          products: normalizedProducts,
          location: normalizedLocation,
          settings: {
            stockAlerts: normalizedStockAlerts,
            fingerprint: normalizedFingerprint,
          },
          purchaseOrders: normalizedPurchaseOrders,
          favoriteIds: normalizedFavorites,
          subAccounts: normalizedSubAccounts,
          completedOrders: normalizedCompletedOrders,
          eyePrints: normalizedEyePrints,
        },
      },
    };
  } catch {
    return {
      ok: false,
      error: 'تعذر قراءة ملف JSON. تأكد من أن الملف نسخة احتياطية صالحة للتطبيق.',
    };
  }
}
