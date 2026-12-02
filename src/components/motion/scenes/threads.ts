import type { SceneFactory } from '../MotionCanvas';
import { ease, lerp, palette, smooth } from './util';

/** Two ink lines start apart, find each other and braid into one. */
export const threadsScene: SceneFactory = (canvas, env) => {
  const c = canvas.getContext('2d');
  if (!c) return null;
  let w = 0, h = 0, dpr = 1;
  return {
    resize(width, height, ratio) {
      w = width; h = height; dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    },
    draw(t) {
      const C = palette(env.isDark());
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = C.bg;
      c.fillRect(0, 0, w, h);
      const p = t % 11, reveal = ease(Math.min(p / 6.5, 1)) * 1.04, fade = p > 9.4 ? 1 - (p - 9.4) / 1.6 : 1;
      const y = (k: number, x: number) => {
        const u = x / w, conv = smooth(0.08, 0.52, u);
        const wob = Math.sin(u * 6.5 + t * 0.55 + k * 2) * h * 0.07 + Math.sin(u * 13 + t * 0.9 + k) * h * 0.025;
        const y0 = h * (0.5 - k * 0.3) + wob * (1 - conv);
        const amp = h * 0.075 * (1 - 0.45 * smooth(0.55, 1, u));
        return lerp(y0, h * 0.5 + k * amp * Math.sin(u * 24 - t * 1.1), conv);
      };
      const line = (k: number, col: string, width: number, alpha: number) => {
        c.beginPath();
        for (let x = -4; x <= reveal * w; x += 3) { const yy = y(k, x); if (x <= -4) c.moveTo(x, yy); else c.lineTo(x, yy); }
        c.strokeStyle = col; c.lineWidth = width; c.globalAlpha = alpha * fade; c.lineCap = 'round'; c.lineJoin = 'round';
        c.stroke();
      };
      line(1, C.ink, 10, 0.05);
      line(-1, C.accent, 10, 0.07);
      line(1, C.ink, 2.2, 0.9);
      line(-1, C.accent, 2.2, 0.95);
      if (reveal < 1.03) {
        const hx = reveal * w;
        c.globalAlpha = fade;
        c.fillStyle = C.ink; c.beginPath(); c.arc(hx, y(1, hx), 3.2, 0, Math.PI * 2); c.fill();
        c.fillStyle = C.accent; c.beginPath(); c.arc(hx, y(-1, hx), 3.2, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    },
  };
};
