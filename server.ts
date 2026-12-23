import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) {
    if (process.env.NODE_ENV !== 'production' && envPort === 8080) {
      return Number(process.env.DEFAULT_APP_PORT) || 3000;
    }
    return envPort;
  }
  return 3000;
}

const PORT = resolvePort();

function getGeminiClient(options?: { timeoutMs?: number; retryAttempts?: number }): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: options?.timeoutMs ?? 60_000,
      ...(options?.retryAttempts ? { retryOptions: { attempts: options.retryAttempts } } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isQuotaOrRateError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED');
}

function isAuthOrKeyError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('GEMINI_API_KEY_MISSING') ||
    raw.includes('403') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID')
  );
}

function isTimeoutOrAbortError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    raw.includes('504') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('AbortError') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  console.error('[Gemini API error]:', rawMessage.slice(0, 500));
  if (rawMessage.includes('GEMINI_API_KEY_MISSING')) {
    return {
      status: 500,
      message: 'مفتاح GEMINI_API_KEY غير مضبوط في إعدادات الخادم (Settings > Secrets).',
    };
  }
  if (rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'تعذر التحقق من صلاحية مفتاح Gemini API. يرجى مراجعته في Settings > Secrets.',
    };
  }
  if (isQuotaOrRateError(err)) {
    return {
      status: 429,
      message:
        'حصة مفتاح Gemini API المجاني الحالية مستهلكة مؤقتًا (429 RESOURCE_EXHAUSTED)، حتى لو كان هذا أول بحث لك. انتظر دقيقة وأعد المحاولة، أو فعّل مفتاحًا مدفوعًا من Settings > Secrets، أو استخدم البحث المباشر في متصفح كروم أدناه.',
    };
  }
  if (rawMessage.includes('504') || rawMessage.includes('DEADLINE_EXCEEDED')) {
    return {
      status: 504,
      message:
        'انتهت مهلة الاستجابة من خادم الذكاء الاصطناعي لبطء الاتصال أو ازدحام الشبكة. يرجى المحاولة مرة أخرى أو استخدام البحث المباشر أدناه.',
    };
  }
  if (
    rawMessage.includes('503') ||
    rawMessage.includes('UNAVAILABLE') ||
    rawMessage.includes('AbortError') ||
    rawMessage.toLowerCase().includes('timeout') ||
    rawMessage.toLowerCase().includes('aborted')
  ) {
    return {
      status: 503,
      message:
        'خادم الذكاء الاصطناعي مزدحم أو بطيء الاستجابة حاليًا. يمكنك إعادة المحاولة بعد قليل أو استخدام البحث المباشر أدناه.',
    };
  }
  return {
    status: 500,
    message: 'حدث خطأ أثناء المعالجة على الخادم. يرجى المحاولة مرة أخرى.',
  };
}

