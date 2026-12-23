import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AdminFingerprintConfig,
  DEFAULT_ADMIN_PIN,
  DEFAULT_STOCK_ALERT_SETTINGS,
  normalizeAttendanceLog,
  normalizeEyePrints,
} from '../data/pharmacyDefaults';
import { OperationType, auth, db, handleFirestoreError, isVerifiedOwnerUser } from '../firebase';
import {
  CompletedSaleOrder,
  CurrencyCode,
  EyePrintProfile,
  PackagingReferencePhoto,
  PharmacistAccount,
  PharmacyLocation,
  PharmacyProduct,
  ProductCategory,
  PurchaseOrder,
  StockAlertSettings,
} from '../types/pharmacy';
import { compressDataUrlImage } from '../utils/imageCompression';

const VALID_CATEGORIES: ProductCategory[] = [
  'عناية بالبشرة',
  'فيتامينات ومكملات',
  'أدوية وعلاجات',
  'عناية بالطفل',
];

function truncateStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function isTransientFirestoreNetworkError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'unavailable') return true;
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('failed to get document') ||
    msg.includes('network')
  );
}

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => stripUndefinedDeep(item))
      .filter((item) => item !== undefined) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    const cleaned = stripUndefinedDeep(v);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out as T;
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  if (cleaned.length > 0 && /^[a-zA-Z0-9_\-]+$/.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeCategory(raw: unknown): ProductCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.includes(raw as ProductCategory)) {
    return raw as ProductCategory;
  }
  return 'أدوية وعلاجات';
}

function normalizeCurrency(raw: unknown): CurrencyCode {
  return raw === 'ر.س' ? 'ر.س' : 'ر.ي';
}

async function preparePublicProductPayload(
  product: PharmacyProduct
): Promise<{ id: string; data: Record<string, unknown> }> {
  const id = sanitizeFirestoreId(product.id, 'prod');
  const rawImage = typeof product.imageUrl === 'string' ? product.imageUrl.trim() : '';
  const safeImageUrl = rawImage.startsWith('data:image/')
    ? await compressDataUrlImage(rawImage, 720, 0.72, 240_000)
    : truncateStr(rawImage, 350_000);

  const payload: Record<string, unknown> = {
    id,
    name: truncateStr(product.name, 240) || 'صنف صيدلاني',
    category: normalizeCategory(product.category),
    specifications: truncateStr(product.specifications, 2500) || 'منتج صيدلاني معتمد.',
    originalPrice:
      typeof product.originalPrice === 'number' && Number.isFinite(product.originalPrice)
        ? Math.max(0, product.originalPrice)
        : 0,
    currency: normalizeCurrency(product.currency),
    quantity:
      typeof product.quantity === 'number' && Number.isFinite(product.quantity)
        ? Math.max(0, Math.floor(product.quantity))
        : 0,
    imageUrl: safeImageUrl,
    createdAt:
      typeof product.createdAt === 'number' && Number.isFinite(product.createdAt) && product.createdAt >= 0
        ? product.createdAt
        : Date.now(),
    updatedAt: serverTimestamp(),
  };

  const optionalStrings: Array<[keyof PharmacyProduct, number]> = [
    ['barcode', 120],
    ['scientificName', 320],
    ['tradeName', 320],
    ['activeIngredient', 500],
    ['composition', 1500],
    ['indications', 2500],
    ['dosage', 2000],
    ['manufacturer', 240],
    ['expiryDate', 40],
    ['supplierName', 240],
  ];

  for (const [key, maxLen] of optionalStrings) {
    const val = truncateStr(product[key], maxLen);
    if (val) {
      payload[key] = val;
    }
  }

  if (
    typeof product.offerPrice === 'number' &&
    Number.isFinite(product.offerPrice) &&
    product.offerPrice >= 0
  ) {
    payload.offerPrice = product.offerPrice;
  }

  if (
    typeof product.minStockThreshold === 'number' &&
    Number.isFinite(product.minStockThreshold) &&
    product.minStockThreshold >= 0
  ) {
    payload.minStockThreshold = Math.floor(product.minStockThreshold);
  }

  if (Array.isArray(product.referencePhotos) && product.referencePhotos.length > 0) {
    const safeRefs: PackagingReferencePhoto[] = [];
    for (const ref of product.referencePhotos.slice(0, 4)) {
      if (!ref || typeof ref.imageUrl !== 'string') continue;
      const compressedRefImg = ref.imageUrl.startsWith('data:image/')
        ? await compressDataUrlImage(ref.imageUrl, 560, 0.68, 95_000)
        : truncateStr(ref.imageUrl, 120_000);
      if (!compressedRefImg) continue;
      safeRefs.push({
        id: sanitizeFirestoreId(ref.id || 'ref', 'ref'),
        imageUrl: compressedRefImg,
        label: truncateStr(ref.label, 120) || 'صورة العبوة',
        capturedAt:
          typeof ref.capturedAt === 'number' && Number.isFinite(ref.capturedAt)
            ? ref.capturedAt
            : Date.now(),
      });
    }
    if (safeRefs.length > 0) {
      payload.referencePhotos = safeRefs;
    }
  }

  return { id, data: payload };
}

