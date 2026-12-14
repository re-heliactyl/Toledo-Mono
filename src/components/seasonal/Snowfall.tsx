import { useEffect, useRef } from 'react';

// Light, non-interactive snowfall drawn on a single canvas.
// - real six-armed crystals, each shape rendered once into a small sprite;
//   every frame only blits and rotates those sprites (no path building)
// - pointer-events: none, so it never blocks clicks or text selection
// - flake count scales with the viewport and is capped
// - pauses while the tab is hidden; frame rate capped at ~30 fps
// - device pixel ratio capped to keep fill cost low on HiDPI screens

const MAX_FLAKES = 55;
const AREA_PER_FLAKE = 26000; // px² of viewport per flake
const FRAME_INTERVAL = 1000 / 30;
const SPRITE_SIZE = 32; // CSS px; flakes are drawn scaled down from this
const MIN_SIZE = 5;
const MAX_SIZE = 13;

// Branch layouts for the crystal variants: [position along arm, branch length], as fractions.
const VARIANTS: readonly (readonly [number, number][])[] = [
  [[0.45, 0.28], [0.7, 0.2]],
  [[0.35, 0.22], [0.6, 0.26], [0.82, 0.14]],
  [[0.55, 0.34]],
];

function createSprite(branches: readonly [number, number][], ratio: number) {
  const size = Math.ceil(SPRITE_SIZE * ratio);
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;
  const center = size / 2;
  const arm = center * 0.9;

  ctx.translate(center, center);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, size / 16);

  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -arm);
    for (const [position, length] of branches) {
      const y = -arm * position;
      const reach = arm * length;
      ctx.moveTo(0, y);
      ctx.lineTo(-reach * 0.7, y - reach * 0.7);
      ctx.moveTo(0, y);
      ctx.lineTo(reach * 0.7, y - reach * 0.7);
    }
    ctx.stroke();
  }

  return sprite;
}

function createFlake(width: number, height: number, randomY: boolean, spriteCount: number) {
  const size = MIN_SIZE + Math.random() * (MAX_SIZE - MIN_SIZE);
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -size,
    size,
    sprite: Math.floor(Math.random() * spriteCount),
    speed: 10 + size * 2.4 + Math.random() * 10, // px per second; bigger falls faster
    drift: 6 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
    angle: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.9, // rad per second
    alpha: 0.25 + Math.random() * 0.4,
  };
}

export default function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;

    let width = 0;
    let height = 0;
    let ratio = 1;
    let sprites: HTMLCanvasElement[] = [];
    let flakes: ReturnType<typeof createFlake>[] = [];
    let frameId = 0;
    let lastFrame = 0;
    let resizeTimer = 0;

    const resize = () => {
      const nextRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      if (nextRatio !== ratio || sprites.length === 0) {
        ratio = nextRatio;
        sprites = VARIANTS.map((branches) => createSprite(branches, ratio));
      }
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);

      const target = Math.min(MAX_FLAKES, Math.round((width * height) / AREA_PER_FLAKE));
      if (flakes.length > target) flakes = flakes.slice(0, target);
      while (flakes.length < target) flakes.push(createFlake(width, height, true, sprites.length));
    };

    const draw = (now: number) => {
      frameId = requestAnimationFrame(draw);
      const elapsed = now - lastFrame;
      if (elapsed < FRAME_INTERVAL) return;
      const dt = Math.min(elapsed, 100) / 1000;
      lastFrame = now;

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        flake.phase += dt * 0.8;
        flake.angle += flake.spin * dt;
        flake.y += flake.speed * dt;
        flake.x += Math.sin(flake.phase) * flake.drift * dt;

        if (flake.y - flake.size > height) {
          flakes[i] = createFlake(width, height, false, sprites.length);
          continue;
        }
        if (flake.x < -flake.size) flake.x = width + flake.size;
        else if (flake.x > width + flake.size) flake.x = -flake.size;

        const cos = Math.cos(flake.angle) * ratio;
        const sin = Math.sin(flake.angle) * ratio;
        const half = flake.size / 2;
        context.globalAlpha = flake.alpha;
        context.setTransform(cos, sin, -sin, cos, flake.x * ratio, flake.y * ratio);
        context.drawImage(sprites[flake.sprite], -half, -half, flake.size, flake.size);
      }

      context.globalAlpha = 1;
      context.setTransform(1, 0, 0, 1, 0, 0);
    };

    const start = () => {
      if (!frameId) {
        lastFrame = performance.now();
        frameId = requestAnimationFrame(draw);
      }
    };

    const stop = () => {
      cancelAnimationFrame(frameId);
      frameId = 0;
    };

    const onVisibility = () => (document.hidden ? stop() : start());
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 150);
    };

    resize();
    start();
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full"
    />
  );
}
