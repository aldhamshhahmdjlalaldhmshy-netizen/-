import { PharmacyProduct } from '../types/pharmacy';

// ISO/IEC 15417 Code 128 bar/space module width patterns (indices 0..106)
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

const START_B_CODE = 104;
const STOP_CODE = 106;

export interface BarcodeBarRect {
  x: number;
  width: number;
}

export interface EncodedBarcode {
  value: string;
  bars: BarcodeBarRect[];
  totalWidth: number;
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export type BarcodeSourceMode = 'id' | 'numeric';

export function sanitizeAsciiCode(raw: string): string {
  return raw
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, 26);
}

export function deriveProductBarcodeValue(
  product: PharmacyProduct,
  mode: BarcodeSourceMode
): string {
  if (mode === 'numeric') {
    const h1 = fnv1aHash(`${product.id}::${product.name}`);
    const h2 = fnv1aHash(`${product.name}::${product.id}::ph`);
    const partA = String(h1).padStart(10, '0').slice(-6);
    const partB = String(h2).padStart(10, '0').slice(-6);
    return `628${partA.slice(0, 4)}${partB.slice(0, 5)}`; // 12-digit Pharmacy SKU
  }

  // 'id' mode: prefer clean uppercase ASCII derived from product.id (or deterministic hash if needed)
  const cleanId = product.id
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  if (cleanId && cleanId.length <= 20) {
    return cleanId;
  }

  // Long auto-generated IDs (e.g. prod-pdf-1731650000-0-abcd): produce compact deterministic SKU
  const shortHash = fnv1aHash(`${product.id}::${product.name}`)
    .toString(36)
    .toUpperCase()
    .padStart(6, '0')
    .slice(0, 6);
  const tradeSlug = (product.tradeName || product.name)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

  return tradeSlug ? `PH-${tradeSlug}-${shortHash}` : `PH-${shortHash}`;
}

export function encodeCode128B(input: string): EncodedBarcode {
  const safeValue = sanitizeAsciiCode(input) || 'PH-000000';
  const codes: number[] = [START_B_CODE];
  let checksum = START_B_CODE;

  for (let i = 0; i < safeValue.length; i += 1) {
    const charCode = safeValue.charCodeAt(i);
    const symbolValue = Math.max(0, Math.min(94, charCode - 32));
    codes.push(symbolValue);
    checksum += symbolValue * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP_CODE);

  const quietZone = 10;
  let cursorX = quietZone;
  const bars: BarcodeBarRect[] = [];

  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let j = 0; j < pattern.length; j += 1) {
      const width = Number(pattern[j]);
      const isBar = j % 2 === 0;
      if (isBar) {
        bars.push({ x: cursorX, width });
      }
      cursorX += width;
    }
  }

  return {
    value: safeValue,
    bars,
    totalWidth: cursorX + quietZone,
  };
}

export function getProductPrimaryBarcode(product: PharmacyProduct): string {
  const explicit = product.barcode ? sanitizeAsciiCode(product.barcode) : '';
  return explicit || deriveProductBarcodeValue(product, 'id');
}

export function findProductByBarcode(
  products: PharmacyProduct[],
  scannedRaw: string
): PharmacyProduct | null {
  const clean = scannedRaw.trim();
  if (!clean) return null;

  const normalized = sanitizeAsciiCode(clean).toUpperCase();
  const rawUpper = clean.toUpperCase();

  // Build comparison variants (e.g. handle EAN-13 leading zero vs 12-digit UPC-A)
  const variants = new Set<string>([normalized, rawUpper]);
  if (/^0\d{12}$/.test(normalized)) {
    variants.add(normalized.slice(1));
  } else if (/^\d{12}$/.test(normalized)) {
    variants.add(`0${normalized}`);
  }

  for (const product of products) {
    const candidates = [
      product.barcode ? sanitizeAsciiCode(product.barcode).toUpperCase() : '',
      product.id.trim().toUpperCase(),
      deriveProductBarcodeValue(product, 'id').toUpperCase(),
      deriveProductBarcodeValue(product, 'numeric').toUpperCase(),
    ].filter(Boolean);

    if (candidates.some((code) => variants.has(code))) {
      return product;
    }
  }

  return null;
}