function prepareProductPrivatePayload(
  product: PharmacyProduct,
  productId: string
): Record<string, unknown> | null {
  const hasPurchasePrice =
    typeof product.purchasePrice === 'number' &&
    Number.isFinite(product.purchasePrice) &&
    product.purchasePrice > 0;
  const supplierEmail = truncateStr(product.supplierEmail, 240);

  if (!hasPurchasePrice && !supplierEmail) {
    return null;
  }

  const payload: Record<string, unknown> = {
    productId,
    updatedAt: serverTimestamp(),
  };
  if (hasPurchasePrice) {
    payload.purchasePrice = product.purchasePrice;
  }
  if (supplierEmail) {
    payload.supplierEmail = supplierEmail;
  }
  return payload;
}

function parseFirestoreProduct(docData: Record<string, unknown>, docId: string): PharmacyProduct {
  const refPhotos = Array.isArray(docData.referencePhotos)
    ? (docData.referencePhotos as PackagingReferencePhoto[]).filter(
        (item) => item && typeof item.imageUrl === 'string'
      )
    : undefined;

  return {
    id: typeof docData.id === 'string' ? docData.id : docId,
    barcode: typeof docData.barcode === 'string' ? docData.barcode : undefined,
    name: typeof docData.name === 'string' ? docData.name : 'صنف صيدلاني',
    category: normalizeCategory(docData.category),
    scientificName: typeof docData.scientificName === 'string' ? docData.scientificName : undefined,
    tradeName: typeof docData.tradeName === 'string' ? docData.tradeName : undefined,
    activeIngredient:
      typeof docData.activeIngredient === 'string' ? docData.activeIngredient : undefined,
    composition: typeof docData.composition === 'string' ? docData.composition : undefined,
    indications: typeof docData.indications === 'string' ? docData.indications : undefined,
    dosage: typeof docData.dosage === 'string' ? docData.dosage : undefined,
    manufacturer: typeof docData.manufacturer === 'string' ? docData.manufacturer : undefined,
    specifications: typeof docData.specifications === 'string' ? docData.specifications : '',
    originalPrice: typeof docData.originalPrice === 'number' ? docData.originalPrice : 0,
    offerPrice: typeof docData.offerPrice === 'number' ? docData.offerPrice : undefined,
    currency: normalizeCurrency(docData.currency),
    quantity: typeof docData.quantity === 'number' ? docData.quantity : 0,
    minStockThreshold:
      typeof docData.minStockThreshold === 'number' ? docData.minStockThreshold : undefined,
    expiryDate: typeof docData.expiryDate === 'string' ? docData.expiryDate : undefined,
    supplierName: typeof docData.supplierName === 'string' ? docData.supplierName : undefined,
    imageUrl: typeof docData.imageUrl === 'string' ? docData.imageUrl : '',
    referencePhotos: refPhotos && refPhotos.length > 0 ? refPhotos : undefined,
    createdAt: typeof docData.createdAt === 'number' ? docData.createdAt : Date.now(),
  };
}

function prepareStoreLocationPayload(location: PharmacyLocation): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: truncateStr(location.name, 200) || 'صيدلية الشفاء الحديثة',
    address: truncateStr(location.address, 400) || 'العنوان غير محدد',
    workingHours: truncateStr(location.workingHours, 200) || 'مفتوح يوميًا',
    phone: truncateStr(location.phone, 60) || '+967',
    googleMapsUrl: truncateStr(location.googleMapsUrl, 1000),
    clientUpdatedAt:
      typeof location.updatedAt === 'number' && Number.isFinite(location.updatedAt) && location.updatedAt >= 0
        ? location.updatedAt
        : Date.now(),
    updatedAt: serverTimestamp(),
  };

  if (typeof location.latitude === 'number' && Number.isFinite(location.latitude)) {
    payload.latitude = location.latitude;
  }
  if (typeof location.longitude === 'number' && Number.isFinite(location.longitude)) {
    payload.longitude = location.longitude;
  }

  return payload;
}

