import { useEffect, useMemo } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Circle,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  SignalHigh,
  SignalLow,
  SignalMedium,
  AlertTriangle,
} from 'lucide-react';
import { GeoCoordinates } from '../types/attendance';

interface EmployeeLocationMiniMapProps {
  currentLocation: GeoCoordinates | null;
  workplace: {
    name: string;
    latitude: number;
    longitude: number;
    allowedRadiusMeters: number;
  };
  isLocating: boolean;
  locationError: string | null;
  isDark: boolean;
  quotaExceeded: boolean;
  onRefreshLocation: () => void;
  onUseDemoOfficeLocation?: () => void;
}

function MapCameraSync({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    if (map) {
      map.panTo(center);
    }
  }, [map, center.lat, center.lng]);
  return null;
}

function getAccuracyProfile(accuracyMeters?: number) {
  if (accuracyMeters === undefined) {
    return {
      label: 'بانتظار إشارة GPS',
      level: 0,
      textClass: 'text-slate-500 dark:text-slate-400',
      barClass: 'bg-slate-300 dark:bg-slate-600',
      Icon: SignalLow,
    };
  }
  if (accuracyMeters <= 25) {
    return {
      label: 'دقة عالية جداً',
      level: 4,
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-emerald-500',
      Icon: SignalHigh,
    };
  }
  if (accuracyMeters <= 60) {
    return {
      label: 'دقة جيدة',
      level: 3,
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-emerald-500',
      Icon: SignalHigh,
    };
  }
  if (accuracyMeters <= 150) {
    return {
      label: 'دقة متوسطة',
      level: 2,
      textClass: 'text-amber-700 dark:text-amber-400',
      barClass: 'bg-amber-500',
      Icon: SignalMedium,
    };
  }
  return {
    label: 'دقة منخفضة',
    level: 1,
    textClass: 'text-rose-700 dark:text-rose-400',
    barClass: 'bg-rose-500',
    Icon: SignalLow,
  };
}

