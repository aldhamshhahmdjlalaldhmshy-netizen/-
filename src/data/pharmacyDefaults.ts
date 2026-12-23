import heroPharmacyImg from '../assets/images/hero_pharmacy_counter_1794769393552.jpg';
import serumImg from '../assets/images/product_vitamin_c_serum_1794769394751.jpg';
import omegaImg from '../assets/images/product_omega_vitamins_1794769393856.jpg';
import babyLotionImg from '../assets/images/product_baby_lotion_1794769393569.jpg';
import nasalSprayImg from '../assets/images/product_saline_spray_1794769395112.jpg';
import {
  ActiveAuthSession,
  CompletedSaleOrder,
  CompletedSaleOrderItem,
  EmployeeAttendanceEntry,
  EyePrintProfile,
  OrderCartItem,
  PharmacistAccount,
  PharmacistPermissionKey,
  PharmacistPermissions,
  PharmacyLocation,
  PharmacyProduct,
  PurchaseOrder,
  StockAlertSettings,
} from '../types/pharmacy';

export const HERO_PHARMACY_IMAGE = heroPharmacyImg;

const PRODUCTS_STORAGE_KEY = 'pharmacy_promo_products_v1';
const LOCATION_STORAGE_KEY = 'pharmacy_promo_location_v1';
const ADMIN_PIN_STORAGE_KEY = 'pharmacy_admin_pin_v1';
const ADMIN_SESSION_KEY = 'pharmacy_admin_session_v1';
const FAVORITES_STORAGE_KEY = 'pharmacy_customer_favorites_v1';
const STOCK_ALERT_SETTINGS_KEY = 'pharmacy_stock_alert_settings_v1';
const ORDER_CART_STORAGE_KEY = 'pharmacy_customer_order_cart_v1';
const PURCHASE_ORDERS_STORAGE_KEY = 'pharmacy_purchase_orders_v1';
const CURRENCY_YER_MIGRATION_KEY = 'pharmacy_currency_yer_migrated_v1';
const ADMIN_FINGERPRINT_KEY = 'pharmacy_admin_screen_fingerprint_v1';
const SUB_ACCOUNTS_STORAGE_KEY = 'pharmacy_sub_accounts_v1';
const AUTH_SESSION_DETAIL_KEY = 'pharmacy_auth_session_detail_v1';
const COMPLETED_ORDERS_STORAGE_KEY = 'pharmacy_completed_sales_orders_v1';
const EYE_PRINTS_STORAGE_KEY = 'pharmacy_eye_prints_v1';
export const DEFAULT_ADMIN_PIN = '1234';

export interface AdminFingerprintConfig {
  enabled: boolean;
  enrolledAt: number;
  webAuthnCredentialId?: string;
  attendanceLog?: EmployeeAttendanceEntry[];
}

export function normalizeAttendanceLog(raw: unknown): EmployeeAttendanceEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is EmployeeAttendanceEntry =>
        Boolean(entry) &&
        typeof entry.id === 'string' &&
        typeof entry.checkInAt === 'number' &&
        Number.isFinite(entry.checkInAt)
    )
    .map((entry) => {
      const checkOutAt =
        typeof entry.checkOutAt === 'number' && Number.isFinite(entry.checkOutAt)
          ? entry.checkOutAt
          : undefined;
      const computedDuration =
        typeof entry.durationMinutes === 'number' && Number.isFinite(entry.durationMinutes)
          ? Math.max(0, Math.round(entry.durationMinutes))
          : checkOutAt !== undefined
            ? Math.max(0, Math.round((checkOutAt - entry.checkInAt) / 60000))
            : undefined;
      return {
        id: entry.id,
        date:
          typeof entry.date === 'string' && entry.date.trim()
            ? entry.date.trim()
            : new Date(entry.checkInAt).toISOString().slice(0, 10),
        checkInAt: entry.checkInAt,
        checkOutAt,
        durationMinutes: computedDuration,
        verificationMethod:
          entry.verificationMethod === 'webauthn'
            ? ('webauthn' as const)
            : ('inscreen_fingerprint' as const),
        note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : undefined,
      };
    })
    .sort((a, b) => b.checkInAt - a.checkInAt);
}

export const FULL_ADMIN_PERMISSIONS: PharmacistPermissions = {
  manageProducts: true,
  managePricing: true,
  exportData: true,
  importPdf: true,
  manageInventoryAlerts: true,
  manageLocation: true,
  manageSubAccounts: true,
};

export const OWNER_AUTH_SESSION: ActiveAuthSession = {
  role: 'owner',
  displayName: 'المدير العام',
  roleTitle: 'صاحب الصيدلية',
  permissions: FULL_ADMIN_PERMISSIONS,
};

