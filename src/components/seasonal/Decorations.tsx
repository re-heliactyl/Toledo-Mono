import { Snowflake } from 'lucide-react';
import { useSeasonal } from '@/hooks/useSeasonal';

// Subtle festive touches that sit on top of existing layout chrome without
// taking space: a thin string of lights and a snowflake mark next to the brand.

const SAGS = 3;
const BULBS_PER_SAG = 5;
const BULB_COLORS = [
  'rgb(248 113 113 / 0.85)', // red
  'rgb(250 204 21 / 0.8)', // gold
  'rgb(74 222 128 / 0.75)', // green
  'rgb(125 211 252 / 0.8)', // ice blue
];

// Points on a garland of SAGS arcs, as percentages of width and pixel offsets.
const BULBS = Array.from({ length: SAGS * BULBS_PER_SAG }, (_, index) => {
  const sag = Math.floor(index / BULBS_PER_SAG);
  const t = ((index % BULBS_PER_SAG) + 0.5) / BULBS_PER_SAG;
  return {
    left: ((sag + t) / SAGS) * 100,
    top: 2 + Math.sin(Math.PI * t) * 7,
    color: BULB_COLORS[index % BULB_COLORS.length],
    delay: `${(index * 0.37) % 2.4}s`,
  };
});

const WIRE_PATH = Array.from({ length: SAGS }, (_, sag) => {
  const start = (sag / SAGS) * 100;
  const end = ((sag + 1) / SAGS) * 100;
  return `${sag === 0 ? `M${start},2` : ''} Q${(start + end) / 2},16 ${end},2`;
}).join(' ');

export function Garland({ className = '' }: { className?: string }) {
  const { active } = useSeasonal();
  if (!active) return null;

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-4 ${className}`}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 16" preserveAspectRatio="none">
        <path d={WIRE_PATH} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {BULBS.map((bulb) => (
        <span
          key={`${bulb.left}-${bulb.top}`}
          className="seasonal-bulb absolute h-1.5 w-1.5 -translate-x-1/2 rounded-full"
          style={{
            left: `${bulb.left}%`,
            top: `${bulb.top}px`,
            backgroundColor: bulb.color,
            boxShadow: `0 0 4px ${bulb.color}`,
            animationDelay: bulb.delay,
          }}
        />
      ))}
    </div>
  );
}

export function BrandSnowflake() {
  const { active } = useSeasonal();
  if (!active) return null;
  return <Snowflake aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-white/35" />;
}

export function SeasonalToggle({ className = '' }: { className?: string }) {
  const { available, active, toggle } = useSeasonal();
  if (!available) return null;

  const label = active ? 'Hide festive effects' : 'Show festive effects';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition active:scale-95 ${active ? 'text-white/70 hover:text-white' : 'text-white/30 hover:text-white/60'} hover:bg-white/5 ${className}`}
    >
      <Snowflake className="h-4 w-4" />
    </button>
  );
}
