import { useMemo } from 'react';
import { encodeCode128B } from '../utils/barcodeGenerator';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  className?: string;
}

export function BarcodeSvg({ value, height = 46, className = '' }: BarcodeSvgProps) {
  const encoded = useMemo(() => encodeCode128B(value), [value]);

  return (
    <div className={`w-full flex flex-col items-center bg-white ${className}`}>
      <svg
        viewBox={`0 0 ${encoded.totalWidth} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`باركود ${encoded.value}`}
        className="w-full h-11 sm:h-12 block"
      >
        <rect x={0} y={0} width={encoded.totalWidth} height={height} fill="#ffffff" />
        {encoded.bars.map((bar, idx) => (
          <rect
            key={`${bar.x}-${idx}`}
            x={bar.x}
            y={0}
            width={bar.width}
            height={height}
            fill="#0f172a"
          />
        ))}
      </svg>
      <span
        dir="ltr"
        className="font-mono text-[10px] sm:text-[11px] tracking-[0.14em] text-slate-800 mt-1 select-all"
      >
        {encoded.value}
      </span>
    </div>
  );
}