export const PERMISSION_DEFINITIONS: Array<{
  key: PharmacistPermissionKey;
  label: string;
  description: string;
}> = [
  {
    key: 'manageProducts',
    label: 'إدارة الأصناف والمخزون',
    description: 'إضافة أصناف جديدة وتعديل بيانات المنتج والكميات والحذف.',
  },
  {
    key: 'managePricing',
    label: 'إدارة الأسعار',
    description: 'تعديل السعر الأساسي، أسعار العروض، العملة، ونسبة الربح (+20%).',
  },
  {
    key: 'exportData',
    label: 'تصدير البيانات',
    description: 'تصدير CSV وإنشاء أو استعادة النسخة الاحتياطية الكاملة (JSON).',
  },
  {
    key: 'importPdf',
    label: 'استيراد PDF والبحث الذكي',
    description: 'رفع ملفات PDF والصور وجلب بيانات الأصناف من الإنترنت.',
  },
  {
    key: 'manageInventoryAlerts',
    label: 'تنبيهات المخزون وطلبات الشراء والباركود',
    description: 'ضبط حدود التنبيه، توليد طلبات الشراء للموردين، وطباعة الباركود.',
  },
  {
    key: 'manageLocation',
    label: 'إدارة بيانات وموقع الصيدلية',
    description: 'تعديل اسم الصيدلية، العنوان، رقم الهاتف، وإحداثيات GPS.',
  },
  {
    key: 'manageSubAccounts',
    label: 'إدارة حسابات الصيادلة والصلاحيات',
    description: 'إنشاء وتعديل حسابات فرعية وتقييد وصول الصيادلة للأدوات.',
  },
];

export const ROLE_PERMISSION_PRESETS: Array<{
  id: string;
  title: string;
  summary: string;
  permissions: PharmacistPermissions;
}> = [
  {
    id: 'shift-pharmacist',
    title: 'صيدلي مناوب (مقيد)',
    summary: 'تعديل الكميات والمواصفات فقط — بدون إدارة الأسعار أو تصدير البيانات أو الموقع',
    permissions: {
      manageProducts: true,
      managePricing: false,
      exportData: false,
      importPdf: false,
      manageInventoryAlerts: true,
      manageLocation: false,
      manageSubAccounts: false,
    },
  },
  {
    id: 'inventory-supervisor',
    title: 'مشرف مخزون وطلبات',
    summary: 'إدارة الأصناف واستيراد PDF وطلبات الشراء — بدون تصدير البيانات أو إدارة الحسابات',
    permissions: {
      manageProducts: true,
      managePricing: true,
      exportData: false,
      importPdf: true,
      manageInventoryAlerts: true,
      manageLocation: false,
      manageSubAccounts: false,
    },
  },
  {
    id: 'pricing-auditor',
    title: 'محاسب ومدقق بيانات',
    summary: 'إدارة الأسعار وتصدير البيانات والتقارير — بدون تعديل الموقع أو الحسابات',
    permissions: {
      manageProducts: false,
      managePricing: true,
      exportData: true,
      importPdf: false,
      manageInventoryAlerts: true,
      manageLocation: false,
      manageSubAccounts: false,
    },
  },
];

export const DEFAULT_STOCK_ALERT_SETTINGS: StockAlertSettings = {
  defaultMinThreshold: 5,
  pharmacistEmail: '',
  browserNotificationsEnabled: false,
  emailAlertsEnabled: true,
  emailDeliveryMode: 'scheduled',
  scheduledCheckTimes: ['09:00', '21:00'],
  scheduledIncludeExpired: true,
  scheduledIncludeZeroLowStock: false,
  lastScheduledRunSlot: '',
  defaultSupplierName: 'المستودع الدوائي الرئيسي',
  defaultSupplierEmail: '',
  defaultReorderQuantity: 20,
  autoGeneratePurchaseOrder: true,
};

