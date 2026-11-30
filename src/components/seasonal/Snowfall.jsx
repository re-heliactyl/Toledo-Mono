import { useEffect, useRef } from 'react';

// Light, non-interactive snowfall drawn on a single canvas.
// - pointer-events: none, so it never blocks clicks or text selection
// - flake count scales with the viewport and is capped
// - pauses while the tab is hidden; frame rate capped at ~30 fps
// - device pixel ratio capped to keep fill cost low on HiDPI screens

const MAX_FLAKES = 70;
const AREA_PER_FLAKE = 22000; // px² of viewport per flake
const FRAME_INTERVAL = 1000 / 30;

function createFlake(width, height, randomY) {
  const radius = 0.6 + Math.random() * 1.6;
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -radius * 2,
    radius,
    speed: 12 + radius * 14 + Math.random() * 10, // px per second
    drift: 6 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.18 + Math.random() * 0.4,
  };
}

export default function Snowfall() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;

    let width = 0;
    let height = 0;
    let flakes = [];
    let frameId = 0;
    let lastFrame = 0;
    let resizeTimer = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const target = Math.min(MAX_FLAKES, Math.round((width * height) / AREA_PER_FLAKE));
      if (flakes.length > target) flakes = flakes.slice(0, target);
      while (flakes.length < target) flakes.push(createFlake(width, height, true));
    };

    const draw = (now) => {
      frameId = requestAnimationFrame(draw);
      const elapsed = now - lastFrame;
      if (elapsed < FRAME_INTERVAL) return;
      const dt = Math.min(elapsed, 100) / 1000;
      lastFrame = now;

      context.clearRect(0, 0, width, height);
      context.fillStyle = '#ffffff';

      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        flake.phase += dt * 0.8;
        flake.y += flake.speed * dt;
        flake.x += Math.sin(flake.phase) * flake.drift * dt;

        if (flake.y - flake.radius > height) {
          flakes[i] = createFlake(width, height, false);
          continue;
        }
        if (flake.x < -4) flake.x = width + 4;
        else if (flake.x > width + 4) flake.x = -4;

        context.globalAlpha = flake.alpha;
        context.beginPath();
        context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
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
      resizeTimer = setTimeout(resize, 150);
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
