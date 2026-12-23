import { PharmacyProduct } from '../types/pharmacy';

export type SearchScope = 'all' | 'activeIngredient' | 'scientificName' | 'tradeName';

export const SEARCH_SCOPE_OPTIONS: Array<{
  value: SearchScope;
  label: string;
  placeholder: string;
}> = [
  {
    value: 'all',
    label: 'بحث شامل',
    placeholder: 'ابحث بالاسم التجاري، الاسم العلمي، المادة الفعالة، أو التركيبة...',
  },
  {
    value: 'activeIngredient',
    label: 'المادة الفعالة',
    placeholder: 'ابحث بالمادة الفعالة أو التركيبة (مثل: حمض الأسكوربيك، أوميغا ٣)...',
  },
  {
    value: 'scientificName',
    label: 'الاسم العلمي',
    placeholder: 'ابحث بالاسم العلمي (مثل: Sodium Chloride، L-Ascorbic Acid)...',
  },
  {
    value: 'tradeName',
    label: 'الاسم التجاري',
    placeholder: 'ابحث بالاسم التجاري، اسم الصنف، أو الشركة المصنعة...',
  },
];

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeSearchText(input: string): string {
  if (!input) return '';
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_INDIC_DIGITS.indexOf(digit)))
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ProductSearchEvaluation {
  matches: boolean;
  score: number;
  matchHint?: string;
}

function containsAllTokens(haystack: string, tokens: string[]): boolean {
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

export function evaluateProductSearch(
  product: PharmacyProduct,
  rawQuery: string,
  scope: SearchScope
): ProductSearchEvaluation {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) {
    return { matches: true, score: 0 };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);

  const normName = normalizeSearchText(product.name);
  const normTrade = normalizeSearchText(product.tradeName || '');
  const normScientific = normalizeSearchText(product.scientificName || '');
  const normActive = normalizeSearchText(product.activeIngredient || '');
  const normComposition = normalizeSearchText(product.composition || '');
  const normManufacturer = normalizeSearchText(product.manufacturer || '');
  const normIndications = normalizeSearchText(product.indications || '');
  const normDosage = normalizeSearchText(product.dosage || '');
  const normSpecs = normalizeSearchText(product.specifications || '');
  const normCategory = normalizeSearchText(product.category);

  const activeText = `${normActive} ${normComposition}`.trim();
  const tradeText = `${normName} ${normTrade} ${normManufacturer}`.trim();

  if (scope === 'activeIngredient') {
    const matchedActive = containsAllTokens(normActive, tokens);
    const matchedComp = containsAllTokens(normComposition, tokens);
    const matchedCombined = containsAllTokens(activeText, tokens);
    if (!matchedCombined) {
      return { matches: false, score: 0 };
    }
    const hint = matchedActive && product.activeIngredient
      ? `المادة الفعالة: ${product.activeIngredient}`
      : product.composition
      ? `التركيبة: ${product.composition}`
      : undefined;
    return {
      matches: true,
      score: matchedActive ? 100 : matchedComp ? 80 : 60,
      matchHint: hint,
    };
  }

  if (scope === 'scientificName') {
    if (!containsAllTokens(normScientific, tokens)) {
      return { matches: false, score: 0 };
    }
    return {
      matches: true,
      score: normScientific.startsWith(normalizedQuery) ? 100 : 85,
      matchHint: product.scientificName ? `الاسم العلمي: ${product.scientificName}` : undefined,
    };
  }

  if (scope === 'tradeName') {
    if (!containsAllTokens(tradeText, tokens)) {
      return { matches: false, score: 0 };
    }
    const matchedTrade = containsAllTokens(normTrade, tokens);
    return {
      matches: true,
      score: matchedTrade ? 100 : 85,
      matchHint:
        matchedTrade && product.tradeName
          ? `الاسم التجاري: ${product.tradeName}`
          : undefined,
    };
  }

  // Scope: 'all' — check individual fields first for clear match hints & relevance, then combined text
  const combinedAll = [
    normName,
    normTrade,
    normScientific,
    normActive,
    normComposition,
    normManufacturer,
    normIndications,
    normDosage,
    normSpecs,
    normCategory,
  ]
    .filter(Boolean)
    .join(' ');

  if (!containsAllTokens(combinedAll, tokens)) {
    return { matches: false, score: 0 };
  }

  const matchedScientific = containsAllTokens(normScientific, tokens);
  const matchedActive = containsAllTokens(normActive, tokens);
  const matchedComposition = containsAllTokens(normComposition, tokens);
  const matchedTrade = containsAllTokens(normTrade, tokens);
  const matchedName = containsAllTokens(normName, tokens);
  const matchedIndications = containsAllTokens(normIndications, tokens);

  let score = 40;
  let matchHint: string | undefined;

  if (matchedName || matchedTrade) {
    score = 100;
  } else if (matchedScientific && product.scientificName) {
    score = 95;
    matchHint = `الاسم العلمي: ${product.scientificName}`;
  } else if (matchedActive && product.activeIngredient) {
    score = 92;
    matchHint = `المادة الفعالة: ${product.activeIngredient}`;
  } else if (matchedComposition && product.composition) {
    score = 80;
    matchHint = `التركيبة: ${product.composition}`;
  } else if (matchedIndications && product.indications) {
    score = 70;
    matchHint = `دواعي الاستخدام: ${product.indications}`;
  } else if (product.activeIngredient || product.scientificName) {
    // Multi-word query spanned multiple fields (e.g. trade + active ingredient)
    matchHint = [
      product.scientificName ? `الاسم العلمي: ${product.scientificName}` : '',
      product.activeIngredient ? `المادة الفعالة: ${product.activeIngredient}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  return { matches: true, score, matchHint };
}