export const DEFAULT_PRODUCTS: PharmacyProduct[] = [
  {
    id: 'prod-vit-c-serum',
    name: 'سيروم فيتامين سي النقي لتفتيح ونضارة البشرة — ٣٠ مل',
    category: 'عناية بالبشرة',
    scientificName: 'L-Ascorbic Acid + Hyaluronic Acid Serum',
    tradeName: 'Aurora Vitamin C 15% Serum',
    activeIngredient: 'حمض الأسكوربيك المستقر (Vitamin C) + حمض الهيالورونيك',
    composition: '١٥٪ فيتامين سي مستقر، ١٪ حمض الهيالورونيك، فيتامين E، خلاصة مضادات الأكسدة',
    indications: 'للبالغين الراغبين في توحيد لون البشرة، تقليل التصبغات، وزيادة نضارة الوجه.',
    dosage: 'توضع ٣ إلى ٤ نقاط صباحًا على بشرة نظيفة وجافة قبل واقي الشمس.',
    manufacturer: 'أورورا ديرما (Aurora Derma)',
    specifications:
      'الحجم: ٣٠ مل · مناسب لجميع أنواع البشرة · يمتص بسرعة دون ترك أثر دهني.',
    originalPrice: 145,
    offerPrice: 109,
    currency: 'ر.ي',
    quantity: 14,
    imageUrl: serumImg,
    createdAt: 1731650000000,
  },
  {
    id: 'prod-omega-3',
    name: 'أوميغا ٣ عالي التركيز لدعم صحة القلب والمناعة — ٩٠ كبسولة',
    category: 'فيتامينات ومكملات',
    scientificName: 'Omega-3 Polyunsaturated Fatty Acids (EPA / DHA)',
    tradeName: 'Nature’s Omega+ Clinical Strength',
    activeIngredient: 'أحماض أوميغا ٣ الدهنية (EPA / DHA)',
    composition: 'زيت السمك النقي ١٤٠٠ ملغ (يحتوي على ٨٠٠ ملغ EPA و٦٠٠ ملغ DHA لكل جرعة)',
    indications: 'للبالغين لدعم صحة القلب والأوعية الدموية، وظائف الدماغ، وصحة المفاصل.',
    dosage: 'كبسولة واحدة إلى كبسولتين يوميًا مع الوجبة الرئيسية أو حسب إرشاد الطبيب.',
    manufacturer: 'نيتشرز أوميغا+ (Nature’s Omega+)',
    specifications:
      'العبوة: ٩٠ كبسولة هلامية رخوة · خالٍ من المعادن الثقيلة ومختبر مخبريًا.',
    originalPrice: 120,
    offerPrice: 89,
    currency: 'ر.ي',
    quantity: 3,
    imageUrl: omegaImg,
    createdAt: 1731640000000,
  },
  {
    id: 'prod-baby-lotion',
    name: 'لوشن مرطب ومهدئ بالشوفان والبابونج لبشرة الأطفال — ٢٥٠ مل',
    category: 'عناية بالطفل',
    scientificName: 'Colloidal Oatmeal & Chamomile Emollient Lotion',
    tradeName: 'Blossom & Sprout Baby Lotion',
    activeIngredient: 'دقيق الشوفان الغروي + خلاصة البابونج',
    composition: 'مستخلص الشوفان الطبيعي، خلاصة زهرة البابونج، جلسرين نباتي، بانثينول مرطب',
    indications: 'للرضع والأطفال ذوي البشرة الحساسة أو الجافة لتهدئة الاحمرار والترطيب اليومي.',
    dosage: 'يُدهن بلطف على بشرة الطفل بعد الاستحمام أو مرتين يوميًا عند الحاجة.',
    manufacturer: 'بلوسوم آند سبراوت (Blossom & Sprout)',
    specifications:
      'الحجم: ٢٥٠ مل · تركيبة طبية لطيفة خالية من العطور والبارابين والكحول.',
    originalPrice: 85,
    offerPrice: 68,
    currency: 'ر.ي',
    quantity: 9,
    imageUrl: babyLotionImg,
    createdAt: 1731630000000,
  },
  {
    id: 'prod-saline-spray',
    name: 'بخاخ أنف بمحلول ملحي طبيعي خالٍ من المواد الحافظة — ١٢٠ مل',
    category: 'أدوية وعلاجات',
    scientificName: 'Isotonic Sodium Chloride 0.9% Nasal Solution',
    tradeName: 'Aquanase Isotonic Nasal Spray',
    activeIngredient: 'كلوريد الصوديوم المعقم (Sodium Chloride)',
    composition: 'محلول ملحي متعادل التوتر ٠.٩٪ كلوريد الصوديوم في ماء نقي معقم',
    indications: 'للكبار والأطفال لترطيب الممرات الأنفية وتخفيف احتقان الأنف والحساسية ونزلات البرد.',
    dosage: 'بخة إلى بختين في كل فتحة أنف عند الحاجة، حتى ٤ إلى ٦ مرات يوميًا.',
    manufacturer: 'أكوانيز (Aquanase)',
    specifications:
      'الحجم: ١٢٠ مل · خالٍ من الأدوية والمواد الحافظة ومناسب للاستخدام اليومي المتكرر.',
    originalPrice: 48,
    offerPrice: 36,
    currency: 'ر.ي',
    quantity: 4,
    imageUrl: nasalSprayImg,
    createdAt: 1731620000000,
  },
];

export const DEFAULT_PHARMACY_LOCATION: PharmacyLocation = {
  name: 'صيدلية الرعاية الطبية',
  address: 'شارع الملك فهد، حي العليا، بجوار المركز الطبي التخصصي، مبنى رقم ١٤',
  workingHours: 'يوميًا من ٨:٠٠ صباحًا حتى ١٢:٠٠ منتصف الليل (الجمعة: ٤:٠٠ عصرًا – ١٢:٠٠ منتصف الليل)',
  phone: '+966500123456',
  googleMapsUrl: 'https://www.google.com/maps?q=24.7136,46.6753',
  latitude: 24.7136,
  longitude: 46.6753,
  updatedAt: 1731620000000,
};

