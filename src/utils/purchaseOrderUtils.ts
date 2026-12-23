import {
  PharmacyLocation,
  PharmacyProduct,
  PurchaseOrder,
  PurchaseOrderItem,
  StockAlertSettings,
} from '../types/pharmacy';
import { getEffectiveMinThreshold } from './stockAlerts';

export function buildPurchaseOrderNumber(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = String(now.getTime()).slice(-4);
  return `PO-${yyyy}${mm}${dd}-${suffix}`;
}

export function buildPurchaseOrdersForLowStock(
  products: PharmacyProduct[],
  settings: StockAlertSettings,
  existingOrders: PurchaseOrder[]
): { nextOrders: PurchaseOrder[]; newlyGenerated: PurchaseOrder[] } {
  // Group low-stock products by supplierEmail + supplierName
  const groups = new Map<
    string,
    { supplierName: string; supplierEmail: string; items: PurchaseOrderItem[] }
  >();

  for (const product of products) {
    const threshold = getEffectiveMinThreshold(product, settings.defaultMinThreshold);
    const currentQty = typeof product.quantity === 'number' ? product.quantity : 0;
    if (currentQty > threshold) continue;

    const supplierName =
      (product.supplierName || '').trim() ||
      settings.defaultSupplierName.trim() ||
      'المستودع الدوائي الرئيسي';
    const supplierEmail =
      (product.supplierEmail || '').trim() || settings.defaultSupplierEmail.trim();
    const key = `${supplierEmail.toLowerCase()}||${supplierName.toLowerCase()}`;

    const suggestedQty = Math.max(
      settings.defaultReorderQuantity || 20,
      threshold * 2 - currentQty + 5
    );

    const poItem: PurchaseOrderItem = {
      productId: product.id,
      productName: product.name,
      scientificName: product.scientificName || '',
      tradeName: product.tradeName || '',
      currentQuantity: currentQty,
      threshold,
      orderQuantity: suggestedQty,
      unitPrice: product.originalPrice > 0 ? product.originalPrice : undefined,
      currency: product.currency,
    };

    const existingGroup = groups.get(key);
    if (existingGroup) {
      existingGroup.items.push(poItem);
    } else {
      groups.set(key, {
        supplierName,
        supplierEmail,
        items: [poItem],
      });
    }
  }

  if (groups.size === 0) {
    return { nextOrders: existingOrders, newlyGenerated: [] };
  }

  const updatedOrders = [...existingOrders];
  const newlyGenerated: PurchaseOrder[] = [];
  let offset = 0;

  for (const group of groups.values()) {
    // Check if there is already an open 'draft' PO for this same supplier
    const existingDraftIndex = updatedOrders.findIndex(
      (po) =>
        po.status === 'draft' &&
        po.supplierName.toLowerCase() === group.supplierName.toLowerCase() &&
        po.supplierEmail.toLowerCase() === group.supplierEmail.toLowerCase()
    );

    if (existingDraftIndex !== -1) {
      const existingDraft = updatedOrders[existingDraftIndex];
      const mergedItems = [...existingDraft.items];
      let addedOrUpdated = false;

      for (const incomingItem of group.items) {
        const idx = mergedItems.findIndex((i) => i.productId === incomingItem.productId);
        if (idx === -1) {
          mergedItems.push(incomingItem);
          addedOrUpdated = true;
        } else if (mergedItems[idx].currentQuantity !== incomingItem.currentQuantity) {
          mergedItems[idx] = {
            ...mergedItems[idx],
            currentQuantity: incomingItem.currentQuantity,
            threshold: incomingItem.threshold,
          };
          addedOrUpdated = true;
        }
      }

      if (addedOrUpdated) {
        const updatedPo: PurchaseOrder = {
          ...existingDraft,
          items: mergedItems,
        };
        updatedOrders[existingDraftIndex] = updatedPo;
      }
    } else {
      const now = Date.now() + offset;
      offset += 1;
      const newPo: PurchaseOrder = {
        id: `po-${now}-${Math.random().toString(36).slice(2, 6)}`,
        poNumber: buildPurchaseOrderNumber(new Date(now)),
        createdAt: now,
        supplierName: group.supplierName,
        supplierEmail: group.supplierEmail,
        status: 'draft',
        notes: 'يرجى تأكيد التوفر وتحديد موعد التسليم المتوقع في أقرب وقت.',
        items: group.items,
      };
      updatedOrders.unshift(newPo);
      newlyGenerated.push(newPo);
    }
  }

  return { nextOrders: updatedOrders, newlyGenerated };
}

export function buildPurchaseOrderMailtoUrl(
  po: PurchaseOrder,
  location: PharmacyLocation
): string {
  const subject = `طلب شراء رقم (${po.poNumber}) — ${location.name}`;
  const lines = [
    `السادة / ${po.supplierName} المحترمين،`,
    `تحية طيبة من ${location.name}،`,
    '',
    `نرجو التكرم بتجهيز وتوريد الأصناف التالية وفق طلب الشراء رقم: ${po.poNumber}`,
    `التاريخ: ${new Date(po.createdAt).toLocaleDateString('ar-EG')}`,
    '',
    'تفاصيل الأصناف المطلوبة:',
    ...po.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.productName}${
          item.scientificName ? ` (${item.scientificName})` : ''
        }\n   - الكمية المطلوبة للشراء: ${item.orderQuantity} وحدة (الرصيد الحالي لدينا: ${item.currentQuantity})`
    ),
    '',
    po.notes ? `ملاحظات إضافية: ${po.notes}` : '',
    '',
    `مقدم الطلب: ${location.name}`,
    `العنوان: ${location.address}`,
    `الهاتف: ${location.phone}`,
  ].filter((line) => line !== undefined);

  return `mailto:${encodeURIComponent(po.supplierEmail || '')}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export interface SendPurchaseOrderResult {
  ok: boolean;
  sentViaServer: boolean;
  mailtoUrl: string;
  message: string;
}

export async function dispatchPurchaseOrderEmail(
  po: PurchaseOrder,
  location: PharmacyLocation
): Promise<SendPurchaseOrderResult> {
  const mailtoUrl = buildPurchaseOrderMailtoUrl(po, location);
  const cleanEmail = po.supplierEmail.trim();

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      sentViaServer: false,
      mailtoUrl,
      message: 'يرجى إدخال بريد إلكتروني صحيح للمورد قبل الإرسال.',
    };
  }

  try {
    const res = await fetch('/api/pharmacy/send-purchase-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: cleanEmail,
        supplierName: po.supplierName,
        poNumber: po.poNumber,
        pharmacyName: location.name,
        pharmacyPhone: location.phone,
        pharmacyAddress: location.address,
        notes: po.notes || '',
        items: po.items,
      }),
    });

    const data = (await res.json()) as {
      sentViaServer?: boolean;
      mailtoUrl?: string;
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        sentViaServer: false,
        mailtoUrl,
        message: data.error || 'تعذر إرسال طلب الشراء عبر الخادم.',
      };
    }

    return {
      ok: true,
      sentViaServer: Boolean(data.sentViaServer),
      mailtoUrl: data.mailtoUrl || mailtoUrl,
      message: data.message || 'تم تجهيز طلب الشراء لإرساله عبر البريد الإلكتروني.',
    };
  } catch {
    return {
      ok: true,
      sentViaServer: false,
      mailtoUrl,
      message: 'تم تجهيز طلب الشراء لفتحه وإرساله عبر تطبيق البريد الإلكتروني لديك.',
    };
  }
}
