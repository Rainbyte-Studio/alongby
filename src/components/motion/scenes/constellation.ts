import type { SceneFactory } from '../MotionCanvas';
import { lerp, mulberry32, palette, smooth } from './util';

/** Many professionals, one brief: candidates connect, three remain, one joins. */
export const constellationScene: SceneFactory = (canvas, env) => {
  const c = canvas.getContext('2d');
  if (!c) return null;
  const r = mulberry32(7);
  const pts = Array.from({ length: 66 }, () => ({ x: 0.06 + r() * 0.88, y: 0.08 + r() * 0.84, f: 0.2 + r() * 0.4, ph: r() * 7, a: 0.006 + r() * 0.012 }));
  let w = 0, h = 0, dpr = 1, cycle = -1;
  let cand: number[] = [], chosen: number[] = [];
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
      const p = t % 13, cyc = Math.floor(t / 13), bx = w * 0.5, by = h * 0.5;
      if (cyc !== cycle) {
        cycle = cyc;
        const near = pts.map((q, i) => ({ i, d: Math.hypot((q.x - 0.5) * w, (q.y - 0.5) * h) })).filter((o) => o.d > Math.min(w, h) * 0.16).sort((a, b) => a.d - b.d);
        cand = near.slice(0, 12).map((o) => o.i);
        const pick = mulberry32(cyc + 3);
        chosen = cand.slice().sort(() => pick() - 0.5).slice(0, 3);
      }
      const g = smooth(0, 1.2, p) * (1 - smooth(11.6, 13, p));
      const P = pts.map((q) => ({ x: (q.x + Math.sin(t * q.f + q.ph) * q.a * 3) * w, y: (q.y + Math.cos(t * q.f * 0.8 + q.ph) * q.a * 3) * h }));
      const win = chosen[0], m = smooth(7.6, 10, p);
      if (m > 0) {
        const q = P[win], ang = Math.atan2(q.y - by, q.x - bx);
        P[win] = { x: lerp(q.x, bx + Math.cos(ang) * 16, m), y: lerp(q.y, by + Math.sin(ang) * 16, m) };
      }
      c.strokeStyle = C.ink;
      c.lineWidth = 0.6;
      const lim = Math.max(w, h) * 0.12;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const d = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);
        if (d < lim) {
          c.globalAlpha = 0.07 * (1 - d / lim) * g * (1 - 0.7 * smooth(5, 7, p));
          c.beginPath(); c.moveTo(P[i].x, P[i].y); c.lineTo(P[j].x, P[j].y); c.stroke();
        }
      }
      const fan = smooth(2.4, 5, p), narrow = smooth(5, 7, p), drop = smooth(7.6, 9, p);
      cand.forEach((i, k) => {
        const isChosen = chosen.includes(i), isWin = i === win;
        let a = fan * 0.28;
        if (!isChosen) a *= 1 - narrow; else a = lerp(a, 0.75, narrow);
        if (isChosen && !isWin) a *= 1 - drop;
        const len = smooth(k * 0.08, k * 0.08 + 0.6, fan);
        if (a <= 0.005 || len <= 0) return;
        const q = P[i];
        c.globalAlpha = a * g;
        c.strokeStyle = isChosen ? C.accent : C.ink;
        c.lineWidth = isChosen ? 1.4 : 0.8;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(lerp(bx, q.x, len), lerp(by, q.y, len)); c.stroke();
      });
      P.forEach((q, i) => {
        const isChosen = chosen.includes(i), isWin = i === win;
        let rad = 2, a = 0.55;
        if (isChosen) { rad = lerp(2, 4.2, narrow); a = lerp(0.55, 1, narrow); if (!isWin) { rad = lerp(rad, 2, drop); a = lerp(a, 0.25, drop); } }
        else a = lerp(0.55, 0.18, narrow);
        c.globalAlpha = a * g;
        c.fillStyle = isChosen ? C.accent : C.ink;
        c.beginPath(); c.arc(q.x, q.y, rad, 0, Math.PI * 2); c.fill();
      });
      const pulse = (t * 0.7) % 1;
      c.globalAlpha = g * 0.35 * (1 - pulse);
      c.strokeStyle = C.ink; c.lineWidth = 1;
      c.beginPath(); c.arc(bx, by, 6 + pulse * 26, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = g;
      c.fillStyle = C.ink;
      c.beginPath(); c.arc(bx, by, 5.5, 0, Math.PI * 2); c.fill();
      if (m > 0) { c.globalAlpha = g * m * 0.12; c.fillStyle = C.accent; c.beginPath(); c.arc(bx, by, 30, 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1;
    },
  };
};
