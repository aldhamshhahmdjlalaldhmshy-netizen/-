export type ProductCategory =
  | 'عناية بالبشرة'
  | 'فيتامينات ومكملات'
  | 'أدوية وعلاجات'
  | 'عناية بالطفل';

export type CurrencyCode = 'ر.س' | 'ر.ي';

export type UserRole = 'admin' | 'customer';

export interface PackagingReferencePhoto {
  id: string;
  imageUrl: string;
  label: string;
  capturedAt: number;
}

export interface PharmacyProduct {
  id: string;
  barcode?: string;
  name: string;
  category: ProductCategory;
  scientificName?: string;
  tradeName?: string;
  activeIngredient?: string;
  composition?: string;
  indications?: string;
  dosage?: string;
  manufacturer?: string;
  specifications: string;
  purchasePrice?: number;
  originalPrice: number;
  offerPrice?: number;
  currency: CurrencyCode;
  quantity: number;
  minStockThreshold?: number;
  expiryDate?: string;
  supplierName?: string;
  supplierEmail?: string;
  imageUrl: string;
  referencePhotos?: PackagingReferencePhoto[];
  createdAt: number;
}

export interface PharmacyLocation {
  name: string;
  address: string;
  workingHours: string;
  phone: string;
  googleMapsUrl: string;
  latitude?: number;
  longitude?: number;
  updatedAt: number;
}

export type EmailAlertDeliveryMode = 'instant' | 'scheduled' | 'both';

export interface ScheduledAlertRunLog {
  id: string;
  slotKey: string;
  scheduledTime: string;
  executedAt: number;
  lowStockCount: number;
  expiredCount: number;
  status: 'sent_server' | 'mailto_ready' | 'skipped_clean' | 'error';
  message: string;
  mailtoUrl?: string;
}

export interface StockAlertSettings {
  defaultMinThreshold: number;
  pharmacistEmail: string;
  browserNotificationsEnabled: boolean;
  emailAlertsEnabled: boolean;
  emailDeliveryMode: EmailAlertDeliveryMode;
  scheduledCheckTimes: string[];
  scheduledIncludeExpired: boolean;
  scheduledIncludeZeroLowStock: boolean;
  lastScheduledRunSlot?: string;
  defaultSupplierName: string;
  defaultSupplierEmail: string;
  defaultReorderQuantity: number;
  autoGeneratePurchaseOrder: boolean;
}

export interface OrderCartItem {
  productId: string;
  quantity: number;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  scientificName?: string;
  tradeName?: string;
  currentQuantity: number;
  threshold: number;
  orderQuantity: number;
  unitPrice?: number;
  currency: CurrencyCode;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  createdAt: number;
  supplierName: string;
  supplierEmail: string;
  status: 'draft' | 'sent';
  sentAt?: number;
  notes?: string;
  items: PurchaseOrderItem[];
}

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'عناية بالبشرة',
  'فيتامينات ومكملات',
  'أدوية وعلاجات',
  'عناية بالطفل',
];

export const CURRENCY_OPTIONS: { code: CurrencyCode; label: string }[] = [
  { code: 'ر.ي', label: 'ريال يمني (ر.ي)' },
  { code: 'ر.س', label: 'ريال سعودي (ر.س)' },
];

export type PharmacistPermissionKey =
  | 'manageProducts'
  | 'managePricing'
  | 'exportData'
  | 'importPdf'
  | 'manageInventoryAlerts'
  | 'manageLocation'
  | 'manageSubAccounts';

export type PharmacistPermissions = Record<PharmacistPermissionKey, boolean>;

export interface EmployeeAttendanceEntry {
  id: string;
  date: string; // YYYY-MM-DD local date
  checkInAt: number; // epoch ms
  checkOutAt?: number; // epoch ms
  durationMinutes?: number;
  verificationMethod: 'webauthn' | 'inscreen_fingerprint';
  note?: string;
}

export interface PharmacistAccount {
  id: string;
  name: string;
  roleTitle: string;
  pin: string;
  active: boolean;
  permissions: PharmacistPermissions;
  createdAt: number;
  webAuthnCredentialId?: string;
  attendanceLog?: EmployeeAttendanceEntry[];
}

export interface ActiveAuthSession {
  role: 'owner' | 'pharmacist';
  accountId?: string;
  displayName: string;
  roleTitle: string;
  permissions: PharmacistPermissions;
}

export interface CompletedSaleOrderItem {
  productId: string;
  productName: string;
  category: ProductCategory;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  hasExplicitCost: boolean;
  currency: CurrencyCode;
}

export interface CompletedSaleOrder {
  id: string;
  orderNumber: string;
  customerName?: string;
  source: 'proforma' | 'inquiry' | 'direct';
  status: 'completed';
  createdAt: number;
  items: CompletedSaleOrderItem[];
}

export type EyeSide = 'right' | 'left';

export interface EyePrintProfile {
  id: string;
  label: string;
  eyeSide: EyeSide;
  ownerType: 'owner' | 'pharmacist';
  accountId?: string;
  displayName: string;
  roleTitle: string;
  descriptor: number[];
  irisHueMean: number;
  lateralAsymmetry: number;
  qualityScore: number;
  thumbnailDataUrl?: string;
  enrolledAt: number;
}