export function loadProducts(): PharmacyProduct[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PRODUCTS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return DEFAULT_PRODUCTS;
    }

    let needsYerMigration = false;
    try {
      needsYerMigration = localStorage.getItem(CURRENCY_YER_MIGRATION_KEY) !== '1';
    } catch {
      needsYerMigration = false;
    }

    const mapped = parsed.map((item) => {
      const typed = item as Partial<PharmacyProduct>;
      const resolvedCurrency =
        needsYerMigration || typed.currency !== 'ر.س' ? 'ر.ي' : typed.currency;
      return {
        ...(item as PharmacyProduct),
        barcode:
          typeof typed.barcode === 'string' && typed.barcode.trim()
            ? typed.barcode.trim()
            : undefined,
        currency: resolvedCurrency as PharmacyProduct['currency'],
        scientificName: typeof typed.scientificName === 'string' ? typed.scientificName : '',
        tradeName: typeof typed.tradeName === 'string' ? typed.tradeName : '',
        activeIngredient: typeof typed.activeIngredient === 'string' ? typed.activeIngredient : '',
        composition: typeof typed.composition === 'string' ? typed.composition : '',
        indications: typeof typed.indications === 'string' ? typed.indications : '',
        dosage: typeof typed.dosage === 'string' ? typed.dosage : '',
        manufacturer: typeof typed.manufacturer === 'string' ? typed.manufacturer : '',
        specifications:
          typeof typed.specifications === 'string' && typed.specifications.trim()
            ? typed.specifications
            : 'منتج صيدلاني معتمد — تواصل مع الصيدلي للحصول على إرشادات الاستخدام التفصيلية.',
        quantity:
          typeof typed.quantity === 'number' && Number.isFinite(typed.quantity)
            ? Math.max(0, Math.floor(typed.quantity))
            : 10,
        minStockThreshold:
          typeof typed.minStockThreshold === 'number' &&
          Number.isFinite(typed.minStockThreshold) &&
          typed.minStockThreshold >= 0
            ? Math.floor(typed.minStockThreshold)
            : undefined,
        expiryDate:
          typeof typed.expiryDate === 'string' && typed.expiryDate.trim()
            ? typed.expiryDate.trim()
            : undefined,
        supplierName: typeof typed.supplierName === 'string' ? typed.supplierName : '',
        supplierEmail: typeof typed.supplierEmail === 'string' ? typed.supplierEmail : '',
        referencePhotos: Array.isArray(typed.referencePhotos)
          ? typed.referencePhotos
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
                    : `ref-${Date.now()}-${pIdx}`,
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
      };
    });

    if (needsYerMigration) {
      try {
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(mapped));
        localStorage.setItem(CURRENCY_YER_MIGRATION_KEY, '1');
      } catch {
        // Ignore storage quota errors
      }
    }

    return mapped;
  } catch {
    return DEFAULT_PRODUCTS;
  }
}

export function saveProducts(products: PharmacyProduct[]): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'تعذر الحفظ في المتصفح بسبب امتلاء مساحة التخزين المحلية (جرب صورة أصغر حجمًا أو رابط صورة).',
    };
  }
}

export function loadPharmacyLocation(): PharmacyLocation {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PHARMACY_LOCATION;
    }
    const parsed = JSON.parse(raw) as Partial<PharmacyLocation>;
    if (!parsed || typeof parsed.name !== 'string') {
      return DEFAULT_PHARMACY_LOCATION;
    }
    return {
      ...DEFAULT_PHARMACY_LOCATION,
      ...parsed,
    };
  } catch {
    return DEFAULT_PHARMACY_LOCATION;
  }
}

export function savePharmacyLocation(location: PharmacyLocation): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'تعذر حفظ بيانات الموقع في مساحة التخزين المحلية.',
    };
  }
}

