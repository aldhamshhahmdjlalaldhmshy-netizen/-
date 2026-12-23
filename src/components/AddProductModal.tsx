import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  Camera,
  ExternalLink,
  Globe,
  ImagePlus,
  Link as LinkIcon,
  Loader2,
  Package,
  ScanBarcode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  CurrencyCode,
  PRODUCT_CATEGORIES,
  PackagingReferencePhoto,
  PharmacyProduct,
  ProductCategory,
} from '../types/pharmacy';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { CameraPackagingCapture } from './CameraPackagingCapture';
import { compressImageFileToDataUrl } from '../utils/imageCompression';

interface AddProductModalProps {
  isOpen: boolean;
  editingProduct: PharmacyProduct | null;
  initialBarcode?: string;
  canManageProducts?: boolean;
  canManagePricing?: boolean;
  onClose: () => void;
  onSaveProduct: (product: PharmacyProduct, isEdit: boolean) => void;
}

export function AddProductModal({
  isOpen,
  editingProduct,
  initialBarcode = '',
  canManageProducts = true,
  canManagePricing = true,
  onClose,
  onSaveProduct,
}: AddProductModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('عناية بالبشرة');
  const [scientificName, setScientificName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [composition, setComposition] = useState('');
  const [indications, setIndications] = useState('');
  const [dosage, setDosage] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('ر.ي');
  const [quantity, setQuantity] = useState('');
  const [minStockThreshold, setMinStockThreshold] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [uploadedImageDataUrl, setUploadedImageDataUrl] = useState('');
  const [fallbackImageUrl, setFallbackImageUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [referencePhotos, setReferencePhotos] = useState<PackagingReferencePhoto[]>([]);
  const [barcode, setBarcode] = useState('');
  const [isBarcodeScanOpen, setIsBarcodeScanOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [formError, setFormError] = useState('');

  const [webSearching, setWebSearching] = useState(false);
  const [webSearchFeedback, setWebSearchFeedback] = useState('');
  const [webSources, setWebSources] = useState<Array<{ title: string; uri: string }>>([]);

  useEffect(() => {
    if (!isOpen) {
      setIsCameraOpen(false);
      setIsBarcodeScanOpen(false);
      return;
    }

    setWebSearching(false);
    setWebSearchFeedback('');
    setWebSources([]);
    setIsCameraOpen(false);
    setIsBarcodeScanOpen(false);

    if (editingProduct) {
      setName(editingProduct.name);
      setBarcode(editingProduct.barcode || '');
      setCategory(editingProduct.category);
      setScientificName(editingProduct.scientificName || '');
      setTradeName(editingProduct.tradeName || '');
      setActiveIngredient(editingProduct.activeIngredient || '');
      setComposition(editingProduct.composition || '');
      setIndications(editingProduct.indications || '');
      setDosage(editingProduct.dosage || '');
      setManufacturer(editingProduct.manufacturer || '');
      setSpecifications(editingProduct.specifications || '');
      setOriginalPrice(String(editingProduct.originalPrice));
      setOfferPrice(editingProduct.offerPrice ? String(editingProduct.offerPrice) : '');
      setCurrency(editingProduct.currency);
      setQuantity(String(editingProduct.quantity));
      setMinStockThreshold(
        typeof editingProduct.minStockThreshold === 'number'
          ? String(editingProduct.minStockThreshold)
          : ''
      );
      setExpiryDate(editingProduct.expiryDate || '');
      setSupplierName(editingProduct.supplierName || '');
      setSupplierEmail(editingProduct.supplierEmail || '');
      setReferencePhotos(
        Array.isArray(editingProduct.referencePhotos) ? editingProduct.referencePhotos : []
      );
      if (editingProduct.imageUrl.startsWith('data:')) {
        setUploadedImageDataUrl(editingProduct.imageUrl);
        setFallbackImageUrl('');
        setUploadedFileName('صورة محفوظة');
      } else {
        setUploadedImageDataUrl('');
        setFallbackImageUrl(editingProduct.imageUrl);
        setUploadedFileName('');
      }
      setPreviewError(false);
      setFormError('');
    } else {
      setName('');
      setBarcode(initialBarcode || '');
      setCategory('عناية بالبشرة');
      setScientificName('');
      setTradeName('');
      setActiveIngredient('');
      setComposition('');
      setIndications('');
      setDosage('');
      setManufacturer('');
      setSpecifications('');
      setOriginalPrice('');
      setOfferPrice('');
      setCurrency('ر.ي');
      setQuantity('');
      setMinStockThreshold('');
      setExpiryDate('');
      setSupplierName('');
      setSupplierEmail('');
      setUploadedImageDataUrl('');
      setFallbackImageUrl('');
      setUploadedFileName('');
      setReferencePhotos([]);
      setPreviewError(false);
      setFormError('');
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBarcodeScanOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, editingProduct, initialBarcode, isBarcodeScanOpen, onClose]);

  if (!isOpen) return null;

  const activeImagePreview = uploadedImageDataUrl || fallbackImageUrl.trim();
  const searchTermForChrome = (name.trim() || tradeName.trim() || 'منتج صيدلاني').trim();
  const chromeWebSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
    `${searchTermForChrome} المادة الفعالة التركيبة لمن يستخدم طريقة الاستخدام`
  )}`;

  const handleWebEnrichSearch = async () => {
    const query = (name.trim() || tradeName.trim()).trim();
    if (!query) {
      setFormError('اكتب اسم العلاج أو الاسم التجاري أولًا لجلب بياناته الدوائية.');
      return;
    }

    setFormError('');
    setWebSearchFeedback('');
    setWebSearching(true);

    try {
      const res = await fetch('/api/pharmacy/search-product-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: query,
          manufacturer: manufacturer.trim(),
        }),
      });

      const data = (await res.json()) as {
        scientificName?: string;
        tradeName?: string;
        activeIngredient?: string;
        composition?: string;
        indications?: string;
        dosage?: string;
        manufacturer?: string;
        category?: ProductCategory;
        specifications?: string;
        sources?: Array<{ title: string; uri: string }>;
        error?: string;
      };

      if (!res.ok) {
        if (Array.isArray(data.sources) && data.sources.length > 0) {
          setWebSources(data.sources);
        }
        setFormError(data.error || 'تعذر جلب المعلومات الدوائية عبر الإنترنت في الوقت الحالي.');
        setWebSearching(false);
        return;
      }

      if (data.scientificName) setScientificName(data.scientificName);
      if (data.tradeName) setTradeName(data.tradeName);
      if (data.activeIngredient) setActiveIngredient(data.activeIngredient);
      if (data.composition) setComposition(data.composition);
      if (data.indications) setIndications(data.indications);
      if (data.dosage) setDosage(data.dosage);
      if (data.manufacturer) setManufacturer(data.manufacturer);
      if (data.specifications) setSpecifications(data.specifications);
      if (data.category && PRODUCT_CATEGORIES.includes(data.category)) {
        setCategory(data.category);
      }

      setWebSources(Array.isArray(data.sources) ? data.sources : []);

      setWebSearchFeedback(
        'تم جلب المادة الفعالة والتركيبة ولمن يُستخدم وطريقة الاستخدام بنجاح. يمكنك إرفاق صورة العلاج أدناه.'
      );
    } catch {
      setFormError('تعذر الاتصال بالخادم لجلب المعلومات الدوائية.');
    } finally {
      setWebSearching(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFormError('يرجى اختيار ملف صورة صالح (PNG, JPG, WEBP).');
      return;
    }

    setFormError('');
    setPreviewError(false);
    setUploadedFileName(file.name);

    void compressImageFileToDataUrl(file, 720, 0.74)
      .then((compressedDataUrl) => {
        setUploadedImageDataUrl(compressedDataUrl);
      })
      .catch(() => {
        setFormError('تعذر قراءة ملف الصورة. يرجى المحاولة مرة أخرى أو استخدام رابط الصورة.');
      });
  };

  const handleClearUploadedFile = () => {
    setUploadedImageDataUrl('');
    setUploadedFileName('');
    setPreviewError(false);
  };

  const handleCameraCaptureSave = (payload: {
    imageUrl: string;
    label: string;
    alsoSetAsPrimary: boolean;
  }) => {
    const newRefPhoto: PackagingReferencePhoto = {
      id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      imageUrl: payload.imageUrl,
      label: payload.label,
      capturedAt: Date.now(),
    };
    setReferencePhotos((prev) => [...prev, newRefPhoto]);

    if (payload.alsoSetAsPrimary || !activeImagePreview) {
      setUploadedImageDataUrl(payload.imageUrl);
      setUploadedFileName(payload.label);
      setFallbackImageUrl('');
      setPreviewError(false);
    }
  };

  const handleRemoveReferencePhoto = (photoId: string) => {
    setReferencePhotos((prev) => prev.filter((item) => item.id !== photoId));
  };

  const handleUpdateReferenceLabel = (photoId: string, nextLabel: string) => {
    setReferencePhotos((prev) =>
      prev.map((item) => (item.id === photoId ? { ...item, label: nextLabel } : item))
    );
  };

  const handleSetReferenceAsPrimary = (photo: PackagingReferencePhoto) => {
    if (photo.imageUrl.startsWith('data:')) {
      setUploadedImageDataUrl(photo.imageUrl);
      setUploadedFileName(photo.label || 'صورة العبوة');
      setFallbackImageUrl('');
    } else {
      setUploadedImageDataUrl('');
      setUploadedFileName('');
      setFallbackImageUrl(photo.imageUrl);
    }
    setPreviewError(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedSpecs = specifications.trim();
    const parsedOriginal = Number(originalPrice);
    const parsedOffer = offerPrice.trim() ? Number(offerPrice) : undefined;
    const parsedQuantity = Number(quantity);

    if (!trimmedName) {
      setFormError('يرجى إدخال اسم الصنف.');
      return;
    }

    if (!trimmedSpecs) {
      setFormError('يرجى إدخال مواصفات المنتج ليتمكن العملاء من الاطلاع عليها.');
      return;
    }

    if (quantity.trim() === '' || !Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      setFormError('يرجى إدخال كمية المنتج كعدد صحيح (0 أو أكثر).');
      return;
    }

    const effectiveOriginal =
      !canManagePricing && editingProduct
        ? editingProduct.originalPrice
        : !canManagePricing
        ? 0
        : parsedOriginal;
    const effectiveOffer =
      !canManagePricing && editingProduct
        ? editingProduct.offerPrice
        : !canManagePricing
        ? undefined
        : parsedOffer;
    const effectiveCurrency =
      !canManagePricing && editingProduct ? editingProduct.currency : currency;

    if (canManagePricing && (!Number.isFinite(effectiveOriginal) || effectiveOriginal <= 0)) {
      setFormError('يرجى إدخال السعر الأساسي بشكل صحيح.');
      return;
    }

    if (canManagePricing && effectiveOffer !== undefined) {
      if (!Number.isFinite(effectiveOffer) || effectiveOffer <= 0) {
        setFormError('يرجى إدخال سعر العرض بشكل صحيح.');
        return;
      }
      if (effectiveOffer >= effectiveOriginal) {
        setFormError('يجب أن يكون السعر بعد العرض أقل من السعر الأساسي.');
        return;
      }
    }

    const parsedMinThreshold = minStockThreshold.trim()
      ? Number(minStockThreshold)
      : undefined;

    if (
      parsedMinThreshold !== undefined &&
      (!Number.isInteger(parsedMinThreshold) || parsedMinThreshold < 0)
    ) {
      setFormError('يرجى إدخال حد التنبيه الأدنى كعدد صحيح (0 أو أكثر).');
      return;
    }

    const productData: PharmacyProduct =
      editingProduct && !canManageProducts
        ? {
            ...editingProduct,
            originalPrice: effectiveOriginal,
            offerPrice: effectiveOffer,
            currency: effectiveCurrency,
          }
        : {
            id: editingProduct
              ? editingProduct.id
              : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            barcode: barcode.trim() || undefined,
            name: trimmedName,
            category,
            scientificName: scientificName.trim(),
            tradeName: tradeName.trim(),
            activeIngredient: activeIngredient.trim(),
            composition: composition.trim(),
            indications: indications.trim(),
            dosage: dosage.trim(),
            manufacturer: manufacturer.trim(),
            specifications: trimmedSpecs,
            purchasePrice: editingProduct?.purchasePrice,
            originalPrice: effectiveOriginal,
            offerPrice: effectiveOffer,
            currency: effectiveCurrency,
            quantity: parsedQuantity,
            minStockThreshold: parsedMinThreshold,
            expiryDate: expiryDate.trim() || undefined,
            supplierName: supplierName.trim(),
            supplierEmail: supplierEmail.trim(),
            imageUrl: activeImagePreview,
            referencePhotos: referencePhotos.length > 0 ? referencePhotos : undefined,
            createdAt: editingProduct ? editingProduct.createdAt : Date.now(),
          };

    onSaveProduct(productData, Boolean(editingProduct));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-product-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 id="add-product-modal-title" className="font-display text-lg sm:text-xl font-bold text-slate-900">
              {editingProduct ? 'تعديل بيانات المنتج' : 'إضافة منتج أو عرض جديد'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              سجّل اسم العلاج وأرفق صورته من جهازك أو بالكاميرا، وسيجلب النظام المادة الفعالة والتركيبة ولمن يُستخدم وطريقة الاستخدام تلقائيًا
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium"
            >
              {formError}
            </div>
          )}

          {/* Product Name + Internet Auto-Search Bar */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div>
              <label htmlFor="product-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                اسم الصنف <span className="text-rose-600">*</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="product-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: بنادول إكسترا أو أوجمنتين ١ جم"
                  className="flex-1 min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
                <button
                  type="button"
                  onClick={() => void handleWebEnrichSearch()}
                  disabled={webSearching}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {webSearching ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{webSearching ? 'جاري جلب المعلومات...' : 'جلب المعلومات الدوائية'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">أو افتح بحثًا مباشرًا في متصفح كروم:</span>
              <a
                href={chromeWebSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold rounded"
              >
                <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                <span>بحث المادة الفعالة والتركيبة والاستخدام</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </a>
            </div>

            {webSearchFeedback && (
              <p className="text-xs font-medium text-teal-800">{webSearchFeedback}</p>
            )}

            {webSources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span>المصادر:</span>
                {webSources.map((src) => (
                  <a
                    key={src.uri}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-700 hover:underline truncate max-w-[180px]"
                  >
                    {src.title}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Product Image Upload + Live Camera + Manual URL */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-800">
              صورة العلاج (من جهازك، الكاميرا، أو رابط مباشر)
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
              {/* Preview Frame */}
              <div className="sm:col-span-5 aspect-[4/3] rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center relative">
                {activeImagePreview && !previewError ? (
                  <img
                    src={activeImagePreview}
                    alt="معاينة صورة الصنف"
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-center text-slate-400">
                    {activeImagePreview && previewError ? (
                      <>
                        <Package className="w-7 h-7 text-slate-400" aria-hidden="true" />
                        <span className="text-xs text-slate-500">تعذر تحميل المعاينة</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-7 h-7 text-slate-400" aria-hidden="true" />
                        <span className="text-xs text-slate-500">معاينة الصورة</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Upload, Live Camera & URL Controls */}
              <div className="sm:col-span-7 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      htmlFor="product-image-upload"
                      className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 hover:border-teal-600 rounded-lg text-xs sm:text-sm font-medium text-slate-700 cursor-pointer transition-colors"
                    >
                      <Upload className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {uploadedFileName ? uploadedFileName : 'اختر صورة من جهازك'}
                      </span>
                    </label>

                    {canManageProducts && (
                      <button
                        type="button"
                        onClick={() => setIsCameraOpen((prev) => !prev)}
                        className={`inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                          isCameraOpen
                            ? 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
                            : 'bg-teal-50 border-teal-300 text-teal-800 hover:bg-teal-100'
                        }`}
                      >
                        <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{isCameraOpen ? 'إخفاء الكاميرا' : 'تصوير العبوة بالكاميرا'}</span>
                      </button>
                    )}
                  </div>

                  <input
                    id="product-image-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  {uploadedImageDataUrl && (
                    <button
                      type="button"
                      onClick={handleClearUploadedFile}
                      className="text-xs font-medium text-rose-700 hover:underline cursor-pointer"
                    >
                      إزالة الصورة المرفوعة
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="product-image-url"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    أو رابط صورة بديل (URL)
                  </label>
                  <div className="relative">
                    <LinkIcon
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="product-image-url"
                      type="url"
                      dir="ltr"
                      value={fallbackImageUrl}
                      onChange={(e) => {
                        setFallbackImageUrl(e.target.value);
                        setPreviewError(false);
                      }}
                      placeholder="https://example.com/product.jpg"
                      className="w-full min-h-[42px] pr-9 pl-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                </div>
              </div>
            </div>

            {isCameraOpen && isOpen && canManageProducts && (
              <CameraPackagingCapture
                hasPrimaryImage={Boolean(activeImagePreview)}
                existingCount={referencePhotos.length}
                onSaveCapture={handleCameraCaptureSave}
                onClose={() => setIsCameraOpen(false)}
              />
            )}

            {/* Visual Packaging Reference Photos Stored for Employees/Staff */}
            {referencePhotos.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-800">
                    صور المرجع المرئي لعبوة المنتج للموظفين ({referencePhotos.length})
                  </p>
                  <span className="text-[11px] text-slate-500">
                    تظهر للصيادلة والموظفين في تفاصيل الصنف
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {referencePhotos.map((photo) => {
                    const isPrimary = activeImagePreview === photo.imageUrl;
                    return (
                      <div
                        key={photo.id}
                        className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-slate-50"
                      >
                        <img
                          src={photo.imageUrl}
                          alt={photo.label}
                          className="w-16 h-16 rounded-md object-cover border border-slate-200 shrink-0 bg-white"
                        />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <input
                            type="text"
                            value={photo.label}
                            onChange={(e) => handleUpdateReferenceLabel(photo.id, e.target.value)}
                            aria-label="وصف صورة العبوة"
                            placeholder="وصف الزاوية أو العبوة"
                            className="w-full px-2 py-1 text-xs font-medium bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-teal-700"
                          />
                          <div className="flex items-center justify-between gap-2">
                            {isPrimary ? (
                              <span className="text-[11px] font-semibold text-teal-700">
                                الصورة الرئيسية الحالية
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSetReferenceAsPrimary(photo)}
                                className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                              >
                                تعيين كصورة رئيسية
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveReferencePhoto(photo.id)}
                              aria-label={`حذف ${photo.label}`}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>حذف</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Scientific Name & Trade Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-scientific-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                الاسم العلمي <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-scientific-name"
                type="text"
                value={scientificName}
                onChange={(e) => setScientificName(e.target.value)}
                placeholder="مثال: Paracetamol + Caffeine"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>

            <div>
              <label htmlFor="product-trade-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                الاسم التجاري <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-trade-name"
                type="text"
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                placeholder="مثال: Panadol Extra"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>

          {/* Active Ingredient & Manufacturer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-active-ingredient" className="block text-sm font-semibold text-slate-800 mb-1.5">
                المادة الفعالة <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-active-ingredient"
                type="text"
                value={activeIngredient}
                onChange={(e) => setActiveIngredient(e.target.value)}
                placeholder="مثال: باراسيتامول + كافيين"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>

            <div>
              <label htmlFor="product-manufacturer" className="block text-sm font-semibold text-slate-800 mb-1.5">
                الشركة المصنعة <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-manufacturer"
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="مثال: GSK / سانوفي"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>

          {/* Composition */}
          <div>
            <label htmlFor="product-composition" className="block text-sm font-semibold text-slate-800 mb-1.5">
              التركيبة والتركيز <span className="text-xs font-normal text-slate-500">(اختياري)</span>
            </label>
            <input
              id="product-composition"
              type="text"
              value={composition}
              onChange={(e) => setComposition(e.target.value)}
              placeholder="مثال: باراسيتامول ٥٠٠ ملغ + كافيين ٦٥ ملغ"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            />
          </div>

          {/* Indications & Dosage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-indications" className="block text-sm font-semibold text-slate-800 mb-1.5">
                لمن يُستخدم (دواعي الاستخدام) <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <textarea
                id="product-indications"
                rows={2}
                value={indications}
                onChange={(e) => setIndications(e.target.value)}
                placeholder="الفئة العمرية ودواعي الاستخدام..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 leading-relaxed"
              />
            </div>

            <div>
              <label htmlFor="product-dosage" className="block text-sm font-semibold text-slate-800 mb-1.5">
                طريقة الاستخدام والجرعة <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <textarea
                id="product-dosage"
                rows={2}
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="مثال: قرص كل ٨ ساعات بعد الأكل أو حسب إرشاد الصيدلي..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 leading-relaxed"
              />
            </div>
          </div>

          {/* Specifications */}
          <div>
            <label htmlFor="product-specs" className="block text-sm font-semibold text-slate-800 mb-1.5">
              مواصفات المنتج وطريقة الاستخدام <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="product-specs"
              rows={3}
              required
              value={specifications}
              onChange={(e) => setSpecifications(e.target.value)}
              placeholder="اكتب دواعي الاستخدام، الحجم، والجرعة أو طريقة الاستعمال..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 leading-relaxed"
            />
          </div>

          {/* Category, Quantity, Min Stock Threshold & Expiry Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="product-category" className="block text-sm font-semibold text-slate-800 mb-1.5">
                التصنيف <span className="text-rose-600">*</span>
              </label>
              <select
                id="product-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="product-quantity" className="block text-sm font-semibold text-slate-800 mb-1.5">
                كمية المنتج <span className="text-rose-600">*</span>
              </label>
              <input
                id="product-quantity"
                type="number"
                min="0"
                step="1"
                required
                dir="ltr"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="10"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>

            <div>
              <label htmlFor="product-min-threshold" className="block text-sm font-semibold text-slate-800 mb-1.5">
                حد التنبيه الأدنى <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-min-threshold"
                type="number"
                min="0"
                step="1"
                dir="ltr"
                value={minStockThreshold}
                onChange={(e) => setMinStockThreshold(e.target.value)}
                placeholder="الافتراضي"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>

            <div>
              <label htmlFor="product-expiry-date" className="block text-sm font-semibold text-slate-800 mb-1.5">
                تاريخ الانتهاء <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-expiry-date"
                type="date"
                dir="ltr"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>

          {/* Product Barcode with Camera Capture */}
          <div>
            <label htmlFor="product-barcode" className="block text-sm font-semibold text-slate-800 mb-1.5">
              رمز الباركود التجاري (EAN / UPC / SKU){' '}
              <span className="text-xs font-normal text-slate-500">(اختياري — لمطابقة المسح بالكاميرا)</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="product-barcode"
                type="text"
                dir="ltr"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="مثال: 6281001234567"
                className="flex-1 min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
              {canManageProducts && (
                <button
                  type="button"
                  onClick={() => setIsBarcodeScanOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4 text-teal-400 shrink-0" aria-hidden="true" />
                  <span>مسح الباركود بالكاميرا</span>
                </button>
              )}
            </div>
          </div>

          {/* Optional Supplier Info for Automatic Purchase Orders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-supplier-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                اسم المورد <span className="text-xs font-normal text-slate-500">(اختياري لطلبات الشراء)</span>
              </label>
              <input
                id="product-supplier-name"
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="مثال: مستودع الشفاء للأدوية"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>

            <div>
              <label htmlFor="product-supplier-email" className="block text-sm font-semibold text-slate-800 mb-1.5">
                بريد المورد الإلكتروني <span className="text-xs font-normal text-slate-500">(اختياري)</span>
              </label>
              <input
                id="product-supplier-email"
                type="email"
                dir="ltr"
                value={supplierEmail}
                onChange={(e) => setSupplierEmail(e.target.value)}
                placeholder="orders@supplier.com"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>

          {/* Prices & Currency */}
          <div className="space-y-2.5">
            {!canManagePricing && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                صلاحية «إدارة الأسعار» مقيدة لهذا الحساب الفرعي — لا يمكن تعديل الأسعار أو العروض أو العملة.
              </div>
            )}
            {!canManageProducts && editingProduct && (
              <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs font-semibold text-teal-900">
                وضع تحديث الأسعار فقط: بيانات الصنف والمخزون للعرض فقط بينما يمكنك تعديل الأسعار والعروض.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="product-original-price" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  السعر الأساسي <span className="text-rose-600">*</span>
                </label>
                <input
                  id="product-original-price"
                  type="number"
                  min={canManagePricing ? '0.01' : '0'}
                  step="any"
                  required={canManagePricing}
                  disabled={!canManagePricing}
                  readOnly={!canManagePricing}
                  dir="ltr"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="120"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="product-offer-price" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  السعر بعد العرض <span className="text-xs font-normal text-slate-500">(اختياري)</span>
                </label>
                <input
                  id="product-offer-price"
                  type="number"
                  min="0.01"
                  step="any"
                  disabled={!canManagePricing}
                  readOnly={!canManagePricing}
                  dir="ltr"
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  placeholder="89"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="product-currency" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  العملة
                </label>
                <select
                  id="product-currency"
                  disabled={!canManagePricing}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  {CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Submit Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {editingProduct ? 'حفظ التعديلات' : 'حفظ ونشر المنتج'}
            </button>
          </div>
        </form>
      </div>

      {isBarcodeScanOpen && (
        <BarcodeScannerModal
          isOpen={isBarcodeScanOpen}
          products={[]}
          mode="capture-code"
          onClose={() => setIsBarcodeScanOpen(false)}
          onCodeCaptured={(code) => {
            setBarcode(code);
            setIsBarcodeScanOpen(false);
          }}
        />
      )}
    </div>
  );
}
