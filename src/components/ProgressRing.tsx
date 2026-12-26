import { toDevanagariDigits } from '../utils/marathi';

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  hidden?: boolean;
}

export function ProgressRing({
  percent,
  size = 96,
  strokeWidth = 9,
  hidden = false,
}: ProgressRingProps) {
  const safePercent = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (safePercent / 100) * circumference;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`आजची वसुली पूर्णता ${hidden ? 'लपवली आहे' : `${safePercent} टक्के`}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.22)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={hidden ? circumference : dashOffset}
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="text-xl font-bold leading-none num-tabular tracking-tight">
          {hidden ? '••%' : `${toDevanagariDigits(safePercent)}%`}
        </span>
        <span className="text-[11px] font-medium text-white/80 mt-1">
          पूर्ण
        </span>
      </div>
    </div>
  );
}
