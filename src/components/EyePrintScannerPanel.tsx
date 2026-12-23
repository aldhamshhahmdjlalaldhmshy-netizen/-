import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { EyePrintProfile, EyeSide, PharmacistAccount } from '../types/pharmacy';
import {
  EYE_MATCH_THRESHOLD,
  EyeComparisonScore,
  EyeIdentificationResult,
  ExtractedEyeFeatures,
  extractEyeFeaturesFromSource,
  findDuplicateEnrolledEye,
  formatEyeSideLabel,
  identifyEyePrint,
  loadImageFileToElement,
  mergeEnrolledEyeSamples,
} from '../utils/eyeBiometrics';
import { buildChromeLaunchHref } from '../utils/shareLink';

interface EyePrintScannerPanelProps {
  mode: 'verify' | 'enroll';
  eyePrints: EyePrintProfile[];
  subAccounts: PharmacistAccount[];
  onVerifySuccess?: (profile: EyePrintProfile, result: EyeIdentificationResult) => void;
  onSaveEyePrint?: (newProfile: EyePrintProfile) => void;
  onDeleteEyePrint?: (eyePrintId: string) => void;
  onBeforeEnroll?: () => boolean;
  onRequestEnroll?: () => void;
}

export function EyePrintScannerPanel({
  mode,
  eyePrints,
  subAccounts,
  onVerifySuccess,
  onSaveEyePrint,
  onDeleteEyePrint,
  onBeforeEnroll,
  onRequestEnroll,
}: EyePrintScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'ready' | 'error'>('idle');
  const [cameraError, setCameraError] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanStageNote, setScanStageNote] = useState('');
  const [statusError, setStatusError] = useState('');
  const [statusSuccess, setStatusSuccess] = useState('');

  // Verify / Distinction state
  const [sideFilter, setSideFilter] = useState<'auto' | EyeSide>('auto');
  const [lastComparison, setLastComparison] = useState<EyeIdentificationResult | null>(null);

  // Enroll state
  const [targetScope, setTargetScope] = useState<string>('owner');
  const [eyeSide, setEyeSide] = useState<EyeSide>('right');
  const [customLabel, setCustomLabel] = useState('');

  const selectedTargetInfo = useMemo(() => {
    if (targetScope === 'owner') {
      return {
        ownerType: 'owner' as const,
        accountId: undefined,
        displayName: 'المدير العام',
        roleTitle: 'صاحب الصيدلية',
      };
    }
    const acc = subAccounts.find((a) => a.id === targetScope);
    if (acc) {
      return {
        ownerType: 'pharmacist' as const,
        accountId: acc.id,
        displayName: acc.name,
        roleTitle: acc.roleTitle,
      };
    }
    return {
      ownerType: 'owner' as const,
      accountId: undefined,
      displayName: 'المدير العام',
      roleTitle: 'صاحب الصيدلية',
    };
  }, [subAccounts, targetScope]);

  const stopCamera = useCallback(() => {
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

  const startCamera = useCallback(
    async (requestedFacing: 'user' | 'environment' = facingMode) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraState('error');
        setCameraError(
          'المتصفح الحالي لا يدعم البث المباشر للكاميرا — اضغط «التقاط صورة للعين بالكاميرا» أدناه.'
        );
        return;
      }

      stopCamera();
      setCameraState('starting');
      setCameraError('');

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 640 },
              height: { ideal: 480 },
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
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraState('ready');
      } catch (err) {
        const name = err instanceof Error ? err.name.toLowerCase() : '';
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        const isPermissionIssue =
          name.includes('notallowed') ||
          name.includes('permission') ||
          msg.includes('permission') ||
          msg.includes('notallowed') ||
          msg.includes('denied');

        setCameraState('error');
        if (isPermissionIssue && isInsideIframe) {
          setCameraError(
            'المعاينة الداخلية في التطبيق تمنع البث المباشر للكاميرا. استخدم «التقاط صورة للعين بالكاميرا» بالأسفل أو افتح التطبيق في متصفح كروم.'
          );
        } else if (isPermissionIssue) {
          setCameraError(
            'تم رفض إذن الكاميرا المباشرة في المتصفح. فعّل إذن الكاميرا أو اضغط «التقاط صورة للعين بالكاميرا».'
          );
        } else {
          setCameraError(
            'تعذر فتح البث المباشر للكاميرا. اضغط «التقاط صورة للعين بالكاميرا» أو أعد المحاولة.'
          );
        }
      }
    },
    [facingMode, isInsideIframe, stopCamera]
  );

  useEffect(() => {
    if (mode === 'verify' && eyePrints.length === 0) {
      stopCamera();
      setCameraState('idle');
      return;
    }
    void startCamera(facingMode);
    return () => {
      stopCamera();
    };
  }, [mode, facingMode, eyePrints.length, startCamera, stopCamera]);

  const runVerificationOnFeatures = useCallback(
    (features: ExtractedEyeFeatures) => {
      const expectedSide = sideFilter === 'auto' ? undefined : sideFilter;
      const result = identifyEyePrint(features, eyePrints, expectedSide);
      setLastComparison(result);

      if (result.matched && result.matchedProfile) {
        const matchedProfile = result.matchedProfile;
        if (matchedProfile.ownerType === 'pharmacist' && matchedProfile.accountId) {
          const acc = subAccounts.find((a) => a.id === matchedProfile.accountId);
          if (acc && !acc.active) {
            setStatusError(
              `تم التعرف على عين «${matchedProfile.displayName}»، لكن هذا الحساب موقوف مؤقتًا من الإدارة.`
            );
            setStatusSuccess('');
            return;
          }
        }
        setStatusError('');
        setStatusSuccess(result.reason);
        window.setTimeout(() => {
          onVerifySuccess?.(matchedProfile, result);
        }, 420);
      } else {
        setStatusSuccess('');
        setStatusError(result.reason);
      }
    },
    [eyePrints, onVerifySuccess, sideFilter, subAccounts]
  );

  const finalizeEnrollment = useCallback(
    (merged: ExtractedEyeFeatures, consistencyPercent: number) => {
      const duplicate = findDuplicateEnrolledEye(merged, eyePrints);
      if (duplicate) {
        const isDifferentOwner =
          duplicate.profile.ownerType !== selectedTargetInfo.ownerType ||
          duplicate.profile.accountId !== selectedTargetInfo.accountId;
        const isDifferentSide = duplicate.profile.eyeSide !== eyeSide;

        if (isDifferentOwner || isDifferentSide) {
          setStatusSuccess('');
          setStatusError(
            `تنبيه التمييز البيومتري: هذه العين مطابقة بنسبة ${duplicate.percent}% لبصمة مسجلة مسبقًا باسم «${duplicate.profile.label}»! يرجى تصوير ${formatEyeSideLabel(eyeSide)} الخاصة بـ «${selectedTargetInfo.displayName}» لتجنب الخلط بين العيون.`
          );
          return;
        }
      }

      const defaultLabel = `${formatEyeSideLabel(eyeSide)} — ${selectedTargetInfo.displayName}`;
      const profile: EyePrintProfile = {
        id: `eye-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: customLabel.trim() || defaultLabel,
        eyeSide,
        ownerType: selectedTargetInfo.ownerType,
        accountId: selectedTargetInfo.accountId,
        displayName: selectedTargetInfo.displayName,
        roleTitle: selectedTargetInfo.roleTitle,
        descriptor: merged.descriptor,
        irisHueMean: merged.irisHueMean,
        lateralAsymmetry: merged.lateralAsymmetry,
        qualityScore: merged.qualityScore,
        thumbnailDataUrl: merged.thumbnailDataUrl,
        enrolledAt: Date.now(),
      };

      onSaveEyePrint?.(profile);
      setCustomLabel('');
      setStatusError('');
      setStatusSuccess(
        `تم تسجيل «${profile.label}» بنجاح (دقة التثبيت: ${consistencyPercent}% · جودة الصورة: ${profile.qualityScore}%).`
      );
    },
    [customLabel, eyePrints, eyeSide, onSaveEyePrint, selectedTargetInfo]
  );

  const handleScanFromCamera = async () => {
    setStatusError('');
    setStatusSuccess('');
    setLastComparison(null);

    if (mode === 'enroll' && onBeforeEnroll && !onBeforeEnroll()) {
      return;
    }

    const video = videoRef.current;
    if (!video || cameraState !== 'ready' || video.videoWidth === 0) {
      setStatusError('الكاميرا غير جاهزة بعد — انتظر لحظة أو استخدم زر التقاط/رفع صورة بالأسفل.');
      return;
    }

    setIsScanning(true);
    try {
      if (mode === 'verify') {
        setScanStageNote('جاري تحليل قزحية العين ومقارنتها مع البصمات المسجلة...');
        const frame1 = extractEyeFeaturesFromSource(video, 0.44);
        if (!frame1.ok) {
          setStatusError(frame1.error);
          return;
        }
        runVerificationOnFeatures(frame1.features);
      } else {
        setScanStageNote('المرحلة 1/2: التقاط النمط الأساسي للعين...');
        const sample1 = extractEyeFeaturesFromSource(video, 0.44);
        if (!sample1.ok) {
          setStatusError(sample1.error);
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 360));
        setScanStageNote('المرحلة 2/2: مطابقة الثبات الهندسي والتمييز بين العينين...');
        const sample2 = extractEyeFeaturesFromSource(video, 0.44);
        if (!sample2.ok) {
          setStatusError(sample2.error);
          return;
        }
        const merged = mergeEnrolledEyeSamples(sample1.features, sample2.features);
        if (!merged.ok) {
          setStatusError(merged.error);
          return;
        }
        finalizeEnrollment(merged.merged, merged.consistencyPercent);
      }
    } finally {
      setIsScanning(false);
      setScanStageNote('');
    }
  };

  const handleImageFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusError('');
    setStatusSuccess('');
    setLastComparison(null);

    if (mode === 'enroll' && onBeforeEnroll && !onBeforeEnroll()) {
      return;
    }

    setIsScanning(true);
    setScanStageNote('جاري تحليل صورة العين واستخراج الملامح الدقيقة...');
    try {
      const img = await loadImageFileToElement(file);
      const extracted = extractEyeFeaturesFromSource(img, 0.65);
      if (!extracted.ok) {
        setStatusError(extracted.error);
        return;
      }
      if (mode === 'verify') {
        runVerificationOnFeatures(extracted.features);
      } else {
        finalizeEnrollment(extracted.features, extracted.features.qualityScore);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'تعذر تحليل الصورة المحددة.');
    } finally {
      setIsScanning(false);
      setScanStageNote('');
    }
  };

  const handleTestVerifyInSetup = async () => {
    const video = videoRef.current;
    if (!video || cameraState !== 'ready' || video.videoWidth === 0) {
      setStatusError('افتح الكاميرا أولًا لاختبار تمييز العين.');
      return;
    }
    setStatusError('');
    setStatusSuccess('');
    setIsScanning(true);
    setScanStageNote('جاري اختبار العين الحالية أمام جميع البصمات المسجلة...');
    try {
      const frame = extractEyeFeaturesFromSource(video, 0.44);
      if (!frame.ok) {
        setStatusError(frame.error);
        return;
      }
      const res = identifyEyePrint(frame.features, eyePrints);
      setLastComparison(res);
      if (res.matched) {
        setStatusSuccess(res.reason);
      } else {
        setStatusError(res.reason);
      }
    } finally {
      setIsScanning(false);
      setScanStageNote('');
    }
  };

  if (mode === 'verify' && eyePrints.length === 0) {
    return (
      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto">
          <Eye className="w-6 h-6 text-teal-700" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-slate-900">لا توجد بصمة عين مسجلة حتى الآن</p>
          <p className="text-xs text-slate-600 leading-relaxed">
            يمكنك تسجيل بصمة العين اليمنى أو اليسرى للمدير أو الصيادلة بحيث يميّز النظام بين كل عين وأخرى بدقة عند تسجيل الدخول.
          </p>
        </div>
        {onRequestEnroll && (
          <button
            type="button"
            onClick={onRequestEnroll}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>تسجيل بصمة عين جديدة الآن</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {mode === 'enroll' && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="eye-target-account"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                صاحب البصمة (الحساب)
              </label>
              <select
                id="eye-target-account"
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
              >
                <option value="owner">المدير العام — صاحب الصيدلية</option>
                {subAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} — {acc.roleTitle} {!acc.active ? '(موقوف)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                تحديد العين (للتمييز بين اليمنى واليسرى)
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEyeSide('right')}
                  className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    eyeSide === 'right'
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  العين اليمنى
                </button>
                <button
                  type="button"
                  onClick={() => setEyeSide('left')}
                  className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    eyeSide === 'left'
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  العين اليسرى
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="eye-custom-label"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              تسمية البصمة (اختياري)
            </label>
            <input
              id="eye-custom-label"
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder={`${formatEyeSideLabel(eyeSide)} — ${selectedTargetInfo.displayName}`}
              className="w-full min-h-[40px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            />
          </div>
        </div>
      )}

      {mode === 'verify' && eyePrints.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            تمييز العين ({eyePrints.length} مسجلة):
          </span>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'auto' as const, label: 'تلقائي (كل العيون)' },
              { id: 'right' as const, label: 'اليمنى' },
              { id: 'left' as const, label: 'اليسرى' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSideFilter(opt.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  sideFilter === opt.id
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Optical Eye Scanner Chamber */}
      <div className="rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden text-white">
        <div className="relative aspect-[4/3] max-h-[260px] w-full bg-slate-900 flex items-center justify-center overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${
              facingMode === 'user' ? '-scale-x-100' : ''
            } ${cameraState === 'ready' ? 'opacity-100' : 'opacity-25'}`}
          />

          {/* Optical Eye Alignment Reticle (only when stream is active/starting) */}
          {cameraState !== 'error' && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-40 h-40 rounded-full border-2 border-teal-400/85 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] flex items-center justify-center relative">
                <div className="w-24 h-24 rounded-full border border-dashed border-teal-300/75 flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full border border-teal-200/80" />
                </div>
                <span className="absolute -bottom-6 text-[11px] font-medium text-teal-200 bg-slate-950/85 px-2.5 py-0.5 rounded whitespace-nowrap">
                  {mode === 'enroll'
                    ? `ضع ${formatEyeSideLabel(eyeSide)} داخل الدائرة`
                    : 'وجّه العين داخل الدائرة للمطابقة'}
                </span>
              </div>
            </div>
          )}

          {cameraState === 'starting' && (
            <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 text-xs text-slate-200">
              <Loader2 className="w-6 h-6 animate-spin text-teal-400" aria-hidden="true" />
              <span>جاري تشغيل الكاميرا...</span>
            </div>
          )}

          {cameraState === 'error' && (
            <div className="absolute inset-0 bg-slate-950/95 p-4 flex flex-col items-center justify-center text-center gap-3">
              <Camera className="w-7 h-7 text-amber-400 shrink-0" aria-hidden="true" />
              <p className="text-xs text-slate-200 max-w-xs leading-relaxed">{cameraError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => {
                    if (mode === 'enroll' && onBeforeEnroll && !onBeforeEnroll()) return;
                    uploadInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>التقاط صورة للعين بالكاميرا</span>
                </button>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void startCamera(facingMode)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>إعادة المحاولة</span>
                </button>
                {isInsideIframe && chromeLaunchHref && (
                  <a
                    href={chromeLaunchHref}
                    target={chromeLaunchHref.startsWith('intent:') ? undefined : '_blank'}
                    rel={chromeLaunchHref.startsWith('intent:') ? undefined : 'noopener noreferrer'}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>فتح في كروم</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {isScanning && (
            <div className="absolute inset-x-0 bottom-0 bg-slate-950/85 px-3 py-2 flex items-center justify-center gap-2 text-xs text-teal-200">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>{scanStageNote || 'جاري المسح...'}</span>
            </div>
          )}
        </div>

        {/* Scanner Action Controls */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => {
              if (cameraState === 'ready') {
                void handleScanFromCamera();
              } else {
                if (mode === 'enroll' && onBeforeEnroll && !onBeforeEnroll()) return;
                uploadInputRef.current?.click();
              }
            }}
            className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            {isScanning ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {cameraState === 'ready'
                ? mode === 'enroll'
                  ? `التقاط وحفظ (${formatEyeSideLabel(eyeSide)})`
                  : 'مسح العين والدخول الآن'
                : mode === 'enroll'
                  ? `التقاط / رفع صورة (${formatEyeSideLabel(eyeSide)})`
                  : 'التقاط / رفع صورة للعين'}
            </span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))}
            title="تبديل الكاميرا الأمامية / الخلفية"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{facingMode === 'user' ? 'أمامية' : 'خلفية'}</span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => {
              if (mode === 'enroll' && onBeforeEnroll && !onBeforeEnroll()) return;
              uploadInputRef.current?.click();
            }}
            title="التقاط أو اختيار صورة للعين"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>صورة</span>
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            capture={facingMode}
            onChange={handleImageFileSelected}
            className="sr-only"
          />
        </div>
      </div>

      {statusError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 font-medium flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{statusError}</span>
        </div>
      )}

      {statusSuccess && (
        <div
          role="status"
          className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs sm:text-sm text-teal-900 font-medium flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{statusSuccess}</span>
        </div>
      )}

      {/* Real Computed Eye-to-Eye Comparison Breakdown */}
      {lastComparison && lastComparison.scores.length > 0 && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>نتائج التمييز بين العيون المسجلة</span>
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              حد القبول: {Math.round(EYE_MATCH_THRESHOLD * 100)}%
            </span>
          </div>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white overflow-hidden">
            {lastComparison.scores.slice(0, 5).map((item: EyeComparisonScore) => {
              const isWinner = lastComparison.matchedProfile?.id === item.profile.id;
              return (
                <div
                  key={item.profile.id}
                  className={`px-3 py-2 flex items-center justify-between gap-3 text-xs ${
                    isWinner ? 'bg-teal-50/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.profile.thumbnailDataUrl ? (
                      <img
                        src={item.profile.thumbnailDataUrl}
                        alt={item.profile.label}
                        className="w-8 h-8 rounded-full object-cover border border-slate-300 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        <Eye className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{item.profile.label}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.profile.roleTitle} · {formatEyeSideLabel(item.profile.eyeSide)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        isWinner
                          ? 'text-teal-700'
                          : item.similarity >= EYE_MATCH_THRESHOLD
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {item.percent}%
                    </span>
                    <span className="text-[11px] font-semibold">
                      {isWinner ? '✓ متطابقة' : '✗ مختلفة'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Enrolled Eye Profiles Management List (Enroll Mode) */}
      {mode === 'enroll' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              بصمات العيون المسجلة ({eyePrints.length})
            </h3>
            {eyePrints.length > 0 && (
              <button
                type="button"
                disabled={isScanning || cameraState !== 'ready'}
                onClick={() => void handleTestVerifyInSetup()}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                <span>اختبار تمييز العين الآن</span>
              </button>
            )}
          </div>

          {eyePrints.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
              لم يتم تسجيل أي بصمة عين بعد. اختر الحساب والعين (اليمنى أو اليسرى) ثم اضغط «التقاط وحفظ».
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
              {eyePrints.map((ep) => (
                <div key={ep.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ep.thumbnailDataUrl ? (
                      <img
                        src={ep.thumbnailDataUrl}
                        alt={ep.label}
                        className="w-9 h-9 rounded-full object-cover border border-teal-300 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
                        <Eye className="w-4 h-4 text-teal-700" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {ep.label}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate tabular-nums">
                        {ep.displayName} · {formatEyeSideLabel(ep.eyeSide)} · جودة {ep.qualityScore}%
                      </p>
                    </div>
                  </div>
                  {onDeleteEyePrint && (
                    <button
                      type="button"
                      onClick={() => onDeleteEyePrint(ep.id)}
                      aria-label={`حذف ${ep.label}`}
                      className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