export function loadAdminPin(): string {
  try {
    const saved = localStorage.getItem(ADMIN_PIN_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

export function saveAdminPin(pin: string): void {
  try {
    localStorage.setItem(ADMIN_PIN_STORAGE_KEY, pin.trim());
  } catch {
    // Ignore storage quota errors for PIN
  }
}

export function loadAdminFingerprint(): AdminFingerprintConfig {
  try {
    const raw = localStorage.getItem(ADMIN_FINGERPRINT_KEY);
    if (!raw) return { enabled: false, enrolledAt: 0, attendanceLog: [] };
    const parsed = JSON.parse(raw) as Partial<AdminFingerprintConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      enrolledAt: typeof parsed.enrolledAt === 'number' ? parsed.enrolledAt : 0,
      webAuthnCredentialId:
        typeof parsed.webAuthnCredentialId === 'string' && parsed.webAuthnCredentialId.trim()
          ? parsed.webAuthnCredentialId.trim()
          : undefined,
      attendanceLog: normalizeAttendanceLog(parsed.attendanceLog),
    };
  } catch {
    return { enabled: false, enrolledAt: 0, attendanceLog: [] };
  }
}

export function saveAdminFingerprint(config: AdminFingerprintConfig): void {
  try {
    localStorage.setItem(ADMIN_FINGERPRINT_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAdminSession(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAdminSession(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    } else {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      sessionStorage.removeItem(AUTH_SESSION_DETAIL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadSubAccounts(): PharmacistAccount[] {
  try {
    const raw = localStorage.getItem(SUB_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (acc): acc is PharmacistAccount =>
          Boolean(acc) &&
          typeof acc.id === 'string' &&
          typeof acc.name === 'string' &&
          typeof acc.pin === 'string' &&
          Boolean(acc.permissions)
      )
      .map((acc) => ({
        id: acc.id,
        name: acc.name.trim(),
        roleTitle: typeof acc.roleTitle === 'string' && acc.roleTitle.trim() ? acc.roleTitle.trim() : 'صيدلي مناوب',
        pin: acc.pin.trim(),
        active: typeof acc.active === 'boolean' ? acc.active : true,
        permissions: {
          manageProducts: Boolean(acc.permissions.manageProducts),
          managePricing: Boolean(acc.permissions.managePricing),
          exportData: Boolean(acc.permissions.exportData),
          importPdf: Boolean(acc.permissions.importPdf),
          manageInventoryAlerts: Boolean(acc.permissions.manageInventoryAlerts),
          manageLocation: Boolean(acc.permissions.manageLocation),
          manageSubAccounts: Boolean(acc.permissions.manageSubAccounts),
        },
        createdAt: typeof acc.createdAt === 'number' ? acc.createdAt : Date.now(),
        webAuthnCredentialId:
          typeof acc.webAuthnCredentialId === 'string' && acc.webAuthnCredentialId.trim()
            ? acc.webAuthnCredentialId.trim()
            : undefined,
        attendanceLog: normalizeAttendanceLog(acc.attendanceLog),
      }));
  } catch {
    return [];
  }
}

export function saveSubAccounts(accounts: PharmacistAccount[]): void {
  try {
    localStorage.setItem(SUB_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeEyePrints(raw: unknown): EyePrintProfile[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is EyePrintProfile =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        Array.isArray(item.descriptor) &&
        item.descriptor.length >= 32
    )
    .map((item) => ({
      id: item.id.trim(),
      label: item.label.trim() || 'بصمة عين مسجلة',
      eyeSide: item.eyeSide === 'left' ? ('left' as const) : ('right' as const),
      ownerType: item.ownerType === 'pharmacist' ? ('pharmacist' as const) : ('owner' as const),
      accountId:
        typeof item.accountId === 'string' && item.accountId.trim()
          ? item.accountId.trim()
          : undefined,
      displayName:
        typeof item.displayName === 'string' && item.displayName.trim()
          ? item.displayName.trim()
          : 'المدير العام',
      roleTitle:
        typeof item.roleTitle === 'string' && item.roleTitle.trim()
          ? item.roleTitle.trim()
          : 'صاحب الصيدلية',
      descriptor: item.descriptor
        .slice(0, 256)
        .map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)),
      irisHueMean:
        typeof item.irisHueMean === 'number' && Number.isFinite(item.irisHueMean)
          ? item.irisHueMean
          : 0,
      lateralAsymmetry:
        typeof item.lateralAsymmetry === 'number' && Number.isFinite(item.lateralAsymmetry)
          ? item.lateralAsymmetry
          : 0,
      qualityScore:
        typeof item.qualityScore === 'number' && Number.isFinite(item.qualityScore)
          ? Math.max(0, Math.min(100, Math.round(item.qualityScore)))
          : 80,
      thumbnailDataUrl:
        typeof item.thumbnailDataUrl === 'string' && item.thumbnailDataUrl.startsWith('data:image/')
          ? item.thumbnailDataUrl.slice(0, 40000)
          : undefined,
      enrolledAt:
        typeof item.enrolledAt === 'number' && Number.isFinite(item.enrolledAt)
          ? item.enrolledAt
          : Date.now(),
    }))
    .sort((a, b) => b.enrolledAt - a.enrolledAt);
}

export function loadEyePrints(): EyePrintProfile[] {
  try {
    const raw = localStorage.getItem(EYE_PRINTS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeEyePrints(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveEyePrints(eyePrints: EyePrintProfile[]): void {
  try {
    localStorage.setItem(EYE_PRINTS_STORAGE_KEY, JSON.stringify(eyePrints));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAuthSessionDetail(): ActiveAuthSession | null {
  try {
    if (!loadAdminSession()) return null;
    const raw = sessionStorage.getItem(AUTH_SESSION_DETAIL_KEY);
    if (!raw) return OWNER_AUTH_SESSION;
    const parsed = JSON.parse(raw) as Partial<ActiveAuthSession>;
    if (parsed.role === 'pharmacist' && parsed.permissions) {
      return {
        role: 'pharmacist',
        accountId: typeof parsed.accountId === 'string' ? parsed.accountId : undefined,
        displayName:
          typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim()
            : 'صيدلي فرعي',
        roleTitle:
          typeof parsed.roleTitle === 'string' && parsed.roleTitle.trim()
            ? parsed.roleTitle.trim()
            : 'صيدلي',
        permissions: {
          manageProducts: Boolean(parsed.permissions.manageProducts),
          managePricing: Boolean(parsed.permissions.managePricing),
          exportData: Boolean(parsed.permissions.exportData),
          importPdf: Boolean(parsed.permissions.importPdf),
          manageInventoryAlerts: Boolean(parsed.permissions.manageInventoryAlerts),
          manageLocation: Boolean(parsed.permissions.manageLocation),
          manageSubAccounts: Boolean(parsed.permissions.manageSubAccounts),
        },
      };
    }
    return OWNER_AUTH_SESSION;
  } catch {
    return loadAdminSession() ? OWNER_AUTH_SESSION : null;
  }
}

export function saveAuthSessionDetail(session: ActiveAuthSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      sessionStorage.removeItem(AUTH_SESSION_DETAIL_KEY);
      return;
    }
    sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    sessionStorage.setItem(AUTH_SESSION_DETAIL_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function loadFavoriteIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))
    );
  } catch {
    return [];
  }
}

export function saveFavoriteIds(ids: string[]): void {
  try {
    const clean = Array.from(
      new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0))
    );
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeScheduledTimesList(times: unknown): string[] {
  if (!Array.isArray(times)) return [];
  const valid = new Set<string>();
  for (const raw of times) {
    if (typeof raw !== 'string') continue;
    const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) continue;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      valid.add(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
    }
  }
  return Array.from(valid).sort();
}

export function loadStockAlertSettings(): StockAlertSettings {
  try {
    const raw = localStorage.getItem(STOCK_ALERT_SETTINGS_KEY);
    if (!raw) return DEFAULT_STOCK_ALERT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StockAlertSettings>;
    const deliveryMode: StockAlertSettings['emailDeliveryMode'] =
      parsed.emailDeliveryMode === 'instant' ||
      parsed.emailDeliveryMode === 'scheduled' ||
      parsed.emailDeliveryMode === 'both'
        ? parsed.emailDeliveryMode
        : DEFAULT_STOCK_ALERT_SETTINGS.emailDeliveryMode;
    const normalizedTimes = Array.isArray(parsed.scheduledCheckTimes)
      ? normalizeScheduledTimesList(parsed.scheduledCheckTimes)
      : DEFAULT_STOCK_ALERT_SETTINGS.scheduledCheckTimes;

    return {
      defaultMinThreshold:
        typeof parsed.defaultMinThreshold === 'number' &&
        Number.isFinite(parsed.defaultMinThreshold) &&
        parsed.defaultMinThreshold >= 0
          ? Math.floor(parsed.defaultMinThreshold)
          : DEFAULT_STOCK_ALERT_SETTINGS.defaultMinThreshold,
      pharmacistEmail:
        typeof parsed.pharmacistEmail === 'string' ? parsed.pharmacistEmail.trim() : '',
      browserNotificationsEnabled: Boolean(parsed.browserNotificationsEnabled),
      emailAlertsEnabled:
        typeof parsed.emailAlertsEnabled === 'boolean'
          ? parsed.emailAlertsEnabled
          : DEFAULT_STOCK_ALERT_SETTINGS.emailAlertsEnabled,
      emailDeliveryMode: deliveryMode,
      scheduledCheckTimes: normalizedTimes,
      scheduledIncludeExpired:
        typeof parsed.scheduledIncludeExpired === 'boolean'
          ? parsed.scheduledIncludeExpired
          : DEFAULT_STOCK_ALERT_SETTINGS.scheduledIncludeExpired,
      scheduledIncludeZeroLowStock:
        typeof parsed.scheduledIncludeZeroLowStock === 'boolean'
          ? parsed.scheduledIncludeZeroLowStock
          : DEFAULT_STOCK_ALERT_SETTINGS.scheduledIncludeZeroLowStock,
      lastScheduledRunSlot:
        typeof parsed.lastScheduledRunSlot === 'string' ? parsed.lastScheduledRunSlot : '',
      defaultSupplierName:
        typeof parsed.defaultSupplierName === 'string' && parsed.defaultSupplierName.trim()
          ? parsed.defaultSupplierName.trim()
          : DEFAULT_STOCK_ALERT_SETTINGS.defaultSupplierName,
      defaultSupplierEmail:
        typeof parsed.defaultSupplierEmail === 'string'
          ? parsed.defaultSupplierEmail.trim()
          : '',
      defaultReorderQuantity:
        typeof parsed.defaultReorderQuantity === 'number' &&
        Number.isFinite(parsed.defaultReorderQuantity) &&
        parsed.defaultReorderQuantity >= 1
          ? Math.floor(parsed.defaultReorderQuantity)
          : DEFAULT_STOCK_ALERT_SETTINGS.defaultReorderQuantity,
      autoGeneratePurchaseOrder:
        typeof parsed.autoGeneratePurchaseOrder === 'boolean'
          ? parsed.autoGeneratePurchaseOrder
          : DEFAULT_STOCK_ALERT_SETTINGS.autoGeneratePurchaseOrder,
    };
  } catch {
    return DEFAULT_STOCK_ALERT_SETTINGS;
  }
}

export function saveStockAlertSettings(settings: StockAlertSettings): void {
  try {
    localStorage.setItem(STOCK_ALERT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOrderCart(): OrderCartItem[] {
  try {
    const raw = localStorage.getItem(ORDER_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is OrderCartItem =>
          Boolean(item) &&
          typeof item.productId === 'string' &&
          item.productId.trim().length > 0 &&
          typeof item.quantity === 'number' &&
          Number.isFinite(item.quantity) &&
          item.quantity >= 1
      )
      .map((item) => ({
        productId: item.productId,
        quantity: Math.floor(item.quantity),
      }));
  } catch {
    return [];
  }
}

export function saveOrderCart(cart: OrderCartItem[]): void {
  try {
    localStorage.setItem(ORDER_CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPurchaseOrders(): PurchaseOrder[] {
  try {
    const raw = localStorage.getItem(PURCHASE_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (po): po is PurchaseOrder =>
        Boolean(po) &&
        typeof po.id === 'string' &&
        typeof po.poNumber === 'string' &&
        Array.isArray(po.items)
    );
    return valid.map((po) => ({
      ...po,
      items: po.items.map((item) => ({
        ...item,
        currency: item.currency === 'ر.س' ? 'ر.ي' : item.currency || 'ر.ي',
      })),
    }));
  } catch {
    return [];
  }
}

export function savePurchaseOrders(orders: PurchaseOrder[]): void {
  try {
    localStorage.setItem(PURCHASE_ORDERS_STORAGE_KEY, JSON.stringify(orders));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveSaleUnitMetrics(product: PharmacyProduct): {
  unitPrice: number;
  unitCost: number;
  hasExplicitCost: boolean;
} {
  const hasDiscount =
    typeof product.offerPrice === 'number' &&
    product.offerPrice > 0 &&
    product.offerPrice < product.originalPrice;
  const unitPrice = hasDiscount ? (product.offerPrice as number) : product.originalPrice;

  if (
    typeof product.purchasePrice === 'number' &&
    Number.isFinite(product.purchasePrice) &&
    product.purchasePrice > 0
  ) {
    return {
      unitPrice,
      unitCost: Number(product.purchasePrice.toFixed(2)),
      hasExplicitCost: true,
    };
  }

  // Fallback uses the pharmacy's standard +20% markup margin when purchase price wasn't entered
  const estimatedCost = unitPrice > 0 ? Number((unitPrice / 1.2).toFixed(2)) : 0;
  return {
    unitPrice,
    unitCost: estimatedCost,
    hasExplicitCost: false,
  };
}

export function buildSaleOrderItemFromProduct(
  product: PharmacyProduct,
  quantity: number
): CompletedSaleOrderItem {
  const { unitPrice, unitCost, hasExplicitCost } = resolveSaleUnitMetrics(product);
  return {
    productId: product.id,
    productName: product.name,
    category: product.category,
    quantity: Math.max(1, Math.floor(quantity)),
    unitPrice,
    unitCost,
    hasExplicitCost,
    currency: product.currency,
  };
}

export function createDefaultCompletedOrders(
  referenceDate: Date = new Date()
): CompletedSaleOrder[] {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const todayDay = referenceDate.getDate();

  const makeDayTimestamp = (targetDay: number, hour: number) => {
    const clampedDay = Math.max(1, Math.min(todayDay, targetDay));
    return new Date(year, month, clampedDay, hour, 20, 0).getTime();
  };

  const [serum, omega, babyLotion, nasalSpray] = DEFAULT_PRODUCTS;

  const blueprints: Array<{
    id: string;
    dayOffsetRatio: number;
    hour: number;
    customerName: string;
    source: CompletedSaleOrder['source'];
    lines: Array<{ product: PharmacyProduct; qty: number }>;
  }> = [
    {
      id: 'sale-seed-1',
      dayOffsetRatio: 0.12,
      hour: 10,
      customerName: 'سارة أحمد',
      source: 'proforma',
      lines: [
        { product: serum, qty: 2 },
        { product: babyLotion, qty: 1 },
      ],
    },
    {
      id: 'sale-seed-2',
      dayOffsetRatio: 0.28,
      hour: 13,
      customerName: 'عبدالله محمد',
      source: 'direct',
      lines: [
        { product: omega, qty: 3 },
        { product: nasalSpray, qty: 2 },
      ],
    },
    {
      id: 'sale-seed-3',
      dayOffsetRatio: 0.45,
      hour: 17,
      customerName: 'أم ريم',
      source: 'proforma',
      lines: [
        { product: babyLotion, qty: 3 },
        { product: nasalSpray, qty: 4 },
      ],
    },
    {
      id: 'sale-seed-4',
      dayOffsetRatio: 0.64,
      hour: 11,
      customerName: 'خالد المنصور',
      source: 'inquiry',
      lines: [
        { product: serum, qty: 3 },
        { product: omega, qty: 2 },
      ],
    },
    {
      id: 'sale-seed-5',
      dayOffsetRatio: 0.82,
      hour: 19,
      customerName: 'منى علي',
      source: 'proforma',
      lines: [
        { product: omega, qty: 4 },
        { product: serum, qty: 2 },
        { product: nasalSpray, qty: 3 },
      ],
    },
    {
      id: 'sale-seed-6',
      dayOffsetRatio: 1,
      hour: 15,
      customerName: 'فهد القحطاني',
      source: 'direct',
      lines: [
        { product: serum, qty: 2 },
        { product: babyLotion, qty: 2 },
      ],
    },
  ];

  const ymCode = `${year}${String(month + 1).padStart(2, '0')}`;

  const currentMonthOrders: CompletedSaleOrder[] = blueprints.map((bp, idx) => {
    const targetDay =
      bp.dayOffsetRatio >= 1 ? todayDay : Math.max(1, Math.round(todayDay * bp.dayOffsetRatio));
    return {
      id: bp.id,
      orderNumber: `ORD-${ymCode}-10${idx + 1}`,
      customerName: bp.customerName,
      source: bp.source,
      status: 'completed',
      createdAt: makeDayTimestamp(targetDay, bp.hour),
      items: bp.lines.map((line) => buildSaleOrderItemFromProduct(line.product, line.qty)),
    };
  });

  const historicalBlueprints: Array<{
    id: string;
    monthsBack: number;
    day: number;
    customerName: string;
    source: CompletedSaleOrder['source'];
    lines: Array<{ product: PharmacyProduct; qty: number }>;
  }> = [
    {
      id: 'sale-seed-old-7m',
      monthsBack: 7,
      day: 12,
      customerName: 'طارق العمودي',
      source: 'proforma',
      lines: [
        { product: serum, qty: 2 },
        { product: nasalSpray, qty: 3 },
      ],
    },
    {
      id: 'sale-seed-old-8m',
      monthsBack: 8,
      day: 19,
      customerName: 'ليلى باوزير',
      source: 'direct',
      lines: [
        { product: omega, qty: 2 },
        { product: babyLotion, qty: 2 },
      ],
    },
    {
      id: 'sale-seed-old-9m',
      monthsBack: 9,
      day: 6,
      customerName: 'سامي الحداد',
      source: 'inquiry',
      lines: [{ product: serum, qty: 1 }],
    },
  ];

  const historicalOrders: CompletedSaleOrder[] = historicalBlueprints.map((hb, idx) => {
    const d = new Date(year, month - hb.monthsBack, hb.day, 14, 15, 0);
    const oldYm = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      id: hb.id,
      orderNumber: `ORD-${oldYm}-09${idx + 1}`,
      customerName: hb.customerName,
      source: hb.source,
      status: 'completed',
      createdAt: d.getTime(),
      items: hb.lines.map((line) => buildSaleOrderItemFromProduct(line.product, line.qty)),
    };
  });

  return [...currentMonthOrders, ...historicalOrders];
}

export function loadCompletedOrders(): CompletedSaleOrder[] {
  try {
    const raw = localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY);
    if (!raw) {
      const seeded = createDefaultCompletedOrders();
      saveCompletedOrders(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return createDefaultCompletedOrders();
    }
    return parsed
      .filter(
        (order): order is CompletedSaleOrder =>
          Boolean(order) &&
          typeof order.id === 'string' &&
          typeof order.orderNumber === 'string' &&
          Array.isArray(order.items)
      )
      .map((order) => ({
        ...order,
        status: 'completed' as const,
        createdAt:
          typeof order.createdAt === 'number' && Number.isFinite(order.createdAt)
            ? order.createdAt
            : Date.now(),
        items: order.items.map((item) => ({
          ...item,
          currency: item.currency === 'ر.س' ? 'ر.ي' : item.currency || 'ر.ي',
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
          unitPrice: Math.max(0, Number(item.unitPrice) || 0),
          unitCost: Math.max(0, Number(item.unitCost) || 0),
          hasExplicitCost: Boolean(item.hasExplicitCost),
        })),
      }));
  } catch {
    return createDefaultCompletedOrders();
  }
}

export function saveCompletedOrders(orders: CompletedSaleOrder[]): void {
  try {
    localStorage.setItem(COMPLETED_ORDERS_STORAGE_KEY, JSON.stringify(orders));
  } catch {
    // Ignore storage quota errors
  }
}

