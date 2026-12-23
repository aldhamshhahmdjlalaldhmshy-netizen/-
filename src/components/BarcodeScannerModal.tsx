import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarcodeFormat,
  BrowserMultiFormatReader,
  DecodeHintType,
} from '@zxing/library';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  ExternalLink,
  Flashlight,
  Loader2,
  Plus,
  RefreshCw,
  ScanBarcode,
  SwitchCamera,
  X,
} from 'lucide-react';
import { PharmacyProduct } from '../types/pharmacy';
import { findProductByBarcode } from '../utils/barcodeGenerator';
import { buildChromeLaunchHref } from '../utils/shareLink';

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): Promise<Array<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

interface BarcodeScannerModalProps {
  isOpen: boolean;
  products: PharmacyProduct[];
  mode?: 'lookup' | 'capture-code';
  isAdminView?: boolean;
  canAddMissingProduct?: boolean;
  onClose: () => void;
  onProductMatched?: (product: PharmacyProduct, scannedCode: string) => void;
  onAddProductWithBarcode?: (scannedCode: string) => void;
  onCodeCaptured?: (scannedCode: string) => void;
}

function playScanSuccessBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 250);
  } catch {
    // Ignore audio context restrictions
  }
}

function createZxingReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
  ]);
  return new BrowserMultiFormatReader(hints, 200);
}

