import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  X,
} from 'lucide-react';

const PACKAGING_ANGLE_PRESETS = [
  'الواجهة الأمامية للكرتون',
  'الجهة الخلفية والتركيبة',
  'تاريخ الصلاحية والباركود',
  'العبوة أو الشريط الداخلي',
] as const;

interface CameraPackagingCaptureProps {
  hasPrimaryImage: boolean;
  existingCount: number;
  onSaveCapture: (payload: {
    imageUrl: string;
    label: string;
    alsoSetAsPrimary: boolean;
  }) => void;
  onClose: () => void;
}

function compressImageElementToJpeg(
  source: HTMLVideoElement | HTMLImageElement,
  sourceWidth: number,
  sourceHeight: number,
  maxDimension = 840,
  quality = 0.76
): string {
  const ratio = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight, 1));
  const targetWidth = Math.max(1, Math.round(sourceWidth * ratio));
  const targetHeight = Math.max(1, Math.round(sourceHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL('image/jpeg', quality);
}

export function CameraPackagingCapture({
  hasPrimaryImage,
  existingCount,
  onSaveCapture,
  onClose,
}: CameraPackagingCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'initializing' | 'ready' | 'error'>('initializing');
  const [cameraError, setCameraError] = useState('');
  const [capturedDataUrl, setCapturedDataUrl] = useState('');
  const [photoLabel, setPhotoLabel] = useState<string>(
    PACKAGING_ANGLE_PRESETS[existingCount % PACKAGING_ANGLE_PRESETS.length]
  );
  const [alsoSetAsPrimary, setAlsoSetAsPrimary] = useState(!hasPrimaryImage);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user') => {
      stopCameraStream();
      setCapturedDataUrl('');
      setCameraError('');
      setCameraStatus('initializing');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraError(
          'المتصفح لا يدعم تشغيل الكاميرا الحية مباشرة. يمكنك استخدام زر «كاميرا الجهاز» أدناه.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraStatus('ready');
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        setCameraStatus('error');
        if (message.toLowerCase().includes('permission') || message.toLowerCase().includes('notallowed')) {
          setCameraError(
            'تم رفض إذن الكاميرا. اسمح بالوصول للكاميرا من إعدادات المتصفح أو استخدم «كاميرا الجهاز» أدناه.'
          );
        } else if (message.toLowerCase().includes('notfound') || message.toLowerCase().includes('device')) {
          setCameraError(
            'لم يتم العثور على كاميرا متصلة بهذا الجهاز. يمكنك التقاط الصورة عبر ملف أو كاميرا النظام.'
          );
        } else {
          setCameraError(
            'تعذر تشغيل البث الحي للكاميرا حاليًا. أعد المحاولة أو التقط الصورة عبر «كاميرا الجهاز».'
          );
        }
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => {
      stopCameraStream();
    };
  }, [facingMode, startCamera, stopCameraStream]);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('يرجى الانتظار لحظة حتى يظهر بث الكاميرا قبل الالتقاط.');
      return;
    }

    const compressed = compressImageElementToJpeg(video, video.videoWidth, video.videoHeight);
    if (!compressed) {
      setCameraError('تعذر معالجة اللقطة من الكاميرا.');
      return;
    }

    setCapturedDataUrl(compressed);
    stopCameraStream();
  };

  const handleNativeCameraFallback = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const compressed = compressImageElementToJpeg(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height
        );
        if (compressed) {
          setCapturedDataUrl(compressed);
          stopCameraStream();
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedDataUrl('');
    void startCamera(facingMode);
  };

  const handleConfirmSave = (captureAnother: boolean) => {
    if (!capturedDataUrl) return;
    const cleanLabel = photoLabel.trim() || `صورة العبوة ${existingCount + 1}`;
    onSaveCapture({
      imageUrl: capturedDataUrl,
      label: cleanLabel,
      alsoSetAsPrimary,
    });

    if (captureAnother) {
      const nextCount = existingCount + 1;
      setPhotoLabel(PACKAGING_ANGLE_PRESETS[nextCount % PACKAGING_ANGLE_PRESETS.length]);
      setAlsoSetAsPrimary(false);
      setCapturedDataUrl('');
      void startCamera(facingMode);
    } else {
      stopCameraStream();
      onClose();
    }
  };

  return (
    <div className="border border-slate-300 bg-slate-50 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            التقاط صورة حية لكرتون أو عبوة المنتج
          </h3>
          <p className="text-xs text-slate-600">
            وجّه الكاميرا نحو العلبة لحفظها كمرجع مرئي واضح للصيادلة والموظفين
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopCameraStream();
            onClose();
          }}
          aria-label="إغلاق الكاميرا"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Live Video Viewfinder or Captured Snapshot Preview */}
      <div className="relative aspect-[4/3] w-full max-w-md mx-auto rounded-lg overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center">
        {capturedDataUrl ? (
          <img
            src={capturedDataUrl}
            alt="معاينة لقطة عبوة المنتج"
            className="w-full h-full object-contain bg-slate-950"
          />
        ) : cameraStatus === 'error' ? (
          <div className="p-5 text-center space-y-3 text-slate-100">
            <Camera className="w-8 h-8 text-amber-400 mx-auto" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-slate-200 max-w-xs mx-auto">
              {cameraError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>إعادة المحاولة</span>
              </button>
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer">
                <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>كاميرا الجهاز</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleNativeCameraFallback}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Subtle packaging framing brackets */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-6 border border-white/40 rounded-md"
            />
            {cameraStatus === 'initializing' && (
              <div className="absolute inset-0 bg-slate-900/75 flex items-center justify-center text-xs font-medium text-white">
                جاري تشغيل الكاميرا...
              </div>
            )}
          </>
        )}
      </div>

      {/* Controls: Either Live Camera Controls or Snapshot Confirmation */}
      {capturedDataUrl ? (
        <div className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <label htmlFor="capture-angle-label" className="block text-xs font-semibold text-slate-700">
              وصف اللقطة للموظفين
            </label>
            <input
              id="capture-angle-label"
              type="text"
              value={photoLabel}
              onChange={(e) => setPhotoLabel(e.target.value)}
              placeholder="مثال: الواجهة الأمامية للكرتون"
              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {PACKAGING_ANGLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPhotoLabel(preset)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                    photoLabel === preset
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoSetAsPrimary}
              onChange={(e) => setAlsoSetAsPrimary(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>تعيين هذه اللقطة كصورة المنتج الرئيسية أيضًا</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>إعادة التصوير</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleConfirmSave(true)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 bg-white hover:bg-teal-50 border border-teal-700 text-teal-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>حفظ والتقاط زاوية أخرى</span>
              </button>
              <button
                type="button"
                onClick={() => handleConfirmSave(false)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>اعتماد وإغلاق الكاميرا</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <SwitchCamera className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{facingMode === 'environment' ? 'تبديل للأمامية' : 'تبديل للخلفية'}</span>
            </button>

            <label className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer">
              <Camera className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
              <span>كاميرا الجهاز</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleNativeCameraFallback}
                className="sr-only"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleCaptureFrame}
            disabled={cameraStatus !== 'ready'}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>التقاط صورة العبوة</span>
          </button>
        </div>
      )}
    </div>
  );
}
