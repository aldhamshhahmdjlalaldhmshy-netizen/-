import { useEffect, useRef, useState } from 'react';
import { Check, Fingerprint, Loader2, ShieldCheck } from 'lucide-react';

interface FingerprintScannerProps {
  mode: 'check_in' | 'check_out' | 'completed';
  disabled?: boolean;
  isBusy?: boolean;
  useWebAuthn?: boolean;
  webAuthnAvailable?: boolean;
  hasPasskeyRegistered?: boolean;
  onToggleWebAuthn?: (enabled: boolean) => void;
  onRegisterPasskey?: () => void;
  onTriggerScan: () => Promise<void> | void;
}

export function FingerprintScanner({
  mode,
  disabled = false,
  isBusy = false,
  useWebAuthn = false,
  webAuthnAvailable = false,
  hasPasskeyRegistered = false,
  onToggleWebAuthn,
  onRegisterPasskey,
  onTriggerScan,
}: FingerprintScannerProps) {
  const [scanProgress, setScanProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const timerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const clearScanTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearScanTimer();
  }, []);

  const runVisualScanAndSubmit = async () => {
    if (disabled || isBusy || isScanning || mode === 'completed') return;

    // If WebAuthn is actively selected and passkey exists, invoke real WebAuthn immediately
    if (useWebAuthn && hasPasskeyRegistered) {
      setIsScanning(true);
      setScanProgress(65);
      try {
        await onTriggerScan();
      } finally {
        setIsScanning(false);
        setScanProgress(0);
      }
      return;
    }

    // Smooth interactive scan sequence (800ms) so either tap/click or hold feels tactile and reliable
    clearScanTimer();
    completedRef.current = false;
    setIsScanning(true);
    setScanProgress(10);

    const startTime = performance.now();
    const duration = 750;

    timerRef.current = window.setInterval(async () => {
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setScanProgress(pct);

      if (pct >= 100 && !completedRef.current) {
        completedRef.current = true;
        clearScanTimer();
        try {
          await onTriggerScan();
        } finally {
          setIsScanning(false);
          setScanProgress(0);
        }
      }
    }, 30);
  };

  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scanProgress / 100) * circumference;

  const isCheckIn = mode === 'check_in';
  const isCompleted = mode === 'completed';

  const buttonTitle = isCompleted
    ? 'تم تسجيل الحضور والانصراف لهذا اليوم'
    : isCheckIn
      ? 'تسجيل الحضور بالبصمة'
      : 'تسجيل الانصراف بالبصمة';

  const actionSubtext = isCompleted
    ? 'اكتملت مناوبة اليوم بنجاح'
    : isScanning || isBusy
      ? 'جاري قراءة البصمة والتحقق من التوقيت...'
      : useWebAuthn && hasPasskeyRegistered
        ? 'انقر للتحقق عبر بصمة الجهاز (WebAuthn)'
        : 'انقر على مستشعر البصمة لتأكيد التسجيل';

  return (
    <div className="flex flex-col items-center">
      {/* Scanner Touchpad */}
      <button
        type="button"
        disabled={disabled || isBusy || isCompleted}
        onClick={runVisualScanAndSubmit}
        aria-label={buttonTitle}
        className={`group relative w-44 h-44 rounded-full flex items-center justify-center transition-transform duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-900/20 dark:focus-visible:ring-slate-100/20 ${
          isCompleted
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 cursor-default'
            : isScanning || isBusy
              ? 'bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-slate-700 scale-[0.98] cursor-wait'
              : isCheckIn
                ? 'bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 active:scale-95 border border-slate-800 dark:border-emerald-500 cursor-pointer shadow-lg shadow-slate-900/15 dark:shadow-emerald-950/40'
                : 'bg-amber-600 hover:bg-amber-700 active:scale-95 border border-amber-700 cursor-pointer shadow-lg shadow-amber-900/15'
        }`}
      >
        {/* Radial Progress SVG Ring */}
        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 144 144"
          aria-hidden="true"
        >
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="none"
            stroke={isCompleted ? '#A7F3D0' : 'rgba(255,255,255,0.12)'}
            strokeWidth="4"
          />
          {(isScanning || isBusy) && (
            <circle
              cx="72"
              cy="72"
              r={radius}
              fill="none"
              stroke={isCheckIn ? '#10B981' : '#FDE68A'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-75"
            />
          )}
        </svg>

        {/* Scanning Laser Beam */}
        {isScanning && !isCompleted && (
          <div
            aria-hidden="true"
            className="absolute inset-x-8 h-0.5 bg-emerald-400 shadow-[0_0_12px_2px_rgba(52,211,153,0.75)] animate-scan-sweep pointer-events-none"
          />
        )}

        {/* Center Biometric Icon */}
        <div className="relative z-10 flex flex-col items-center gap-1.5">
          {isCompleted ? (
            <Check className="w-16 h-16 text-emerald-600 dark:text-emerald-400 stroke-[2.2]" aria-hidden="true" />
          ) : isBusy && !isScanning ? (
            <Loader2 className="w-14 h-14 text-white animate-spin" aria-hidden="true" />
          ) : (
            <Fingerprint
              className={`w-16 h-16 transition-colors duration-150 ${
                isScanning
                  ? 'text-emerald-400'
                  : 'text-white/95 group-hover:text-white'
              }`}
              strokeWidth={1.6}
              aria-hidden="true"
            />
          )}
          <span
            className={`text-xs font-semibold tracking-wide ${
              isCompleted ? 'text-emerald-800 dark:text-emerald-300' : 'text-white/90'
            }`}
          >
            {isCompleted
              ? 'مكتمل'
              : isScanning
                ? `${scanProgress}%`
                : isCheckIn
                  ? 'تسجيل حضور'
                  : 'تسجيل انصراف'}
          </span>
        </div>
      </button>

      {/* Primary Action Label & Guidance */}
      <div className="mt-4 text-center">
        <p className="text-base font-bold text-slate-900 dark:text-slate-100">{buttonTitle}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{actionSubtext}</p>
      </div>

      {/* Optional WebAuthn Device Biometric Integration */}
      {webAuthnAvailable && !isCompleted && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 w-full flex flex-wrap items-center justify-center gap-3 text-xs">
          {hasPasskeyRegistered ? (
            <button
              type="button"
              onClick={() => onToggleWebAuthn?.(!useWebAuthn)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                useWebAuthn
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {useWebAuthn ? 'بصمة الجهاز مفعّلة (WebAuthn)' : 'استخدام بصمة الجهاز (WebAuthn)'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRegisterPasskey}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>ربط بصمة هذا الجهاز (WebAuthn)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
