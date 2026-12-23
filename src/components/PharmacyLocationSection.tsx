import { FormEvent, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  X,
} from 'lucide-react';
import { PharmacyLocation } from '../types/pharmacy';

interface PharmacyLocationSectionProps {
  location: PharmacyLocation;
  canManage: boolean;
  onSaveLocation: (updated: PharmacyLocation) => void;
}

export function PharmacyLocationSection({
  location,
  canManage,
  onSaveLocation,
}: PharmacyLocationSectionProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(location.name);
  const [address, setAddress] = useState(location.address);
  const [workingHours, setWorkingHours] = useState(location.workingHours);
  const [phone, setPhone] = useState(location.phone);
  const [googleMapsUrl, setGoogleMapsUrl] = useState(location.googleMapsUrl);
  const [latitude, setLatitude] = useState<number | undefined>(location.latitude);
  const [longitude, setLongitude] = useState<number | undefined>(location.longitude);

  const [geoLoading, setGeoLoading] = useState(false);
  const [geoFeedback, setGeoFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setName(location.name);
    setAddress(location.address);
    setWorkingHours(location.workingHours);
    setPhone(location.phone);
    setGoogleMapsUrl(location.googleMapsUrl);
    setLatitude(location.latitude);
    setLongitude(location.longitude);
  }, [location]);

  useEffect(() => {
    if (!canManage) {
      setIsEditing(false);
    }
  }, [canManage]);

  const handleDetectCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoFeedback({
        type: 'error',
        text: 'متصفحك لا يدعم ميزة تحديد الموقع الجغرافي (GPS).',
      });
      return;
    }

    setGeoLoading(true);
    setGeoFeedback(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const generatedUrl = `https://www.google.com/maps?q=${lat},${lng}`;

        setLatitude(lat);
        setLongitude(lng);
        setGoogleMapsUrl(generatedUrl);
        setGeoLoading(false);
        setGeoFeedback({
          type: 'success',
          text: `تم التقاط إحداثيات موقعك بنجاح (${lat}، ${lng}) وتحديث رابط خرائط جوجل.`,
        });

        // If user clicked GPS directly while not in edit form, save immediately
        if (!isEditing) {
          onSaveLocation({
            ...location,
            latitude: lat,
            longitude: lng,
            googleMapsUrl: generatedUrl,
            updatedAt: Date.now(),
          });
        }
      },
      (error) => {
        setGeoLoading(false);
        let message = 'تعذر تحديد موقعك الحالي. يرجى التأكد من تفعيل صلاحية الموقع.';
        if (error.code === error.PERMISSION_DENIED) {
          message = 'تم رفض صلاحية الوصول للموقع. يرجى السماح للمتصفح بالوصول للموقع أو إدخال الرابط يدويًا.';
        } else if (error.code === error.TIMEOUT) {
          message = 'انتهت مهلة تحديد الموقع. حاول مرة أخرى أو أدخل رابط الخريطة يدويًا.';
        }
        setGeoFeedback({ type: 'error', text: message });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || location.name;
    const trimmedAddress = address.trim() || location.address;
    const trimmedHours = workingHours.trim() || location.workingHours;
    const trimmedPhone = phone.trim() || location.phone;
    const trimmedMapsUrl = googleMapsUrl.trim() || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmedAddress)}`;

    onSaveLocation({
      name: trimmedName,
      address: trimmedAddress,
      workingHours: trimmedHours,
      phone: trimmedPhone,
      googleMapsUrl: trimmedMapsUrl,
      latitude,
      longitude,
      updatedAt: Date.now(),
    });
    setIsEditing(false);
    setGeoFeedback(null);
  };

  const safeMapHref =
    location.googleMapsUrl && location.googleMapsUrl.startsWith('http')
      ? location.googleMapsUrl
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.address)}`;

  return (
    <section id="pharmacy-location" className="py-12 sm:py-16 bg-slate-50 border-t border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              موقع الصيدلية ومعلومات التواصل
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              {canManage
                ? 'يمكنك تحديث عنوان الصيدلية وساعات العمل وإحداثيات الموقع على خرائط جوجل.'
                : 'تفضل بزيارة فرعنا أو افتح الاتجاهات مباشرة عبر خرائط جوجل.'}
            </p>
          </div>

          {canManage && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleDetectCurrentLocation}
                disabled={geoLoading}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {geoLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700 shrink-0" aria-hidden="true" />
                ) : (
                  <Crosshair className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                )}
                <span>تحديد موقعي الحالي</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsEditing((prev) => !prev);
                  setGeoFeedback(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {isEditing ? (
                  <>
                    <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>إغلاق التعديل</span>
                  </>
                ) : (
                  <>
                    <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>تعديل بيانات الموقع</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {geoFeedback && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-sm font-medium ${
              geoFeedback.type === 'success'
                ? 'bg-teal-50 border-teal-200 text-teal-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {geoFeedback.text}
          </div>
        )}

        {/* Two-column balanced grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Info / Edit Card */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            {!isEditing ? (
              <>
                <div className="space-y-6">
                  <div>
                    <p className="text-xs font-medium text-teal-700 mb-1">بيانات الفرع المعتمد</p>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                      {location.name}
                    </h3>
                  </div>

                  <dl className="space-y-4 text-sm sm:text-base">
                    <div className="flex items-start gap-3">
                      <MapPin className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <dt className="text-xs font-semibold text-slate-500">العنوان بالتفصيل</dt>
                        <dd className="text-slate-800 mt-0.5 leading-relaxed">{location.address}</dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Clock className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <dt className="text-xs font-semibold text-slate-500">ساعات العمل</dt>
                        <dd className="text-slate-800 mt-0.5 leading-relaxed">{location.workingHours}</dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Phone className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <dt className="text-xs font-semibold text-slate-500">هاتف الصيدلية / واتساب</dt>
                        <dd className="mt-0.5">
                          <a
                            href={`tel:${location.phone.replace(/\s+/g, '')}`}
                            dir="ltr"
                            className="inline-block font-mono tabular-nums text-slate-900 font-medium hover:text-teal-700 transition-colors"
                          >
                            {location.phone}
                          </a>
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>

                <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center gap-3">
                  <a
                    href={safeMapHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm sm:text-base font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    <span>افتح الموقع في خرائط جوجل</span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    تحديث بيانات وموقع الصيدلية
                  </h3>
                </div>

                <div>
                  <label htmlFor="loc-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    اسم الصيدلية
                  </label>
                  <input
                    id="loc-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <div>
                  <label htmlFor="loc-address" className="block text-xs font-semibold text-slate-700 mb-1">
                    العنوان بالتفصيل
                  </label>
                  <textarea
                    id="loc-address"
                    rows={2}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="loc-hours" className="block text-xs font-semibold text-slate-700 mb-1">
                      ساعات العمل
                    </label>
                    <input
                      id="loc-hours"
                      type="text"
                      required
                      value={workingHours}
                      onChange={(e) => setWorkingHours(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="loc-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                      رقم الهاتف / واتساب
                    </label>
                    <input
                      id="loc-phone"
                      type="tel"
                      dir="ltr"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="loc-maps-url" className="block text-xs font-semibold text-slate-700">
                      رابط الموقع على خرائط جوجل
                    </label>
                    <button
                      type="button"
                      onClick={handleDetectCurrentLocation}
                      disabled={geoLoading}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{geoLoading ? 'جاري التحديد...' : 'التقاط إحداثيات GPS الحالية'}</span>
                    </button>
                  </div>
                  <input
                    id="loc-maps-url"
                    type="url"
                    dir="ltr"
                    value={googleMapsUrl}
                    onChange={(e) => setGoogleMapsUrl(e.target.value)}
                    placeholder="https://www.google.com/maps?q=..."
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="min-h-[42px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>حفظ التغييرات</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Interactive Architectural Map Card */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between min-h-[340px]">
            {/* Clean Vector Street Grid Canvas */}
            <div className="relative flex-1 min-h-[240px] bg-slate-100 overflow-hidden flex items-center justify-center p-6">
              <svg
                aria-hidden="true"
                viewBox="0 0 600 340"
                className="absolute inset-0 w-full h-full object-cover text-slate-200"
                preserveAspectRatio="xMidYMid slice"
              >
                <rect width="600" height="340" fill="#f1f5f9" />
                {/* Subtle Parks / Medical Zones */}
                <rect x="40" y="30" width="140" height="90" rx="8" fill="#e2ece9" />
                <rect x="410" y="210" width="150" height="95" rx="8" fill="#e2ece9" />
                {/* Major Roads */}
                <path d="M0 155 H600" stroke="#ffffff" strokeWidth="14" />
                <path d="M0 155 H600" stroke="#cbd5e1" strokeWidth="1" />
                <path d="M295 0 V340" stroke="#ffffff" strokeWidth="14" />
                <path d="M295 0 V340" stroke="#cbd5e1" strokeWidth="1" />
                {/* Secondary Streets */}
                <path d="M0 70 H600 M0 250 H600 M140 0 V340 M450 0 V340" stroke="#ffffff" strokeWidth="6" />
                <circle cx="295" cy="155" r="22" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
              </svg>

              {/* Center Interactive Pin Card */}
              <div className="relative z-10 flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-teal-700 text-white shadow-lg flex items-center justify-center ring-4 ring-white">
                  <MapPin className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-4 py-3 shadow-sm max-w-xs">
                  <p className="font-display text-sm font-bold text-slate-900">{location.name}</p>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{location.address}</p>
                  {typeof location.latitude === 'number' && typeof location.longitude === 'number' && (
                    <p
                      dir="ltr"
                      className="mt-1.5 text-[11px] font-mono tabular-nums text-teal-800"
                    >
                      {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Map Footer Strip */}
            <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {typeof location.latitude === 'number' && typeof location.longitude === 'number' ? (
                  <span className="tabular-nums">إحداثيات GPS محفوظة وجاهزة للملاحة</span>
                ) : (
                  <span>رابط خرائط جوجل جاهز للملاحة المباشرة</span>
                )}
              </div>

              <a
                href={safeMapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                <span>افتح الموقع في خرائط جوجل</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