export function BarcodeScannerModal({
  isOpen,
  products,
  mode = 'lookup',
  isAdminView = false,
  canAddMissingProduct = false,
  onClose,
  onProductMatched,
  onAddProductWithBarcode,
  onCodeCaptured,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingReaderRef = useRef<BrowserMultiFormatReader | null>(null);
  const nativeDetectorRef = useRef<NativeBarcodeDetector | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanLockRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'initializing' | 'scanning' | 'paused' | 'error'>(
    'initializing'
  );
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [unmatchedCode, setUnmatchedCode] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [imageScanError, setImageScanError] = useState('');
  const [decodingImage, setDecodingImage] = useState(false);

  const isInsideIframe = useMemo(() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  const chromeLaunchHref = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return buildChromeLaunchHref(window.location.href);
  }, []);

  const stopScanLoop = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  }, []);

  const stopCameraStream = useCallback(() => {
    stopScanLoop();
    if (zxingReaderRef.current) {
      try {
        zxingReaderRef.current.reset();
      } catch {
        // Ignore reset errors
      }
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, [stopScanLoop]);

  const handleResolvedBarcode = useCallback(
    (rawCode: string) => {
      const cleaned = rawCode.trim();
      if (!cleaned || scanLockRef.current) return;
      scanLockRef.current = true;

      if (mode === 'capture-code') {
        playScanSuccessBeep();
        stopCameraStream();
        onCodeCaptured?.(cleaned);
        onClose();
        return;
      }

      const matched = findProductByBarcode(products, cleaned);
      if (matched) {
        playScanSuccessBeep();
        stopCameraStream();
        onClose();
        onProductMatched?.(matched, cleaned);
        return;
      }

      // Not found in catalog: pause scanning and let user inspect or add product
      stopScanLoop();
      setCameraStatus('paused');
      setUnmatchedCode(cleaned);
    },
    [mode, products, stopCameraStream, stopScanLoop, onCodeCaptured, onClose, onProductMatched]
  );

  const startScanningLoop = useCallback(() => {
    stopScanLoop();
    scanLockRef.current = false;

    if (!zxingReaderRef.current) {
      zxingReaderRef.current = createZxingReader();
    }

    const NativeCtor = (
      window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }
    ).BarcodeDetector;

    if (NativeCtor && !nativeDetectorRef.current) {
      try {
        nativeDetectorRef.current = new NativeCtor({
          formats: [
            'code_128',
            'ean_13',
            'ean_8',
            'upc_a',
            'upc_e',
            'code_39',
            'itf',
            'qr_code',
            'data_matrix',
          ],
        });
      } catch {
        nativeDetectorRef.current = null;
      }
    }

    let decodingFrame = false;

    scanTimerRef.current = window.setInterval(() => {
      if (decodingFrame || scanLockRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      decodingFrame = true;

      const tryDecodeFrame = async () => {
        try {
          if (nativeDetectorRef.current) {
            const detected = await nativeDetectorRef.current.detect(video);
            const foundRaw = detected.find((d) => d.rawValue && d.rawValue.trim())?.rawValue;
            if (foundRaw) {
              handleResolvedBarcode(foundRaw);
              return;
            }
          }

          if (zxingReaderRef.current) {
            const result = zxingReaderRef.current.decode(video);
            const text = result?.getText?.();
            if (text && text.trim()) {
              handleResolvedBarcode(text);
            }
          }
        } catch {
          // Expected when frame has no readable barcode yet
        } finally {
          decodingFrame = false;
        }
      };

      void tryDecodeFrame();
    }, 200);
  }, [handleResolvedBarcode, stopScanLoop]);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user') => {
      stopCameraStream();
      setUnmatchedCode('');
      setImageScanError('');
      setCameraError('');
      setCameraStatus('initializing');
      scanLockRef.current = false;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraError(
          'المتصفح لا يدعم تشغيل الكاميرا الحية مباشرة. يمكنك مسح الباركود عبر رفع صورة أو إدخال الرقم يدويًا أدناه.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (primaryErr) {
          const errName = primaryErr instanceof Error ? primaryErr.name : '';
          if (
            errName === 'OverconstrainedError' ||
            errName === 'ConstraintNotSatisfiedError' ||
            errName === 'NotFoundError'
          ) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw primaryErr;
          }
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        const caps = videoTrack?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchSupported(Boolean(caps?.torch));

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        setCameraStatus('scanning');
        startScanningLoop();
      } catch (err) {
        const name = err instanceof Error ? err.name.toLowerCase() : '';
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        const isPermissionIssue =
          name.includes('notallowed') ||
          name.includes('permission') ||
          msg.includes('permission') ||
          msg.includes('notallowed') ||
          msg.includes('denied');

        setCameraStatus('error');
        if (isPermissionIssue && isInsideIframe) {
          setCameraError(
            'المعاينة الداخلية تحجب البث المباشر للكاميرا. يمكنك التصوير بزر «التقاط صورة بالكاميرا» أدناه أو فتح التطبيق في متصفح كروم.'
          );
        } else if (isPermissionIssue) {
          setCameraError(
            'تم رفض إذن الكاميرا. فعّل إذن الكاميرا من المتصفح أو التقط صورة مباشرة عبر كاميرا النظام بالأسفل.'
          );
        } else if (name.includes('notfound') || msg.includes('notfound') || msg.includes('device')) {
          setCameraError(
            'لم يتم العثور على كاميرا متصلة. يمكنك مسح الباركود من صورة أو كتابة الرقم يدويًا أدناه.'
          );
        } else {
          setCameraError(
            'تعذر فتح البث الحي للكاميرا حاليًا. استخدم «التقاط صورة بالكاميرا» أو أعد المحاولة.'
          );
        }
      }
    },
    [isInsideIframe, startScanningLoop, stopCameraStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      return;
    }

    setManualCode('');
    setUnmatchedCode('');
    setImageScanError('');
    void startCamera(facingMode);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCameraStream();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      stopCameraStream();
    };
  }, [isOpen, facingMode, startCamera, stopCameraStream, onClose]);

  if (!isOpen) return null;

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleResumeScanning = () => {
    setUnmatchedCode('');
    setImageScanError('');
    setCameraStatus('scanning');
    startScanningLoop();
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    scanLockRef.current = false;
    handleResolvedBarcode(cleaned);
  };

  const handleImageFileScan = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageScanError('');
    setUnmatchedCode('');
    setDecodingImage(true);

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('load'));
        img.src = objectUrl;
      });

      const NativeCtor = (
        window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor }
      ).BarcodeDetector;
      if (NativeCtor && !nativeDetectorRef.current) {
        try {
          nativeDetectorRef.current = new NativeCtor({
            formats: [
              'code_128',
              'ean_13',
              'ean_8',
              'upc_a',
              'upc_e',
              'code_39',
              'itf',
              'qr_code',
              'data_matrix',
            ],
          });
        } catch {
          nativeDetectorRef.current = null;
        }
      }

      if (nativeDetectorRef.current) {
        try {
          const detected = await nativeDetectorRef.current.detect(img);
          const raw = detected.find((d) => d.rawValue?.trim())?.rawValue;
          if (raw) {
            scanLockRef.current = false;
            handleResolvedBarcode(raw);
            return;
          }
        } catch {
          // Continue to ZXing fallback passes
        }
      }

      if (!zxingReaderRef.current) {
        zxingReaderRef.current = createZxingReader();
      }

      const tryDecodeCanvas = async (canvas: HTMLCanvasElement): Promise<string | null> => {
        if (nativeDetectorRef.current) {
          try {
            const det = await nativeDetectorRef.current.detect(canvas);
            const raw = det.find((d) => d.rawValue?.trim())?.rawValue;
            if (raw) return raw;
          } catch {
            // Continue to ZXing
          }
        }
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const res = await zxingReaderRef.current!.decodeFromImageUrl(dataUrl);
          const text = res?.getText?.();
          if (text && text.trim()) return text.trim();
        } catch {
          // No barcode in this pass
        }
        return null;
      };

      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 640) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 480) * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const pass1 = await tryDecodeCanvas(canvas);
        if (pass1) {
          scanLockRef.current = false;
          handleResolvedBarcode(pass1);
          return;
        }

        // Pass 2: rotated 90 degrees (helps vertical 1D barcodes on mobile)
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = h;
        rotCanvas.height = w;
        const rCtx = rotCanvas.getContext('2d');
        if (rCtx) {
          rCtx.translate(h / 2, w / 2);
          rCtx.rotate(Math.PI / 2);
          rCtx.drawImage(img, -w / 2, -h / 2, w, h);
          const pass2 = await tryDecodeCanvas(rotCanvas);
          if (pass2) {
            scanLockRef.current = false;
            handleResolvedBarcode(pass2);
            return;
          }
        }
      }

      setImageScanError('لم يتم اكتشاف باركود واضح في الصورة. قرّب الكاميرا من الباركود بإضاءة جيدة وأعد الالتقاط.');
    } catch {
      setImageScanError('تعذر قراءة ملف الصورة المحدد. يرجى المحاولة بصورة أوضح.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setDecodingImage(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-modal-title"
      onClick={() => {
        stopCameraStream();
        onClose();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5 text-teal-700" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="barcode-scanner-modal-title"
                className="font-display text-lg font-bold text-slate-900 truncate"
              >
                {mode === 'capture-code'
                  ? 'مسح باركود الصنف بالكاميرا'
                  : 'ماسح الباركود المباشر'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'capture-code'
                  ? 'وجّه الكاميرا نحو باركود العبوة لتعبئة الرقم تلقائيًا'
                  : isAdminView
                  ? 'امسح باركود العبوة أو ملصق الرف لفتح تفاصيل المنتج وإدارته فورًا'
                  : 'امسح باركود المنتج لعرض مواصفاته وسعره وتفاصيله مباشرة'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            aria-label="إغلاق ماسح الباركود"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Camera Viewfinder */}
          <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
            {cameraStatus === 'error' ? (
              <div className="p-5 text-center space-y-3 text-slate-100 max-w-sm">
                <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" aria-hidden="true" />
                <p className="text-xs sm:text-sm leading-relaxed text-slate-200">
                  {cameraError}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={decodingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {decodingImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>التقاط صورة للباركود بالكاميرا</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void startCamera(facingMode)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>إعادة المحاولة</span>
                  </button>
                  {isInsideIframe && chromeLaunchHref && (
                    <a
                      href={chromeLaunchHref}
                      target={chromeLaunchHref.startsWith('intent:') ? undefined : '_blank'}
                      rel={chromeLaunchHref.startsWith('intent:') ? undefined : 'noopener noreferrer'}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>فتح في كروم</span>
                    </a>
                  )}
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

                {/* Scanning Reticle */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
                >
                  <div className="w-full max-w-[280px] aspect-[16/9] border-2 border-teal-400/90 rounded-xl shadow-[0_0_0_9999px_rgba(2,6,23,0.42)] relative">
                    <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-0.5 bg-teal-400/80" />
                  </div>
                </div>

                {cameraStatus === 'initializing' && (
                  <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center text-xs sm:text-sm font-medium text-white">
                    جاري تهيئة الكاميرا للمسح...
                  </div>
                )}
              </>
            )}
          </div>

          {/* Unmatched Barcode State */}
          {unmatchedCode && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-amber-950">
                    لم يتم العثور على صنف مطابق لهذا الباركود
                  </p>
                  <p className="text-xs text-amber-900">
                    الرمز المقروء:{' '}
                    <span dir="ltr" className="font-mono font-bold select-all">
                      {unmatchedCode}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResumeScanning}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>مسح باركود آخر</span>
                </button>

                {isAdminView && canAddMissingProduct && onAddProductWithBarcode && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = unmatchedCode;
                      stopCameraStream();
                      onClose();
                      onAddProductWithBarcode(code);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>إضافة صنف جديد بهذا الباركود</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {imageScanError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800"
            >
              {imageScanError}
            </div>
          )}

          {/* Quick Camera Controls + Photo Fallback */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>{facingMode === 'environment' ? 'الكاميرا الأمامية' : 'الكاميرا الخلفية'}</span>
              </button>

              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  aria-pressed={torchOn}
                  className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 border text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    torchOn
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Flashlight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{torchOn ? 'إطفاء الفلاش' : 'تشغيل الفلاش'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={decodingImage}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {decodingImage ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{decodingImage ? 'جاري قراءة الباركود...' : 'مسح من صورة / كاميرا النظام'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture={facingMode}
              onChange={(e) => void handleImageFileScan(e)}
              className="sr-only"
            />
          </div>

          {/* Manual / Handheld Scanner Input Fallback */}
          <form onSubmit={handleManualSubmit} className="pt-3 border-t border-slate-200 space-y-2">
            <label htmlFor="manual-barcode-input" className="block text-xs font-semibold text-slate-700">
              أو أدخل رمز الباركود يدويًا (أو عبر قارئ الباركود USB)
            </label>
            <div className="flex gap-2">
              <input
                id="manual-barcode-input"
                type="text"
                dir="ltr"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="مثال: 6281234567890 أو PH-..."
                className="flex-1 min-h-[42px] px-3 py-2 text-sm font-mono bg-slate-50 focus:bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <span>{mode === 'capture-code' ? 'تطبيق الرمز' : 'بحث وفتح'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
