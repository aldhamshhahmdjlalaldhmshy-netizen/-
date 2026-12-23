import { useState } from 'react';
import { ArrowDownLeft, MapPin, ShieldCheck } from 'lucide-react';
import { HERO_PHARMACY_IMAGE } from '../data/pharmacyDefaults';

interface HeroSectionProps {
  pharmacyName: string;
  totalOffersCount: number;
  workingHours: string;
}

export function HeroSection({
  pharmacyName,
  totalOffersCount,
  workingHours,
}: HeroSectionProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <section id="top" className="bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Content Column */}
          <div className="lg:col-span-7 flex flex-col justify-center gap-6">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-teal-800">
              <span>{pharmacyName}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="tabular-nums">{totalOffersCount} منتجات متوفرة حاليًا</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>عروض معتمدة</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 leading-[1.2] text-balance max-w-2xl">
              عروض الصيدلية الموثوقة ومنتجات العناية الصحية اليومية
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              تصفح أحدث التخفيضات على مستحضرات العناية بالبشرة، الفيتامينات والمكملات الغذائية، ومنتجات العناية بالطفل بإشراف صيدلاني مباشر وبأسعار واضحة.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#products-catalog"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm sm:text-base font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                <span>تصفح العروض والمنتجات</span>
                <ArrowDownLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              <a
                href="#pharmacy-location"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-sm sm:text-base font-semibold rounded-lg transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                <MapPin className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>موقع الصيدلية</span>
              </a>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>منتجات أصلية ومصرحة</span>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="truncate max-w-md">{workingHours}</span>
            </div>
          </div>

          {/* Visual Column */}
          <div className="lg:col-span-5">
            <div className="h-full min-h-[260px] sm:min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-white">
              {!imageError ? (
                <img
                  src={HERO_PHARMACY_IMAGE}
                  alt="رفوف مستحضرات العناية الطبية والصيدلانية في صيدلية الرعاية"
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover aspect-[4/3] lg:aspect-auto"
                />
              ) : (
                <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center gap-3 p-8 bg-gradient-to-br from-teal-50 to-slate-100 text-center">
                  <ShieldCheck className="w-12 h-12 text-teal-700" aria-hidden="true" />
                  <p className="font-display font-bold text-slate-800 text-lg">{pharmacyName}</p>
                  <p className="text-sm text-slate-600">عروض الرعاية الصحية والمنتجات الصيدلانية</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
