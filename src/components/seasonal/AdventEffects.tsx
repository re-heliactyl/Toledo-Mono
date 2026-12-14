import { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

// Small festive effects for the advent calendar page. Everything respects
// `prefers-reduced-motion` and stays decorative (aria-hidden).

const CONFETTI_COLORS = ['#f87171', '#4ade80', '#facc15', '#7dd3fc', '#ffffff'];

// Deterministic pseudo-random so renders stay stable.
function seeded(index: number, salt: number) {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** A few slow snowflakes drifting inside a relatively positioned container. */
export function CardSnow({ count = 18 }: { count?: number }) {
  const reduce = useReducedMotion();
  const flakes = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: seeded(i, 1) * 100,
    size: 2 + seeded(i, 2) * 3,
    duration: 9 + seeded(i, 3) * 9,
    delay: -seeded(i, 4) * 18,
    drift: (seeded(i, 5) - 0.5) * 40,
    opacity: 0.15 + seeded(i, 6) * 0.35,
  })), [count]);

  if (reduce) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {flakes.map((f, i) => (
        <motion.span
          key={i}
          className="absolute top-0 rounded-full bg-white"
          style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.opacity }}
          initial={{ y: -10, x: 0 }}
          animate={{ y: '110%', x: [0, f.drift, 0] }}
          transition={{ duration: f.duration, delay: f.delay, repeat: Infinity, ease: 'linear' }}
        />
      ))}
    </div>
  );
}

/** Twinkling star sparkles around today's box. */
export function Sparkles() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const spots = [
    { top: '8%', left: '78%', delay: 0 },
    { top: '70%', left: '12%', delay: 0.7 },
    { top: '22%', left: '18%', delay: 1.3 },
    { top: '80%', left: '82%', delay: 1.9 },
  ];
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {spots.map((s, i) => (
        <motion.svg
          key={i}
          viewBox="0 0 10 10"
          className="absolute h-2 w-2 text-amber-200"
          style={{ top: s.top, left: s.left }}
          animate={{ scale: [0, 1, 0], rotate: [0, 90, 180], opacity: [0, 1, 0] }}
          transition={{ duration: 1.6, delay: s.delay, repeat: Infinity, repeatDelay: 1, ease: 'easeInOut' }}
        >
          <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" fill="currentColor" />
        </motion.svg>
      ))}
    </span>
  );
}

/** One-shot confetti burst from the centre of its container. */
export function ConfettiBurst({ fire, pieces = 36 }: { fire: boolean; pieces?: number }) {
  const reduce = useReducedMotion();
  const bits = useMemo(() => Array.from({ length: pieces }, (_, i) => {
    const angle = seeded(i, 7) * Math.PI * 2;
    const distance = 70 + seeded(i, 8) * 110;
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance - 40,
      rotate: seeded(i, 9) * 540 - 270,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      w: 4 + seeded(i, 10) * 4,
      h: 6 + seeded(i, 11) * 6,
      delay: seeded(i, 12) * 0.1,
    };
  }), [pieces]);

  if (reduce) return null;

  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2">
      <AnimatePresence>
        {fire && bits.map((b, i) => (
          <motion.span
            key={i}
            className="absolute rounded-[1px]"
            style={{ width: b.w, height: b.h, backgroundColor: b.color }}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.6 }}
            animate={{ x: b.x, y: [0, b.y, b.y + 90], rotate: b.rotate, opacity: [1, 1, 0], scale: 1 }}
            transition={{ duration: 1.4, delay: b.delay, ease: [0.2, 0.7, 0.4, 1], times: [0, 0.55, 1] }}
          />
        ))}
      </AnimatePresence>
    </span>
  );
}

/** Countdown text whose characters slide in when they change. */
export function RollingText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={`inline-flex overflow-hidden tabular-nums ${className}`}>
      {text.split('').map((char, i) => (
        <span key={i} className="relative inline-block">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={char}
              className="inline-block"
              initial={{ y: '-100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}
