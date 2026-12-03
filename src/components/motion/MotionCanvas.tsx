import React, { useEffect, useRef } from 'react';

/**
 * A decorative, code-drawn animation. Scenes draw into a canvas that fills the
 * parent box. The loop only runs while the canvas is on screen, and a single
 * still frame is drawn for visitors who prefer reduced motion.
 */
export interface MotionEnv {
  isDark(): boolean;
}

export interface MotionScene {
  resize(width: number, height: number, dpr: number): void;
  draw(time: number, live: boolean): void;
  dispose?(): void;
}

export type SceneFactory = (canvas: HTMLCanvasElement, env: MotionEnv) => MotionScene | null;

interface MotionCanvasProps {
  factory: SceneFactory;
  /** Time (seconds) of the still frame shown when motion is reduced. */
  staticTime?: number;
  maxDpr?: number;
  className?: string;
}

const env: MotionEnv = {
  isDark: () => {
    const theme = document.documentElement.dataset.theme;
    if (theme) return theme === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  },
};

export const MotionCanvas: React.FC<MotionCanvasProps> = ({
  factory,
  staticTime = 6,
  maxDpr = 1.5,
  className = '',
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let scene: MotionScene | null = null;
    try {
      scene = factory(canvas, env);
    } catch (error) {
      console.warn('[motion] scene unavailable', error);
      scene = null;
    }
    if (!scene) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    let clock = reduce ? staticTime : 0;
    let visible = false;
    let sized = false;
    let frame = 0;
    let last: number | null = null;

    const drawStill = () => {
      if (sized && scene) scene.draw(clock, false);
    };

    const loop = (ts: number) => {
      frame = 0;
      if (!visible || reduce || !scene) {
        last = null;
        return;
      }
      if (last !== null) clock += Math.min(0.05, (ts - last) / 1000);
      last = ts;
      scene.draw(clock, true);
      frame = requestAnimationFrame(loop);
    };

    const start = () => {
      if (!frame && !reduce) frame = requestAnimationFrame(loop);
    };

    const resizeObserver = new ResizeObserver(() => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (!w || !h || !scene) return;
      scene.resize(w, h, dpr);
      sized = true;
      drawStill();
    });
    resizeObserver.observe(wrap);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) start();
      },
      { rootMargin: '100px' }
    );
    intersectionObserver.observe(wrap);

    const themeObserver = new MutationObserver(drawStill);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      if (frame) cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      scene?.dispose?.();
    };
  }, [factory, staticTime, maxDpr]);

  return (
    <div ref={wrapRef} className={`relative w-full h-full ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
};
