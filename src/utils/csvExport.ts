import { PharmacyProduct } from '../types/pharmacy';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  // Prevent spreadsheet formula injection on leading special characters
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function exportProductsToCsv(products: PharmacyProduct[], pharmacyName?: string): boolean {
  if (products.length === 0) {
    return false;
  }

  const headers = [
    'م',
    'اسم الصنف',
    'الاسم العلمي',
    'الاسم التجاري',
    'المادة الفعالة',
    'التركيبة',
    'لمن يستخدم',
    'الجرعة المستخدمة',
    'التصنيف',
    'الشركة المصنعة',
    'المواصفات',
    'الكمية المتوفرة',
    'حالة المخزون',
    'تاريخ انتهاء الصلاحية',
    'السعر الأساسي',
    'السعر بعد العرض',
    'العملة',
    'نسبة الخصم',
    'تاريخ الإضافة',
  ];

  const rows = products.map((product, index) => {
    const hasDiscount =
      typeof product.offerPrice === 'number' &&
      product.offerPrice > 0 &&
      product.offerPrice < product.originalPrice;

    const discountPct = hasDiscount
      ? `${Math.round(((product.originalPrice - (product.offerPrice as number)) / product.originalPrice) * 100)}%`
      : '—';

    const quantity = typeof product.quantity === 'number' ? product.quantity : 0;
    const stockStatus = quantity === 0 ? 'نفد' : quantity < 5 ? 'مخزون منخفض' : 'متوفر';
    const offerValue = hasDiscount ? product.offerPrice! : '—';
    const createdDate = new Date(product.createdAt).toLocaleDateString('en-CA');

    return [
      index + 1,
      product.name,
      product.scientificName || '—',
      product.tradeName || '—',
      product.activeIngredient || '—',
      product.composition || '—',
      product.indications || '—',
      product.dosage || '—',
      product.category,
      product.manufacturer || '—',
      product.specifications || '—',
      quantity,
      stockStatus,
      product.expiryDate || '—',
      product.originalPrice,
      offerValue,
      product.currency,
      discountPct,
      createdDate,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Prepend UTF-8 BOM so Excel renders Arabic characters cleanly
  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const safePrefix = (pharmacyName || 'منتجات-الصيدلية')
    .trim()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
  const filename = `${safePrefix}-${dateStamp}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return true;
}