async function searchWikipediaSources(
  query: string
): Promise<Array<{ title: string; uri: string }>> {
  const clean = query.trim();
  if (!clean) return [];
  const sources: Array<{ title: string; uri: string }> = [];

  type WikiPageEntry = {
    title?: string;
    fullurl?: string;
  };

  const ingestPages = (pages: WikiPageEntry[]) => {
    for (const page of pages) {
      if (page.fullurl && !sources.some((s) => s.uri === page.fullurl)) {
        sources.push({
          title: page.title ? `${page.title} (ويكيبيديا)` : 'ويكيبيديا',
          uri: page.fullurl,
        });
      }
    }
  };

  await Promise.all(
    ['ar', 'en'].map(async (lang) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3200);
      try {
        const endpoint = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          clean
        )}&gsrlimit=2&prop=info&inprop=url&format=json&origin=*`;
        const res = await fetch(endpoint, {
          signal: controller.signal,
          headers: { 'User-Agent': 'PharmacyPromoApp/1.0' },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          query?: { pages?: Record<string, WikiPageEntry> };
        };
        let pages = data.query?.pages ? Object.values(data.query.pages) : [];

        if (pages.length === 0 && lang === 'ar') {
          const osRes = await fetch(
            `https://ar.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
              clean
            )}&limit=1&format=json&origin=*`,
            {
              signal: controller.signal,
              headers: { 'User-Agent': 'PharmacyPromoApp/1.0' },
            }
          );
          if (osRes.ok) {
            const osData = (await osRes.json()) as [string, string[]];
            const suggestedTitles = Array.isArray(osData?.[1]) ? osData[1].filter(Boolean) : [];
            if (suggestedTitles.length > 0) {
              const titleRes = await fetch(
                `https://ar.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
                  suggestedTitles.join('|')
                )}&prop=info&inprop=url&format=json&origin=*`,
                {
                  signal: controller.signal,
                  headers: { 'User-Agent': 'PharmacyPromoApp/1.0' },
                }
              );
              if (titleRes.ok) {
                const titleJson = (await titleRes.json()) as {
                  query?: { pages?: Record<string, WikiPageEntry> };
                };
                pages = titleJson.query?.pages ? Object.values(titleJson.query.pages) : [];
              }
            }
          }
        }

        ingestPages(pages);
      } catch {
        // Ignore transient Wikipedia network errors
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  return sources.slice(0, 4);
}

interface CachedProductSearchPayload {
  expiresAt: number;
  payload: Record<string, unknown>;
}

const productSearchCache = new Map<string, CachedProductSearchPayload>();
let groundingCooldownUntil = 0;
let hydrogenCooldownUntil = 0;


async function createServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/app-share-url', (req: Request, res: Response) => {
    const normalizeStandaloneOrigin = (rawOrigin: string): string => {
      try {
        const parsed = new URL(rawOrigin);
        if (parsed.hostname.includes('aistudio.google.com')) return '';
        if (parsed.hostname.startsWith('ais-dev-')) {
          parsed.hostname = `ais-pre-${parsed.hostname.slice('ais-dev-'.length)}`;
        }
        return parsed.origin;
      } catch {
        return '';
      }
    };

    const envAppUrl = (process.env.APP_URL || '').trim();
    const reqProto =
      (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
      req.protocol ||
      'https';
    const reqHost =
      (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
      req.get('host') ||
      '';
    const reqOrigin = reqHost ? `${reqProto}://${reqHost}` : '';

    const shareUrl =
      normalizeStandaloneOrigin(envAppUrl) ||
      normalizeStandaloneOrigin(reqOrigin) ||
      reqOrigin;

    res.json({
      shareUrl,
      isStandaloneHost: Boolean(shareUrl) && !shareUrl.includes('aistudio.google.com'),
    });
  });

  // Extract all pharmacy items from an uploaded PDF file (digital or scanned CamScanner) or list image
  app.post('/api/pharmacy/import-pdf', async (req: Request, res: Response) => {
    try {
      const { pdfBase64, fileName, mimeType } = req.body as {
        pdfBase64?: string;
        fileName?: string;
        mimeType?: string;
      };

      if (!pdfBase64 || typeof pdfBase64 !== 'string') {
        res.status(400).json({ error: 'يرجى إرفاق ملف PDF أو صورة صالحة.' });
        return;
      }

      const dataUrlMatch = pdfBase64.trim().match(/^data:([^;]*);base64,([\s\S]+)$/i);
      const rawMime = (dataUrlMatch?.[1] || mimeType || '').trim().toLowerCase();
      const cleanBase64 = (dataUrlMatch?.[2] || pdfBase64.replace(/^data:[^;]*;base64,/i, '')).trim();

      if (!cleanBase64) {
        res.status(400).json({ error: 'محتوى الملف المرفق فارغ.' });
        return;
      }

      const resolvedMimeType = rawMime.startsWith('image/')
        ? rawMime === 'image/jpg'
          ? 'image/jpeg'
          : rawMime
        : 'application/pdf';

      const ai = getGeminiClient({ timeoutMs: 90_000, retryAttempts: 1 });

      type RawExtractedItem = {
        name?: string;
        category?: string;
        scientificName?: string;
        tradeName?: string;
        activeIngredient?: string;
        composition?: string;
        indications?: string;
        dosage?: string;
        manufacturer?: string;
        specifications?: string;
        purchasePrice?: number | string;
        originalPrice?: number | string;
        offerPrice?: number | string;
        currency?: string;
        quantity?: number | string;
        searchQuery?: string;
      };

      const parseNumericValue = (val: unknown): number => {
        if (typeof val === 'number') {
          return Number.isFinite(val) && val > 0 ? val : 0;
        }
        if (typeof val === 'string') {
          const normalizedDigits = val
            .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
            .replace(/[,٬\s]/g, '')
            .replace(/[^\d.-]/g, '');
          const parsed = Number(normalizedDigits);
          return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        }
        return 0;
      };

      const generatePdfExtraction = async (
        prompt: string,
        schema: Record<string, unknown>
      ) => {
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: resolvedMimeType,
                    data: cleanBase64,
                  },
                },
                { text: prompt },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
        } catch (err) {
          if (isAuthOrKeyError(err)) throw err;
          console.warn('[PDF OCR fallback to flash-lite]:', err instanceof Error ? err.message : String(err));
          return await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: resolvedMimeType,
                    data: cleanBase64,
                  },
                },
                { text: prompt },
              ],
            },
            config: {
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
        }
      };

      const primaryPdfSchema = {
        type: Type.OBJECT,
        properties: {
          products: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                scientificName: { type: Type.STRING },
                tradeName: { type: Type.STRING },
                activeIngredient: { type: Type.STRING },
                composition: { type: Type.STRING },
                indications: { type: Type.STRING },
                dosage: { type: Type.STRING },
                manufacturer: { type: Type.STRING },
                specifications: { type: Type.STRING },
                purchasePrice: { type: Type.NUMBER },
                originalPrice: { type: Type.NUMBER },
                offerPrice: { type: Type.NUMBER },
                currency: { type: Type.STRING },
                quantity: { type: Type.INTEGER },
                searchQuery: { type: Type.STRING },
              },
              required: ['name'],
            },
          },
        },
        required: ['products'],
      };

      const response = await generatePdfExtraction(
        `أنت نظام OCR وقراءة فواتير وقوائم صيدلانية محترف. اقرأ الملف المرفق (${fileName || 'list.pdf'}) بعناية شديدة.\n` +
          'ملاحظة مهمة جدًا: الملف قد يكون ملف PDF مصورًا بالكاميرا أو عبر CamScanner (صور ممسوحة ضوئيًا، جداول، أو قوائم أسعار مطبوعة أو مائلة أو باللغتين العربية والإنجليزية).\n' +
          'استخرج جميع أسماء الأصناف والمنتجات الموجودة في كل صفحات الملف بالكامل، حتى لو كان الجدول يحتوي فقط على اسم الصنف والسعر بدون أي تفاصيل طبية.\n' +
          'لكل صنف:\n' +
          '- استخرج الاسم الكامل للصنف كما يظهر في القائمة/الفاتورة (name) مع التركيز أو الشكل الصيدلاني إن وجد.\n' +
          '- استخرج سعر الشراء / سعر القائمة الموجود في الملف بدقة داخل الحقل purchasePrice (وأيضًا في originalPrice) كرقم صحيح أو عشري بدون إضافة أي نسبة ربح (وإذا لم يُذكر فاجعله 0)، والكمية (quantity) إن وُجدت (والافتراضي 10).\n' +
          '- استخرج العملة إن وُجدت ("ر.ي" للريال اليمني أو "ر.س" للريال السعودي) والافتراضي "ر.ي".\n' +
          '- إن وُجدت أو أمكن استنتاجها من اسم الدواء: اذكر الاسم العلمي (scientificName) والاسم التجاري (tradeName) والمادة الفعالة (activeIngredient) والتركيبة (composition) والاستخدام (indications) والجرعة (dosage) والشركة المصنعة (manufacturer).\n' +
          '- صنفه ضمن أحد التصنيفات التالية فقط: "عناية بالبشرة" أو "فيتامينات ومكملات" أو "أدوية وعلاجات" أو "عناية بالطفل".\n' +
          '- اكتب وصفًا مختصرًا في specifications (مثلاً الشكل الصيدلاني والتركيز أو "صنف مستورد من قائمة المشتريات").\n' +
          '- اكتب مصطلح بحث قصير ودقيق (searchQuery) مناسب للبحث عن المعلومات الدوائية للمنتج على الويب.\n' +
          'لا تُرجع مصفوفة فارغة إذا كان يوجد أي سطر أو صنف دوائي/تجميلي ظاهر في الصورة أو صفحات الـ PDF.',
        primaryPdfSchema
      );

      let parsedProducts: RawExtractedItem[] = [];
      try {
        const rawJson = (response.text ?? '{"products":[]}').trim();
        const parsed = JSON.parse(rawJson) as { products?: RawExtractedItem[] };
        if (Array.isArray(parsed.products)) {
          parsedProducts = parsed.products;
        }
      } catch {
        parsedProducts = [];
      }

      // Automatic OCR fallback pass for tricky scanned CamScanner PDFs if pass 1 returned empty
      if (parsedProducts.length === 0) {
        const fallbackResponse = await generatePdfExtraction(
          'اقرأ هذه الصور/الصفحات الممسوحة ضوئيًا (CamScanner OCR) واستخرج كل سطر يحتوي على اسم دواء أو منتج وسعر الشراء الخاص به.\n' +
            'أعد النتيجة كـ JSON فقط يحتوي على مصفوفة products ولكل عنصر: name (اسم الصنف)، purchasePrice (سعر الشراء الموجود في القائمة كرقم)، originalPrice (نفس سعر الشراء)، quantity (الكمية أو 10).',
          {
            type: Type.OBJECT,
            properties: {
              products: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    purchasePrice: { type: Type.NUMBER },
                    originalPrice: { type: Type.NUMBER },
                    quantity: { type: Type.INTEGER },
                  },
                  required: ['name'],
                },
              },
            },
            required: ['products'],
          }
        );

        try {
          const fallbackJson = (fallbackResponse.text ?? '{"products":[]}').trim();
          const fallbackParsed = JSON.parse(fallbackJson) as { products?: RawExtractedItem[] };
          if (Array.isArray(fallbackParsed.products)) {
            parsedProducts = fallbackParsed.products;
          }
        } catch {
          parsedProducts = [];
        }
      }

      const validCategories = new Set([
        'عناية بالبشرة',
        'فيتامينات ومكملات',
        'أدوية وعلاجات',
        'عناية بالطفل',
      ]);

      const normalized = parsedProducts
        .filter((item) => item && typeof item.name === 'string' && item.name.trim())
        .map((item, idx) => {
          const category =
            item.category && validCategories.has(item.category.trim())
              ? item.category.trim()
              : 'أدوية وعلاجات';
          const extractedPurchase = parseNumericValue(item.purchasePrice);
          const extractedOriginal = parseNumericValue(item.originalPrice);
          const purchasePrice = extractedPurchase > 0 ? extractedPurchase : extractedOriginal;
          const originalPrice = extractedOriginal > 0 ? extractedOriginal : purchasePrice;
          const rawOffer = parseNumericValue(item.offerPrice);
          const offerPrice =
            rawOffer > 0 && (originalPrice === 0 || rawOffer < originalPrice)
              ? rawOffer
              : undefined;
          const rawQty =
            typeof item.quantity === 'number'
              ? item.quantity
              : parseNumericValue(item.quantity);
          const quantity =
            Number.isFinite(rawQty) && rawQty >= 0 ? Math.floor(rawQty) : 10;
          const currency = item.currency === 'ر.س' ? 'ر.س' : 'ر.ي';

          return {
            tempId: `pdf-${Date.now()}-${idx}`,
            name: item.name!.trim(),
            category,
            scientificName: (item.scientificName || '').trim(),
            tradeName: (item.tradeName || '').trim(),
            activeIngredient: (item.activeIngredient || '').trim(),
            composition: (item.composition || '').trim(),
            indications: (item.indications || '').trim(),
            dosage: (item.dosage || '').trim(),
            manufacturer: (item.manufacturer || '').trim(),
            specifications:
              (item.specifications || '').trim() ||
              'صنف مستورد من قائمة الصيدلية — يرجى مراجعة المواصفات مع الصيدلي.',
            purchasePrice,
            originalPrice,
            offerPrice,
            currency,
            quantity,
            searchQuery: (item.searchQuery || item.name || '').trim(),
          };
        });

      res.json({ products: normalized });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Search Internet (Google Search Grounding + Direct Model Fallback) for pharmaceutical data only (no image search)
  const handleProductWebSearch = async (req: Request, res: Response) => {
    try {
      const { productName, searchQuery, manufacturer } = req.body as {
        productName?: string;
        searchQuery?: string;
        manufacturer?: string;
      };

      const targetName = (searchQuery || productName || '').trim();
      if (!targetName) {
        res.status(400).json({ error: 'اسم الصنف مطلوب للبحث.' });
        return;
      }

      const fullQuery = [productName || targetName, manufacturer].filter(Boolean).join(' ');
      const cacheKey = `pharma-info-v1:${fullQuery.toLowerCase()}`;
      const cached = productSearchCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }

      const aiGrounded = getGeminiClient({ timeoutMs: 10_000, retryAttempts: 1 });
      const aiFast = getGeminiClient({ timeoutMs: 12_000, retryAttempts: 1 });

      const promptText =
        `أنت مرجع صيدلاني دقيق. ابحث وزوّدنا بالمعلومات الدوائية الكاملة للعلاج التالي: "${fullQuery}".\n` +
        'أرجع النتيجة بصيغة JSON فقط بدون أي نص إضافي أو علامات Markdown وفق الحقول التالية:\n' +
        '{\n' +
        '  "scientificName": "الاسم العلمي الدقيق للمادة أو الدواء (بالإنجليزية والعربية إن أمكن)",\n' +
        '  "tradeName": "الاسم التجاري الدقيق للمنتج",\n' +
        '  "activeIngredient": "المادة الفعالة الأساسية في العلاج",\n' +
        '  "composition": "التركيبة الكاملة والتركيز لكل مكون",\n' +
        '  "indications": "لمن يُستخدم (دواعي الاستخدام والحالات المرضية والفئة العمرية المناسبة بالعربية بشكل واضح)",\n' +
        '  "dosage": "طريقة الاستخدام والجرعة (كيفية الاستخدام، الأوقات، والجرعة المعتادة عند الحاجة بالعربية بشكل عملي)",\n' +
        '  "manufacturer": "الشركة المصنعة",\n' +
        '  "category": "أحد التصنيفات: عناية بالبشرة | فيتامينات ومكملات | أدوية وعلاجات | عناية بالطفل",\n' +
        '  "specifications": "ملخص المواصفات الدوائية والتحذيرات الأساسية بالعربية"\n' +
        '}';

      const productSchema = {
        type: Type.OBJECT,
        properties: {
          scientificName: { type: Type.STRING },
          tradeName: { type: Type.STRING },
          activeIngredient: { type: Type.STRING },
          composition: { type: Type.STRING },
          indications: { type: Type.STRING },
          dosage: { type: Type.STRING },
          manufacturer: { type: Type.STRING },
          category: { type: Type.STRING },
          specifications: { type: Type.STRING },
        },
        required: [
          'scientificName',
          'tradeName',
          'activeIngredient',
          'composition',
          'indications',
          'dosage',
          'manufacturer',
          'category',
          'specifications',
        ],
      };

      const nowMs = Date.now();
      let lastQuotaErr: unknown = null;

      const callWithoutGrounding = async (skipHydrogen = false) => {
        if (!skipHydrogen && nowMs >= hydrogenCooldownUntil) {
          try {
            return await aiFast.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: promptText,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
                responseSchema: productSchema,
              },
            });
          } catch (err2) {
            if (isAuthOrKeyError(err2)) throw err2;
            console.warn('[Gemini Pass 2 fallback]:', err2 instanceof Error ? err2.message : String(err2));
            if (isQuotaOrRateError(err2)) {
              lastQuotaErr = err2;
              hydrogenCooldownUntil = Date.now() + 90 * 1000;
            } else if (isTimeoutOrAbortError(err2)) {
              hydrogenCooldownUntil = Date.now() + 45 * 1000;
            }
          }
        }
        try {
          return await aiFast.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: promptText,
            config: {
              responseMimeType: 'application/json',
              responseSchema: productSchema,
            },
          });
        } catch (err3) {
          console.warn('[Gemini Pass 3 error]:', err3 instanceof Error ? err3.message : String(err3));
          if (!isQuotaOrRateError(err3) && lastQuotaErr) {
            throw lastQuotaErr;
          }
          throw err3;
        }
      };

      let response;
      if (nowMs < groundingCooldownUntil) {
        response = await callWithoutGrounding(false);
      } else {
        try {
          response = await aiGrounded.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: promptText,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              tools: [{ googleSearch: {} }],
            },
          });
        } catch (err1) {
          if (isAuthOrKeyError(err1)) {
            throw err1;
          }
          console.warn('[Gemini Pass 1 fallback]:', err1 instanceof Error ? err1.message : String(err1));
          const timedOutOnHydrogen = isTimeoutOrAbortError(err1);
          if (isQuotaOrRateError(err1)) {
            lastQuotaErr = err1;
            groundingCooldownUntil = Date.now() + 2 * 60 * 1000;
          } else if (timedOutOnHydrogen) {
            groundingCooldownUntil = Date.now() + 60 * 1000;
          }
          response = await callWithoutGrounding(timedOutOnHydrogen);
        }
      }

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: Array<{ title: string; uri: string }> = [];
      for (const chunk of chunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title || 'مرجع طبي';
        if (uri && !sources.some((s) => s.uri === uri)) {
          sources.push({ title, uri });
        }
      }

      let productInfo: {
        scientificName?: string;
        tradeName?: string;
        activeIngredient?: string;
        composition?: string;
        indications?: string;
        dosage?: string;
        manufacturer?: string;
        category?: string;
        specifications?: string;
      } = {};

      try {
        const rawText = (response.text ?? '').trim();
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          productInfo = JSON.parse(jsonMatch[0]) as typeof productInfo;
        }
      } catch {
        // Fallback silently if grounded text isn't strict JSON
      }

      const validCategories = new Set([
        'عناية بالبشرة',
        'فيتامينات ومكملات',
        'أدوية وعلاجات',
        'عناية بالطفل',
      ]);
      const normalizedCategory =
        productInfo.category && validCategories.has(productInfo.category.trim())
          ? productInfo.category.trim()
          : undefined;

      const wikiSources = await searchWikipediaSources(productInfo.scientificName || targetName);
      for (const ws of wikiSources) {
        if (!sources.some((s) => s.uri === ws.uri)) {
          sources.push(ws);
        }
      }

      const queryString = `${productName || targetName} ${manufacturer || ''}`.trim();
      const googleWebSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
        `${queryString} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
      )}`;

      const resultPayload = {
        scientificName: (productInfo.scientificName || '').trim(),
        tradeName: (productInfo.tradeName || '').trim(),
        activeIngredient: (productInfo.activeIngredient || '').trim(),
        composition: (productInfo.composition || '').trim(),
        indications: (productInfo.indications || '').trim(),
        dosage: (productInfo.dosage || '').trim(),
        manufacturer: (productInfo.manufacturer || '').trim(),
        category: normalizedCategory,
        specifications: (productInfo.specifications || '').trim(),
        sources: sources.slice(0, 4),
        googleWebSearchUrl,
      };

      productSearchCache.set(cacheKey, {
        expiresAt: Date.now() + 30 * 60 * 1000,
        payload: resultPayload,
      });

      res.json(resultPayload);
    } catch (err) {
      const formatted = formatGeminiError(err);
      const rawTarget = String(
        (req.body as { searchQuery?: string; productName?: string })?.searchQuery ||
          (req.body as { productName?: string })?.productName ||
          ''
      ).trim();
      if (rawTarget && (formatted.status === 429 || formatted.status >= 500)) {
        const wikiSources = await searchWikipediaSources(rawTarget);
        res.status(formatted.status).json({
          error: formatted.message,
          sources: wikiSources.slice(0, 4),
          googleWebSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(
            `${rawTarget} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
          )}`,
        });
        return;
      }
      res.status(formatted.status).json({ error: formatted.message });
    }
  };

  app.post('/api/pharmacy/search-product-info', handleProductWebSearch);

  app.post('/api/pharmacy/send-stock-alert', async (req: Request, res: Response) => {
    try {
      const {
        toEmail,
        pharmacyName,
        items,
        reportType = 'instant',
        scheduledTime,
        allowEmptySummary = false,
        expiredItems = [],
        summaryStats,
      } = req.body as {
        toEmail?: string;
        pharmacyName?: string;
        reportType?: 'instant' | 'scheduled-summary';
        scheduledTime?: string;
        allowEmptySummary?: boolean;
        summaryStats?: {
          totalProducts?: number;
          lowStockCount?: number;
          outOfStockCount?: number;
          expiredCount?: number;
        };
        expiredItems?: Array<{
          id?: string;
          name?: string;
          expiryDate?: string;
          quantity?: number;
        }>;
        items?: Array<{
          id?: string;
          name?: string;
          scientificName?: string;
          tradeName?: string;
          quantity?: number;
          threshold?: number;
        }>;
      };

      const cleanEmail = (toEmail || '').trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح للصيدلي.' });
        return;
      }

      const lowItems = Array.isArray(items) ? items : [];
      const expItems = Array.isArray(expiredItems) ? expiredItems : [];
      const isSummaryReport = reportType === 'scheduled-summary';

      if (!isSummaryReport && lowItems.length === 0) {
        res.status(400).json({ error: 'لا توجد أصناف منخفضة المخزون لإرسال تنبيه بشأنها.' });
        return;
      }

      if (isSummaryReport && !allowEmptySummary && lowItems.length === 0 && expItems.length === 0) {
        res.status(400).json({ error: 'لا توجد نواقص أو أصناف منتهية الصلاحية لإرسال التقرير.' });
        return;
      }

      const cleanPharmacy = (pharmacyName || 'الصيدلية').trim();
      const timeLabel = scheduledTime ? ` (${scheduledTime})` : '';
      const totalCount = Number(summaryStats?.totalProducts ?? 0);
      const lowCount = Number(summaryStats?.lowStockCount ?? lowItems.length);
      const outCount = Number(
        summaryStats?.outOfStockCount ??
          lowItems.filter((item) => Number(item.quantity ?? 0) === 0).length
      );
      const expCount = Number(summaryStats?.expiredCount ?? expItems.length);

      const subject = isSummaryReport
        ? `التقرير الملخص لفحص المخزون${timeLabel} — ${cleanPharmacy}`
        : `تنبيه مخزون منخفض (${lowItems.length} صنف) — ${cleanPharmacy}`;

      const textLines = isSummaryReport
        ? [
            `مرحبًا صيدلي ${cleanPharmacy}،`,
            '',
            `فيما يلي التقرير الملخص لفحص المخزون المجدول${timeLabel ? ` للساعة ${scheduledTime}` : ''}:`,
            `- إجمالي الأصناف المسجلة: ${totalCount} صنف`,
            `- أصناف وصلت للحد الأدنى: ${lowCount} صنف`,
            `- أصناف نفدت كميتها (0): ${outCount} صنف`,
            `- أصناف منتهية الصلاحية: ${expCount} صنف`,
            '',
            ...(lowItems.length > 0
              ? [
                  'أولاً: الأصناف منخفضة المخزون:',
                  ...lowItems.map(
                    (item, idx) =>
                      `${idx + 1}. ${item.name || 'صنف غير مسمى'} — المتوفر: ${
                        item.quantity ?? 0
                      } قطعة (الحد الأدنى: ${item.threshold ?? 5})${
                        item.scientificName ? ` | العلمي: ${item.scientificName}` : ''
                      }`
                  ),
                  '',
                ]
              : ['لا توجد أصناف منخفضة المخزون حاليًا.', '']),
            ...(expItems.length > 0
              ? [
                  'ثانيًا: الأصناف منتهية الصلاحية:',
                  ...expItems.map(
                    (item, idx) =>
                      `${idx + 1}. ${item.name || 'صنف غير مسمى'} — تاريخ الانتهاء: ${
                        item.expiryDate || 'غير محدد'
                      } (الكمية: ${item.quantity ?? 0})`
                  ),
                  '',
                ]
              : []),
            'مع تحيات نظام إدارة المخزون الذكي.',
          ]
        : [
            `مرحبًا صيدلي ${cleanPharmacy}،`,
            '',
            'الأصناف التالية وصلت إلى الحد الأدنى للكمية أو أقل وتحتاج إلى إعادة تزويد:',
            '',
            ...lowItems.map(
              (item, idx) =>
                `${idx + 1}. ${item.name || 'صنف غير مسمى'} — المتوفر: ${
                  item.quantity ?? 0
                } قطعة (الحد الأدنى: ${item.threshold ?? 5})${
                  item.scientificName ? ` | الاسم العلمي: ${item.scientificName}` : ''
                }`
            ),
            '',
            'يرجى مراجعة المخزون وتحديث الكميات.',
          ];

      const mailtoUrl = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(textLines.join('\n'))}`;

      const escapeHtml = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const resendKey = process.env.RESEND_API_KEY?.trim();
      if (resendKey) {
        const fromEmail =
          process.env.ALERT_FROM_EMAIL?.trim() || 'Pharmacy Alerts <onboarding@resend.dev>';
        const rowsHtml = lowItems
          .map(
            (item) =>
              `<tr>
                <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(item.name || '')}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(
                  item.scientificName || item.tradeName || '—'
                )}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;font-weight:bold;color:${
                  Number(item.quantity ?? 0) === 0 ? '#be123c' : '#b45309'
                };">${Number(item.quantity ?? 0)}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;">${Number(
                  item.threshold ?? 5
                )}</td>
              </tr>`
          )
          .join('');

        const expiredRowsHtml = expItems
          .map(
            (item) =>
              `<tr>
                <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(item.name || '')}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;font-weight:bold;color:#be123c;">${escapeHtml(
                  item.expiryDate || 'غير محدد'
                )}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;">${Number(item.quantity ?? 0)}</td>
              </tr>`
          )
          .join('');

        const summaryBannerHtml = isSummaryReport
          ? `
            <div style="display:flex;gap:12px;flex-wrap:wrap;margin:14px 0;">
              <div style="padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <div style="font-size:12px;color:#64748b;">إجمالي الأصناف</div>
                <div style="font-size:18px;font-weight:bold;color:#0f172a;">${totalCount}</div>
              </div>
              <div style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
                <div style="font-size:12px;color:#92400e;">منخفضة المخزون</div>
                <div style="font-size:18px;font-weight:bold;color:#b45309;">${lowCount}</div>
              </div>
              <div style="padding:10px 14px;background:#fff1f2;border:1px solid #fecdd3;border-radius:8px;">
                <div style="font-size:12px;color:#9f1239;">نافدة تمامًا</div>
                <div style="font-size:18px;font-weight:bold;color:#be123c;">${outCount}</div>
              </div>
              <div style="padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;">
                <div style="font-size:12px;color:#991b1b;">منتهية الصلاحية</div>
                <div style="font-size:18px;font-weight:bold;color:#dc2626;">${expCount}</div>
              </div>
            </div>
          `
          : '';

        const html = `
          <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#0f172a;line-height:1.6;">
            <h2 style="color:#0f766e;">${
              isSummaryReport
                ? `التقرير الملخص لفحص المخزون${escapeHtml(timeLabel)} — ${escapeHtml(cleanPharmacy)}`
                : `تنبيه مخزون منخفض — ${escapeHtml(cleanPharmacy)}`
            }</h2>
            <p>${
              isSummaryReport
                ? 'فيما يلي ملخص الفحص الدوري المجدول لحالة المخزون في الصيدلية:'
                : 'الأصناف التالية وصلت إلى الحد الأدنى من الكمية وتحتاج إلى إعادة طلب:'
            }</p>
            ${summaryBannerHtml}
            ${
              lowItems.length > 0
                ? `<h3 style="color:#b45309;margin-top:16px;">الأصناف منخفضة المخزون (${lowItems.length})</h3>
                  <table style="border-collapse:collapse;width:100%;max-width:680px;font-size:14px;">
                    <thead>
                      <tr style="background:#f8fafc;">
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">اسم الصنف</th>
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">الاسم العلمي / التجاري</th>
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">الكمية الحالية</th>
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">الحد الأدنى</th>
                      </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                  </table>`
                : `<p style="padding:10px 14px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;color:#115e59;">لا توجد أصناف وصلت إلى الحد الأدنى للمخزون حاليًا.</p>`
            }
            ${
              expItems.length > 0
                ? `<h3 style="color:#be123c;margin-top:18px;">الأصناف منتهية الصلاحية (${expItems.length})</h3>
                  <table style="border-collapse:collapse;width:100%;max-width:680px;font-size:14px;">
                    <thead>
                      <tr style="background:#fff1f2;">
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">اسم الصنف</th>
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">تاريخ الانتهاء</th>
                        <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">الكمية المتبقية</th>
                      </tr>
                    </thead>
                    <tbody>${expiredRowsHtml}</tbody>
                  </table>`
                : ''
            }
          </div>
        `;

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [cleanEmail],
            subject,
            text: textLines.join('\n'),
            html,
          }),
        });

        if (resendRes.ok) {
          res.json({
            sentViaServer: true,
            mailtoUrl,
            message: isSummaryReport
              ? `تم إرسال التقرير الملخص لفحص المخزون بنجاح إلى ${cleanEmail}.`
              : `تم إرسال تنبيه المخزون بنجاح إلى ${cleanEmail}.`,
          });
          return;
        }
      }

      res.json({
        sentViaServer: false,
        mailtoUrl,
        message: isSummaryReport
          ? 'تم تجهيز التقرير الملخص لفحص المخزون — اضغط لفتحه وإرساله عبر تطبيق البريد.'
          : 'تم تجهيز رسالة التنبيه للبريد الإلكتروني — اضغط لفتحها وإرسالها عبر تطبيق البريد.',
      });
    } catch {
      res.status(500).json({ error: 'تعذر تجهيز تنبيه البريد الإلكتروني على الخادم.' });
    }
  });

  app.post('/api/pharmacy/send-purchase-order', async (req: Request, res: Response) => {
    try {
      const {
        toEmail,
        supplierName,
        poNumber,
        pharmacyName,
        pharmacyPhone,
        pharmacyAddress,
        notes,
        items,
      } = req.body as {
        toEmail?: string;
        supplierName?: string;
        poNumber?: string;
        pharmacyName?: string;
        pharmacyPhone?: string;
        pharmacyAddress?: string;
        notes?: string;
        items?: Array<{
          productName?: string;
          scientificName?: string;
          tradeName?: string;
          currentQuantity?: number;
          orderQuantity?: number;
        }>;
      };

      const cleanEmail = (toEmail || '').trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح للمورد.' });
        return;
      }

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'لا توجد أصناف داخل طلب الشراء.' });
        return;
      }

      const cleanPharmacy = (pharmacyName || 'الصيدلية').trim();
      const cleanSupplier = (supplierName || 'المورد').trim();
      const cleanPoNum = (poNumber || 'PO-AUTO').trim();
      const subject = `طلب شراء رقم (${cleanPoNum}) — ${cleanPharmacy}`;

      const textLines = [
        `السادة / ${cleanSupplier} المحترمين،`,
        `تحية طيبة من ${cleanPharmacy}،`,
        '',
        `نرجو التكرم بتجهيز وتوريد الأصناف التالية وفق طلب الشراء رقم: ${cleanPoNum}`,
        '',
        ...items.map(
          (item, idx) =>
            `${idx + 1}. ${item.productName || 'صنف'}${
              item.scientificName ? ` (${item.scientificName})` : ''
            } — الكمية المطلوبة: ${Number(item.orderQuantity ?? 20)} وحدة`
        ),
        '',
        notes ? `ملاحظات: ${notes}` : '',
        `بيانات التواصل: ${pharmacyPhone || ''} | ${pharmacyAddress || ''}`,
      ].filter(Boolean);

      const mailtoUrl = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(textLines.join('\n'))}`;

      const escapeHtml = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const resendKey = process.env.RESEND_API_KEY?.trim();
      if (resendKey) {
        const fromEmail =
          process.env.ALERT_FROM_EMAIL?.trim() || 'Pharmacy Orders <onboarding@resend.dev>';
        const rowsHtml = items
          .map(
            (item, idx) =>
              `<tr>
                <td style="padding:8px;border:1px solid #e2e8f0;text-align:center;">${idx + 1}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(
                  item.productName || ''
                )}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(
                  item.scientificName || item.tradeName || '—'
                )}</td>
                <td style="padding:8px;border:1px solid #e2e8f0;font-weight:bold;color:#0f766e;">${Number(
                  item.orderQuantity ?? 20
                )}</td>
              </tr>`
          )
          .join('');

        const html = `
          <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;color:#0f172a;line-height:1.6;">
            <h2 style="color:#0f766e;">طلب شراء رقم (${escapeHtml(cleanPoNum)})</h2>
            <p>السادة / <strong>${escapeHtml(cleanSupplier)}</strong> المحترمين،</p>
            <p>نرجو التكرم بتوريد الأصناف الموضحة أدناه لصالح <strong>${escapeHtml(
              cleanPharmacy
            )}</strong>:</p>
            <table style="border-collapse:collapse;width:100%;max-width:660px;font-size:14px;">
              <thead>
                <tr style="background:#f8fafc;">
                  <th style="padding:8px;border:1px solid #e2e8f0;">#</th>
                  <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">اسم الصنف</th>
                  <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">الاسم العلمي / التجاري</th>
                  <th style="padding:8px;border:1px solid #e2e8f0;text-align:right;">الكمية المطلوبة</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            ${
              notes
                ? `<p style="margin-top:12px;"><strong>ملاحظات:</strong> ${escapeHtml(notes)}</p>`
                : ''
            }
            <p style="margin-top:16px;font-size:12px;color:#475569;">
              ${escapeHtml(cleanPharmacy)} — ${escapeHtml(pharmacyAddress || '')} (${escapeHtml(
          pharmacyPhone || ''
        )})
            </p>
          </div>
        `;

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [cleanEmail],
            subject,
            text: textLines.join('\n'),
            html,
          }),
        });

        if (resendRes.ok) {
          res.json({
            sentViaServer: true,
            mailtoUrl,
            message: `تم إرسال طلب الشراء (${cleanPoNum}) بنجاح إلى ${cleanEmail}.`,
          });
          return;
        }
      }

      res.json({
        sentViaServer: false,
        mailtoUrl,
        message: 'تم تجهيز طلب الشراء للبريد الإلكتروني — اضغط لفتحه وإرساله إلى المورد.',
      });
    } catch {
      res.status(500).json({ error: 'تعذر تجهيز طلب الشراء عبر البريد الإلكتروني.' });
    }
  });

  let viteServer: { close: () => Promise<void> } | undefined;
  if (process.env.NODE_ENV !== 'production') {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !isHmrDisabled,
        ...(isHmrDisabled ? { ws: false as const } : {}),
        watch: isHmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pharmacy server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async () => {
    httpServer.close();
    if (viteServer) {
      await viteServer.close().catch(() => {});
    }
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