function parseFirestoreLocation(docData: Record<string, unknown>): PharmacyLocation {
  return {
    name: typeof docData.name === 'string' ? docData.name : 'صيدلية الشفاء الحديثة',
    address: typeof docData.address === 'string' ? docData.address : '',
    workingHours: typeof docData.workingHours === 'string' ? docData.workingHours : '',
    phone: typeof docData.phone === 'string' ? docData.phone : '',
    googleMapsUrl: typeof docData.googleMapsUrl === 'string' ? docData.googleMapsUrl : '',
    latitude: typeof docData.latitude === 'number' ? docData.latitude : undefined,
    longitude: typeof docData.longitude === 'number' ? docData.longitude : undefined,
    updatedAt: typeof docData.clientUpdatedAt === 'number' ? docData.clientUpdatedAt : Date.now(),
  };
}

export async function checkIsCloudAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isVerifiedOwnerUser(user)) return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export function subscribePublicCatalog(
  onUpdate: (products: PharmacyProduct[], fromCloud: boolean) => void
): () => void {
  const path = 'products';
  const catalogQuery = query(collection(db, path), orderBy('createdAt', 'desc'), limit(300));
  return onSnapshot(
    catalogQuery,
    (snapshot) => {
      if (snapshot.empty) {
        onUpdate([], false);
        return;
      }
      const parsed = snapshot.docs.map((docSnap) =>
        parseFirestoreProduct(docSnap.data() as Record<string, unknown>, docSnap.id)
      );
      onUpdate(parsed, true);
    },
    (error) => {
      if (isTransientFirestoreNetworkError(error)) {
        console.warn('Public catalog listener paused while offline/reconnecting.');
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePublicLocation(
  onUpdate: (location: PharmacyLocation | null) => void
): () => void {
  const path = 'store_settings/public_location';
  return onSnapshot(
    doc(db, 'store_settings', 'public_location'),
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(parseFirestoreLocation(docSnap.data() as Record<string, unknown>));
    },
    (error) => {
      if (isTransientFirestoreNetworkError(error)) {
        console.warn('Public location listener paused while offline/reconnecting.');
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function upsertProductToFirestore(product: PharmacyProduct): Promise<void> {
  if (!auth.currentUser) return;
  const { id, data } = await preparePublicProductPayload(product);
  const path = `products/${id}`;
  try {
    await setDoc(doc(db, 'products', id), stripUndefinedDeep(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  const privatePayload = prepareProductPrivatePayload(product, id);
  const privatePath = `product_private/${id}`;
  try {
    if (privatePayload) {
      await setDoc(doc(db, 'product_private', id), stripUndefinedDeep(privatePayload));
    } else {
      await deleteDoc(doc(db, 'product_private', id)).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export async function deleteProductFromFirestore(productId: string): Promise<void> {
  if (!auth.currentUser) return;
  const id = sanitizeFirestoreId(productId, 'prod');
  const path = `products/${id}`;
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  try {
    await deleteDoc(doc(db, 'product_private', id));
  } catch {
    // Ignore if no private doc existed
  }
}

export async function upsertProductsBatchToFirestore(
  products: PharmacyProduct[],
  replaceExistingCatalog = false
): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'products';

  let existingIds = new Set<string>();
  const existingCreatedAtMap = new Map<string, number>();
  try {
    const existingSnap = await getDocs(query(collection(db, path), limit(300)));
    for (const d of existingSnap.docs) {
      existingIds.add(d.id);
      const createdAtVal = (d.data() as { createdAt?: unknown }).createdAt;
      if (typeof createdAtVal === 'number' && Number.isFinite(createdAtVal)) {
        existingCreatedAtMap.set(d.id, createdAtVal);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const preparedItems: Array<{
    id: string;
    publicData: Record<string, unknown>;
    privateData: Record<string, unknown> | null;
  }> = [];

  for (const product of products) {
    const id = sanitizeFirestoreId(product.id, 'prod');
    const preservedCreatedAt = existingCreatedAtMap.get(id);
    const productForWrite: PharmacyProduct =
      preservedCreatedAt !== undefined
        ? { ...product, id, createdAt: preservedCreatedAt }
        : { ...product, id };
    const { data } = await preparePublicProductPayload(productForWrite);
    preparedItems.push({
      id,
      publicData: data,
      privateData: prepareProductPrivatePayload(productForWrite, id),
    });
  }

  const incomingIds = new Set(preparedItems.map((item) => item.id));
  const idsToDelete = replaceExistingCatalog
    ? Array.from(existingIds).filter((id) => !incomingIds.has(id))
    : [];

  try {
    const CHUNK = 150;
    for (let i = 0; i < preparedItems.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const item of preparedItems.slice(i, i + CHUNK)) {
        batch.set(doc(db, 'products', item.id), stripUndefinedDeep(item.publicData));
        if (item.privateData) {
          batch.set(doc(db, 'product_private', item.id), stripUndefinedDeep(item.privateData));
        }
      }
      await batch.commit();
    }

    for (let i = 0; i < idsToDelete.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const delId of idsToDelete.slice(i, i + CHUNK)) {
        batch.delete(doc(db, 'products', delId));
        batch.delete(doc(db, 'product_private', delId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLocationToFirestore(location: PharmacyLocation): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'store_settings/public_location';
  try {
    await setDoc(
      doc(db, 'store_settings', 'public_location'),
      stripUndefinedDeep(prepareStoreLocationPayload(location))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSubAccountsToFirestore(accounts: PharmacistAccount[]): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'sub_accounts';
  try {
    const existingSnap = await getDocs(query(collection(db, path), limit(200)));
    const existingCreatedAt = new Map<string, number>();
    for (const d of existingSnap.docs) {
      const c = (d.data() as { createdAt?: unknown }).createdAt;
      if (typeof c === 'number') existingCreatedAt.set(d.id, c);
    }

    const batch = writeBatch(db);
    const keepIds = new Set<string>();
    for (const acc of accounts) {
      const id = sanitizeFirestoreId(acc.id, 'staff');
      keepIds.add(id);
      const payload: Record<string, unknown> = {
        id,
        name: truncateStr(acc.name, 160) || 'صيدلي',
        roleTitle: truncateStr(acc.roleTitle, 160) || 'صيدلي مناوب',
        pin: truncateStr(acc.pin, 32) || '1234',
        active: Boolean(acc.active),
        permissions: acc.permissions,
        createdAt: existingCreatedAt.get(id) ?? (typeof acc.createdAt === 'number' ? acc.createdAt : Date.now()),
        attendanceLog: normalizeAttendanceLog(acc.attendanceLog).slice(0, 300),
        updatedAt: serverTimestamp(),
      };
      if (acc.webAuthnCredentialId && acc.webAuthnCredentialId.trim()) {
        payload.webAuthnCredentialId = truncateStr(acc.webAuthnCredentialId, 512);
      }
      batch.set(doc(db, path, id), stripUndefinedDeep(payload));
    }

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(doc(db, path, existingDoc.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncPurchaseOrdersToFirestore(orders: PurchaseOrder[]): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'purchase_orders';
  try {
    const existingSnap = await getDocs(query(collection(db, path), limit(200)));
    const existingCreatedAt = new Map<string, number>();
    for (const d of existingSnap.docs) {
      const c = (d.data() as { createdAt?: unknown }).createdAt;
      if (typeof c === 'number') existingCreatedAt.set(d.id, c);
    }

    const batch = writeBatch(db);
    const keepIds = new Set<string>();
    for (const po of orders.slice(0, 150)) {
      const id = sanitizeFirestoreId(po.id, 'po');
      keepIds.add(id);
      const payload: Record<string, unknown> = {
        id,
        poNumber: truncateStr(po.poNumber, 80) || id,
        createdAt: existingCreatedAt.get(id) ?? (typeof po.createdAt === 'number' ? po.createdAt : Date.now()),
        supplierName: truncateStr(po.supplierName, 240),
        supplierEmail: truncateStr(po.supplierEmail, 240),
        status: po.status === 'sent' ? 'sent' : 'draft',
        items: Array.isArray(po.items) ? po.items.slice(0, 200) : [],
        updatedAt: serverTimestamp(),
      };
      if (typeof po.sentAt === 'number' && Number.isFinite(po.sentAt)) {
        payload.sentAt = po.sentAt;
      }
      const notes = truncateStr(po.notes, 1500);
      if (notes) payload.notes = notes;
      batch.set(doc(db, path, id), stripUndefinedDeep(payload));
    }

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(doc(db, path, existingDoc.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCompletedOrderToFirestore(order: CompletedSaleOrder): Promise<void> {
  if (!auth.currentUser) return;
  const id = sanitizeFirestoreId(order.id, 'sale');
  const path = `completed_orders/${id}`;
  const payload: Record<string, unknown> = {
    id,
    orderNumber: truncateStr(order.orderNumber, 80) || id,
    source:
      order.source === 'proforma' || order.source === 'inquiry' || order.source === 'direct'
        ? order.source
        : 'direct',
    status: 'completed',
    createdAt: typeof order.createdAt === 'number' ? order.createdAt : Date.now(),
    items: Array.isArray(order.items) ? order.items.slice(0, 200) : [],
    updatedAt: serverTimestamp(),
  };
  const customerName = truncateStr(order.customerName, 160);
  if (customerName) payload.customerName = customerName;

  try {
    await setDoc(doc(db, 'completed_orders', id), stripUndefinedDeep(payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCompletedOrderFromFirestore(orderId: string): Promise<void> {
  if (!auth.currentUser) return;
  const id = sanitizeFirestoreId(orderId, 'sale');
  const path = `completed_orders/${id}`;
  try {
    await deleteDoc(doc(db, 'completed_orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCompletedOrdersBatchToFirestore(
  orders: CompletedSaleOrder[]
): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'completed_orders';
  try {
    const existingSnap = await getDocs(query(collection(db, path), limit(250)));
    const existingCreatedAt = new Map<string, number>();
    for (const d of existingSnap.docs) {
      const c = (d.data() as { createdAt?: unknown }).createdAt;
      if (typeof c === 'number') existingCreatedAt.set(d.id, c);
    }

    const batch = writeBatch(db);
    const keepIds = new Set<string>();
    for (const order of orders.slice(0, 200)) {
      const id = sanitizeFirestoreId(order.id, 'sale');
      keepIds.add(id);
      const payload: Record<string, unknown> = {
        id,
        orderNumber: truncateStr(order.orderNumber, 80) || id,
        source:
          order.source === 'proforma' || order.source === 'inquiry' || order.source === 'direct'
            ? order.source
            : 'direct',
        status: 'completed',
        createdAt:
          existingCreatedAt.get(id) ??
          (typeof order.createdAt === 'number' ? order.createdAt : Date.now()),
        items: Array.isArray(order.items) ? order.items.slice(0, 200) : [],
        updatedAt: serverTimestamp(),
      };
      const customerName = truncateStr(order.customerName, 160);
      if (customerName) payload.customerName = customerName;
      batch.set(doc(db, path, id), stripUndefinedDeep(payload));
    }

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(doc(db, path, existingDoc.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveStockAlertsToFirestore(settings: StockAlertSettings): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'admin_config/stock_alerts';
  try {
    await setDoc(
      doc(db, 'admin_config', 'stock_alerts'),
      stripUndefinedDeep({
        kind: 'stock_alerts',
        payload: settings,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAdminSecurityToFirestore(security: {
  pin: string;
  fingerprint: AdminFingerprintConfig;
}): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'admin_config/admin_security';
  const cleanFingerprint: Record<string, unknown> = {
    enabled: Boolean(security.fingerprint.enabled),
    enrolledAt:
      typeof security.fingerprint.enrolledAt === 'number' &&
      Number.isFinite(security.fingerprint.enrolledAt)
        ? security.fingerprint.enrolledAt
        : 0,
    attendanceLog: normalizeAttendanceLog(security.fingerprint.attendanceLog).slice(0, 300),
  };
  if (
    typeof security.fingerprint.webAuthnCredentialId === 'string' &&
    security.fingerprint.webAuthnCredentialId.trim()
  ) {
    cleanFingerprint.webAuthnCredentialId = security.fingerprint.webAuthnCredentialId.trim();
  }

  try {
    await setDoc(
      doc(db, 'admin_config', 'admin_security'),
      stripUndefinedDeep({
        kind: 'admin_security',
        payload: {
          pin: security.pin || DEFAULT_ADMIN_PIN,
          fingerprint: cleanFingerprint,
        },
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markCatalogMetaSynced(productsCount: number): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'admin_config/catalog_meta';
  try {
    await setDoc(doc(db, 'admin_config', 'catalog_meta'), {
      kind: 'catalog_meta',
      payload: {
        initialized: true,
        productsCount,
        syncedAtMs: Date.now(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertEyePrintToFirestore(eyePrint: EyePrintProfile): Promise<void> {
  if (!auth.currentUser) return;
  const id = sanitizeFirestoreId(eyePrint.id, 'eye');
  const path = `eye_prints/${id}`;
  const payload: Record<string, unknown> = {
    id,
    label: truncateStr(eyePrint.label, 160) || 'بصمة عين مسجلة',
    eyeSide: eyePrint.eyeSide === 'left' ? 'left' : 'right',
    ownerType: eyePrint.ownerType === 'pharmacist' ? 'pharmacist' : 'owner',
    displayName: truncateStr(eyePrint.displayName, 160) || 'المدير العام',
    roleTitle: truncateStr(eyePrint.roleTitle, 160) || 'صاحب الصيدلية',
    descriptor: eyePrint.descriptor
      .slice(0, 256)
      .map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)),
    irisHueMean: typeof eyePrint.irisHueMean === 'number' ? eyePrint.irisHueMean : 0,
    lateralAsymmetry:
      typeof eyePrint.lateralAsymmetry === 'number' ? eyePrint.lateralAsymmetry : 0,
    qualityScore:
      typeof eyePrint.qualityScore === 'number'
        ? Math.max(0, Math.min(100, Math.round(eyePrint.qualityScore)))
        : 80,
    enrolledAt:
      typeof eyePrint.enrolledAt === 'number' && Number.isFinite(eyePrint.enrolledAt)
        ? eyePrint.enrolledAt
        : Date.now(),
    updatedAt: serverTimestamp(),
  };

  const accountId = truncateStr(eyePrint.accountId, 128);
  if (accountId) payload.accountId = accountId;
  if (
    typeof eyePrint.thumbnailDataUrl === 'string' &&
    eyePrint.thumbnailDataUrl.startsWith('data:image/')
  ) {
    payload.thumbnailDataUrl = eyePrint.thumbnailDataUrl.slice(0, 40000);
  }

  try {
    await setDoc(doc(db, 'eye_prints', id), stripUndefinedDeep(payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteEyePrintFromFirestore(eyePrintId: string): Promise<void> {
  if (!auth.currentUser) return;
  const id = sanitizeFirestoreId(eyePrintId, 'eye');
  const path = `eye_prints/${id}`;
  try {
    await deleteDoc(doc(db, 'eye_prints', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncEyePrintsToFirestore(eyePrints: EyePrintProfile[]): Promise<void> {
  if (!auth.currentUser) return;
  const path = 'eye_prints';
  try {
    const existingSnap = await getDocs(query(collection(db, path), limit(100)));
    const existingEnrolledAt = new Map<string, number>();
    for (const d of existingSnap.docs) {
      const enrolled = (d.data() as { enrolledAt?: unknown }).enrolledAt;
      if (typeof enrolled === 'number') existingEnrolledAt.set(d.id, enrolled);
    }

    const batch = writeBatch(db);
    const keepIds = new Set<string>();
    for (const ep of eyePrints.slice(0, 60)) {
      const id = sanitizeFirestoreId(ep.id, 'eye');
      keepIds.add(id);
      const payload: Record<string, unknown> = {
        id,
        label: truncateStr(ep.label, 160) || 'بصمة عين مسجلة',
        eyeSide: ep.eyeSide === 'left' ? 'left' : 'right',
        ownerType: ep.ownerType === 'pharmacist' ? 'pharmacist' : 'owner',
        displayName: truncateStr(ep.displayName, 160) || 'المدير العام',
        roleTitle: truncateStr(ep.roleTitle, 160) || 'صاحب الصيدلية',
        descriptor: ep.descriptor
          .slice(0, 256)
          .map((n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)),
        irisHueMean: typeof ep.irisHueMean === 'number' ? ep.irisHueMean : 0,
        lateralAsymmetry: typeof ep.lateralAsymmetry === 'number' ? ep.lateralAsymmetry : 0,
        qualityScore:
          typeof ep.qualityScore === 'number'
            ? Math.max(0, Math.min(100, Math.round(ep.qualityScore)))
            : 80,
        enrolledAt:
          existingEnrolledAt.get(id) ??
          (typeof ep.enrolledAt === 'number' ? ep.enrolledAt : Date.now()),
        updatedAt: serverTimestamp(),
      };
      const accountId = truncateStr(ep.accountId, 128);
      if (accountId) payload.accountId = accountId;
      if (
        typeof ep.thumbnailDataUrl === 'string' &&
        ep.thumbnailDataUrl.startsWith('data:image/')
      ) {
        payload.thumbnailDataUrl = ep.thumbnailDataUrl.slice(0, 40000);
      }
      batch.set(doc(db, path, id), stripUndefinedDeep(payload));
    }

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(doc(db, path, existingDoc.id));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface DatabaseConnectivityReport {
  ok: boolean;
  latencyMs: number;
  projectId: string;
  databaseId: string;
  cloudCatalogCount: number;
  locationSynced: boolean;
  message: string;
}

export async function testDatabaseConnectivity(): Promise<DatabaseConnectivityReport> {
  const startedAt = performance.now();
  const projectId = firebaseConfig.projectId || '';
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  try {
    const [locSnap, countSnap] = await Promise.all([
      getDocFromServer(doc(db, 'store_settings', 'public_location')),
      getCountFromServer(collection(db, 'products')),
    ]);
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const cloudCatalogCount = countSnap.data().count;
    return {
      ok: true,
      latencyMs,
      projectId,
      databaseId,
      cloudCatalogCount,
      locationSynced: locSnap.exists(),
      message: `تم الاتصال بقاعدة البيانات السحابية بنجاح (${latencyMs} ms).`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const raw = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      latencyMs,
      projectId,
      databaseId,
      cloudCatalogCount: 0,
      locationSynced: false,
      message: raw.includes('offline')
        ? 'تعذر الوصول إلى قاعدة البيانات حاليًا (لا يوجد اتصال بالإنترنت).'
        : `تعذر اختبار الاتصال بقاعدة البيانات (${raw.slice(0, 120)}).`,
    };
  }
}

export interface LoadedAdminCloudState {
  offline?: boolean;
  catalogInitialized: boolean;
  privateProductMap: Map<string, { purchasePrice?: number; supplierEmail?: string }>;
  subAccounts: PharmacistAccount[] | null;
  eyePrints: EyePrintProfile[] | null;
  purchaseOrders: PurchaseOrder[] | null;
  completedOrders: CompletedSaleOrder[] | null;
  stockAlerts: StockAlertSettings | null;
  adminPin: string | null;
  fingerprintConfig: AdminFingerprintConfig | null;
}

export async function loadAdminPrivateData(): Promise<LoadedAdminCloudState> {
  const privateProductMap = new Map<string, { purchasePrice?: number; supplierEmail?: string }>();

  let catalogInitialized = false;
  let stockAlerts: StockAlertSettings | null = null;
  let adminPin: string | null = null;
  let fingerprintConfig: AdminFingerprintConfig | null = null;
  let subAccounts: PharmacistAccount[] | null = null;
  let eyePrints: EyePrintProfile[] | null = null;
  let purchaseOrders: PurchaseOrder[] | null = null;
  let completedOrders: CompletedSaleOrder[] | null = null;

  const fetchAll = () =>
    Promise.all([
      getDocs(query(collection(db, 'product_private'), limit(300))),
      getDocs(query(collection(db, 'sub_accounts'), limit(100))),
      getDocs(query(collection(db, 'eye_prints'), limit(60))),
      getDocs(query(collection(db, 'purchase_orders'), limit(150))),
      getDocs(query(collection(db, 'completed_orders'), limit(250))),
      getDoc(doc(db, 'admin_config', 'stock_alerts')),
      getDoc(doc(db, 'admin_config', 'admin_security')),
      getDoc(doc(db, 'admin_config', 'catalog_meta')),
    ]);

  try {
    let snapshots: Awaited<ReturnType<typeof fetchAll>>;
    try {
      snapshots = await fetchAll();
    } catch (firstErr) {
      if (isTransientFirestoreNetworkError(firstErr)) {
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        snapshots = await fetchAll();
      } else {
        throw firstErr;
      }
    }

    const [
      privateProdSnap,
      subAccountsSnap,
      eyePrintsSnap,
      poSnap,
      completedSnap,
      stockAlertsDoc,
      securityDoc,
      metaDoc,
    ] = snapshots;

    for (const d of privateProdSnap.docs) {
      const data = d.data() as {
        productId?: string;
        purchasePrice?: number;
        supplierEmail?: string;
      };
      const key = typeof data.productId === 'string' ? data.productId : d.id;
      privateProductMap.set(key, {
        purchasePrice: typeof data.purchasePrice === 'number' ? data.purchasePrice : undefined,
        supplierEmail: typeof data.supplierEmail === 'string' ? data.supplierEmail : undefined,
      });
    }

    if (!subAccountsSnap.empty) {
      subAccounts = subAccountsSnap.docs.map((d) => {
        const raw = d.data() as PharmacistAccount;
        return {
          ...raw,
          id: typeof raw.id === 'string' ? raw.id : d.id,
          attendanceLog: normalizeAttendanceLog(raw.attendanceLog),
        };
      });
    }

    if (!eyePrintsSnap.empty) {
      eyePrints = normalizeEyePrints(eyePrintsSnap.docs.map((d) => d.data()));
    }

    if (!poSnap.empty) {
      purchaseOrders = poSnap.docs.map((d) => d.data() as PurchaseOrder);
    }

    if (!completedSnap.empty) {
      completedOrders = completedSnap.docs
        .map((d) => d.data() as CompletedSaleOrder)
        .sort((a, b) => b.createdAt - a.createdAt);
    }

    if (stockAlertsDoc.exists()) {
      const raw = (stockAlertsDoc.data() as { payload?: StockAlertSettings }).payload;
      if (raw) {
        stockAlerts = { ...DEFAULT_STOCK_ALERT_SETTINGS, ...raw };
      }
    }

    if (securityDoc.exists()) {
      const raw = (
        securityDoc.data() as {
          payload?: { pin?: string; fingerprint?: AdminFingerprintConfig };
        }
      ).payload;
      if (raw?.pin) adminPin = raw.pin;
      if (raw?.fingerprint) {
        fingerprintConfig = {
          ...raw.fingerprint,
          attendanceLog: normalizeAttendanceLog(raw.fingerprint.attendanceLog),
        };
      }
    }

    catalogInitialized = metaDoc.exists();
  } catch (error) {
    if (isTransientFirestoreNetworkError(error)) {
      console.warn('Cloud admin data load skipped while offline/reconnecting.');
      return {
        offline: true,
        catalogInitialized: true,
        privateProductMap,
        subAccounts,
        eyePrints,
        purchaseOrders,
        completedOrders,
        stockAlerts,
        adminPin,
        fingerprintConfig,
      };
    }
    handleFirestoreError(error, OperationType.GET, 'admin_config');
  }

  return {
    offline: false,
    catalogInitialized,
    privateProductMap,
    subAccounts,
    eyePrints,
    purchaseOrders,
    completedOrders,
    stockAlerts,
    adminPin,
    fingerprintConfig,
  };
}

export async function syncFullStateToFirestore(params: {
  products: PharmacyProduct[];
  location: PharmacyLocation;
  stockAlerts: StockAlertSettings;
  adminPin: string;
  fingerprintConfig: AdminFingerprintConfig;
  subAccounts: PharmacistAccount[];
  eyePrints?: EyePrintProfile[];
  purchaseOrders: PurchaseOrder[];
  completedOrders: CompletedSaleOrder[];
  replaceExistingCatalog?: boolean;
}): Promise<void> {
  await upsertProductsBatchToFirestore(params.products, Boolean(params.replaceExistingCatalog));
  await saveLocationToFirestore(params.location);
  await Promise.all([
    saveStockAlertsToFirestore(params.stockAlerts),
    saveAdminSecurityToFirestore({
      pin: params.adminPin,
      fingerprint: params.fingerprintConfig,
    }),
    syncSubAccountsToFirestore(params.subAccounts),
    ...(params.eyePrints ? [syncEyePrintsToFirestore(params.eyePrints)] : []),
    syncPurchaseOrdersToFirestore(params.purchaseOrders),
    syncCompletedOrdersBatchToFirestore(params.completedOrders),
    markCatalogMetaSynced(params.products.length),
  ]);
}