export function EmployeeLocationMiniMap({
  currentLocation,
  workplace,
  isLocating,
  locationError,
  isDark,
  quotaExceeded,
  onRefreshLocation,
  onUseDemoOfficeLocation,
}: EmployeeLocationMiniMapProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const workplaceCenter = useMemo(
    () => ({ lat: workplace.latitude, lng: workplace.longitude }),
    [workplace.latitude, workplace.longitude]
  );

  const employeeCenter = useMemo(
    () =>
      currentLocation
        ? { lat: currentLocation.latitude, lng: currentLocation.longitude }
        : null,
    [currentLocation]
  );

  const mapCenter = employeeCenter || workplaceCenter;
  const accuracyProfile = getAccuracyProfile(currentLocation?.accuracy);
  const AccuracyIcon = accuracyProfile.Icon;

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
      {/* Header & Refresh Action */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            خريطة الموقع الحالي ومؤشر دقة GPS
          </h2>
        </div>

        <button
          type="button"
          onClick={onRefreshLocation}
          disabled={isLocating}
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {isLocating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{isLocating ? 'جاري التحديد...' : 'تحديث الموقع'}</span>
        </button>
      </div>

      {/* Interactive Google Mini-Map */}
      {mapsApiKey && !quotaExceeded ? (
        <div className="h-52 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 relative bg-slate-100 dark:bg-slate-800">
          <APIProvider
            apiKey={mapsApiKey}
            libraries={['marker']}
            language="ar"
            region="SA"
          >
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={mapCenter}
              defaultZoom={15}
              gestureHandling="cooperative"
              disableDefaultUI={false}
              streetViewControl={false}
              mapTypeControl={false}
              fullscreenControl={false}
              colorScheme={isDark ? 'DARK' : 'LIGHT'}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              <MapCameraSync center={mapCenter} />

              {/* Workplace Marker & Geofence Radius */}
              <AdvancedMarker position={workplaceCenter} title={workplace.name}>
                <Pin
                  background="#0F172A"
                  borderColor="#475569"
                  glyphColor="#F8FAFC"
                  scale={0.85}
                />
              </AdvancedMarker>
              <Circle
                center={workplaceCenter}
                radius={workplace.allowedRadiusMeters}
                strokeColor="#0F172A"
                strokeOpacity={0.5}
                strokeWeight={1.5}
                fillColor="#3B82F6"
                fillOpacity={0.08}
              />

              {/* Employee Current GPS Marker & Accuracy Circle */}
              {employeeCenter && (
                <>
                  <AdvancedMarker position={employeeCenter} title="موقعك الحالي">
                    <Pin
                      background={currentLocation?.withinFence === false ? '#E11D48' : '#10B981'}
                      borderColor={currentLocation?.withinFence === false ? '#9F1239' : '#047857'}
                      glyphColor="#FFFFFF"
                      scale={0.95}
                    />
                  </AdvancedMarker>
                  {currentLocation?.accuracy && (
                    <Circle
                      center={employeeCenter}
                      radius={currentLocation.accuracy}
                      strokeColor={currentLocation.withinFence === false ? '#E11D48' : '#10B981'}
                      strokeOpacity={0.65}
                      strokeWeight={1}
                      fillColor={currentLocation.withinFence === false ? '#E11D48' : '#10B981'}
                      fillOpacity={0.16}
                    />
                  )}
                </>
              )}
            </GoogleMap>
          </APIProvider>
        </div>
      ) : (
        <div className="h-44 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 flex flex-col items-center justify-center text-center gap-2">
          <LocateFixed className="w-7 h-7 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {quotaExceeded
              ? 'تم بلوغ الحد اليومي لخرائط Google — يتم عرض بيانات GPS الرقمية أدناه'
              : 'معاينة إحداثيات GPS النشطة (أضف VITE_GOOGLE_MAPS_API_KEY لعرض الخريطة التفاعلية)'}
          </div>
          {employeeCenter && (
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400" dir="ltr">
              {employeeCenter.lat.toFixed(5)}, {employeeCenter.lng.toFixed(5)}
            </div>
          )}
        </div>
      )}

      {/* GPS Location Error / Fallback */}
      {locationError && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span className="leading-relaxed">{locationError}</span>
          </div>
          {onUseDemoOfficeLocation && (
            <button
              type="button"
              onClick={onUseDemoOfficeLocation}
              className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
              <span>محاكاة التواجد في المقر للمعاينة</span>
            </button>
          )}
        </div>
      )}

      {/* GPS Accuracy Indicator & Geofence Telemetry */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AccuracyIcon className={`w-4 h-4 ${accuracyProfile.textClass}`} aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              مؤشر دقة GPS:
            </span>
            <span className={`text-xs font-bold ${accuracyProfile.textClass}`}>
              {accuracyProfile.label}
            </span>
          </div>

          {/* 4-bar visual signal meter */}
          <div className="flex items-end gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                className={`w-1.5 rounded-xs transition-colors ${
                  bar === 1 ? 'h-2' : bar === 2 ? 'h-2.5' : bar === 3 ? 'h-3.5' : 'h-4'
                } ${
                  bar <= accuracyProfile.level
                    ? accuracyProfile.barClass
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
            {currentLocation?.accuracy !== undefined && (
              <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 mr-1.5">
                ±{currentLocation.accuracy}م
              </span>
            )}
          </div>
        </div>

        {/* Coordinates & Geofence Distance Breakdown */}
        <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">الإحداثيات</div>
            <div
              className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5 truncate"
              dir="ltr"
            >
              {currentLocation
                ? `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
                : '— , —'}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">النطاق الجغرافي</div>
            <div className="mt-0.5 flex items-center gap-1 font-semibold">
              {currentLocation?.distanceMeters !== undefined ? (
                currentLocation.withinFence ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>داخل النطاق ({currentLocation.distanceMeters}م)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>خارج النطاق ({currentLocation.distanceMeters}م)</span>
                  </span>
                )
              ) : (
                <span className="text-slate-500 dark:text-slate-400">غير محدد بعد</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
