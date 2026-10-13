import { useEffect, useMemo, useRef } from 'react';
import type { Game } from '../game/game';
import { FieldRenderer } from '../render/field';

/** The animated asteroid field. Its own RAF loop, independent of the sim loop. */
export function FieldCanvas({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const renderer = useMemo(() => new FieldRenderer(), []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let cssWidth = 0;
    let cssHeight = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssWidth = Math.max(1, rect.width);
      cssHeight = Math.max(1, rect.height);
      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.draw(ctx, game.state, cssWidth, cssHeight, now / 1000, dt);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [game, renderer]);

  return <canvas ref={ref} className="field-canvas" />;
}
