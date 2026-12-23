import { useEffect, useRef, useState } from 'react';
import { Check, Fingerprint } from 'lucide-react';

interface InScreenFingerprintPadProps {
  title?: string;
  subtitle?: string;
  disabled?: boolean;
  onBeforeScan?: () => boolean;
  onVerified: () => void;
}

export function InScreenFingerprintPad({
  title = 'مستشعر بصمة الشاشة',
  subtitle = 'ضع إصبعك واضغط مطولًا على أيقونة البصمة في الشاشة للتحقق والدخول',
  disabled = false,
  onBeforeScan,
  onVerified,
}: InScreenFingerprintPadProps) {
  const [scanProgress, setScanProgress] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'verified' | 'incomplete'>('idle');
  const intervalRef = useRef<number | null>(null);
  const verifiedTimeoutRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const stopScanInterval = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopScanInterval();
      if (verifiedTimeoutRef.current !== null) {
        window.clearTimeout(verifiedTimeoutRef.current);
      }
    };
  }, []);

  const startHoldScan = () => {
    if (disabled || phase === 'verified' || phase === 'scanning') return;
    if (onBeforeScan && !onBeforeScan()) {
      return;
    }

    stopScanInterval();
    completedRef.current = false;
    setPhase('scanning');
    setScanProgress(8);

    try {
      navigator.vibrate?.(18);
    } catch {
      // Ignore vibration errors
    }

    const startedAt = performance.now();
    const durationMs = 850;

    intervalRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setScanProgress(pct);

      if (pct >= 100 && !completedRef.current) {
        completedRef.current = true;
        stopScanInterval();
        setPhase('verified');
        try {
          navigator.vibrate?.([25, 35, 45]);
        } catch {
          // Ignore vibration errors
        }
        verifiedTimeoutRef.current = window.setTimeout(() => {
          onVerified();
        }, 260);
      }
    }, 25);
  };

  const cancelHoldScan = () => {
    if (completedRef.current || phase !== 'scanning') return;
    stopScanInterval();
    setScanProgress(0);
    setPhase('incomplete');
  };

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scanProgress / 100) * circumference;

  return (
    <div className="flex flex-col items-center text-center p-5 rounded-2xl bg-slate-950 text-white border border-slate-800 shadow-inner select-none">
      <div className="space-y-1 mb-4">
        <p className="font-display text-sm font-bold text-teal-300">{title}</p>
        <p className="text-xs text-slate-300 leading-relaxed max-w-xs">{subtitle}</p>
      </div>

      {/* Optical In-Display Fingerprint Sensor Ring */}
      <button
        type="button"
        disabled={disabled || phase === 'verified'}
        onPointerDown={(e) => {
          e.preventDefault();
          startHoldScan();
        }}
        onPointerUp={cancelHoldScan}
        onPointerLeave={cancelHoldScan}
        onPointerCancel={cancelHoldScan}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
            e.preventDefault();
            startHoldScan();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            cancelHoldScan();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={title}
        className={`relative w-36 h-36 rounded-full flex items-center justify-center touch-none select-none transition-transform duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-400/40 ${
          disabled
            ? 'bg-slate-900 border border-slate-800 opacity-50 cursor-not-allowed'
            : phase === 'verified'
              ? 'bg-teal-600/25 border border-teal-400 scale-100 cursor-default shadow-[0_0_32px_rgba(20,184,166,0.45)]'
              : phase === 'scanning'
                ? 'bg-teal-500/15 border border-teal-400/70 scale-95 cursor-pointer shadow-[0_0_36px_rgba(45,212,191,0.4)]'
                : 'bg-slate-900 hover:bg-slate-800/90 border border-teal-500/40 cursor-pointer shadow-[0_0_20px_rgba(20,184,166,0.18)]'
        }`}
      >
        {/* Radial Progress Ring */}
        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 132 132"
          aria-hidden="true"
        >
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="4"
          />
          {(phase === 'scanning' || phase === 'verified') && (
            <circle
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke={phase === 'verified' ? '#5eead4' : '#2dd4bf'}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-75"
            />
          )}
        </svg>

        {/* Optical Laser Sweep Line */}
        {phase === 'scanning' && (
          <div
            aria-hidden="true"
            className="absolute inset-x-7 h-0.5 bg-teal-300 shadow-[0_0_12px_2px_rgba(45,212,191,0.9)] animate-scan-sweep pointer-events-none"
          />
        )}

        <div className="relative z-10 flex flex-col items-center gap-1">
          {phase === 'verified' ? (
            <Check className="w-14 h-14 text-teal-300 stroke-[2.5]" aria-hidden="true" />
          ) : (
            <Fingerprint
              className={`w-14 h-14 transition-colors duration-150 ${
                phase === 'scanning' ? 'text-teal-300' : 'text-teal-400/95'
              }`}
              strokeWidth={1.6}
              aria-hidden="true"
            />
          )}
          <span className="text-[11px] font-mono tabular-nums text-teal-200 font-semibold">
            {phase === 'verified'
              ? 'تم التحقق'
              : phase === 'scanning'
                ? `${scanProgress}%`
                : 'اضغط مطولًا'}
          </span>
        </div>
      </button>

      <p
        aria-live="polite"
        className={`mt-3 text-xs font-medium min-h-[18px] ${
          phase === 'verified'
            ? 'text-teal-300'
            : phase === 'incomplete'
              ? 'text-amber-300'
              : 'text-slate-400'
        }`}
      >
        {phase === 'verified'
          ? 'تمت مطابقة بصمة الشاشة بنجاح...'
          : phase === 'scanning'
            ? 'جاري مسح البصمة على الشاشة...'
            : phase === 'incomplete'
              ? 'استمر بالضغط على البصمة في الشاشة حتى يكتمل المسح 100%'
              : 'بصمة لمس مباشر على الشاشة (بدون بصمة الجنب)'}
      </p>
    </div>
  );
}
