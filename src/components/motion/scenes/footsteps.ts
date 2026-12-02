import type { SceneFactory } from '../MotionCanvas';
import { ease, lerp, mulberry32 } from './util';

/**
 * Footsteps seen from below a frosted glass floor. Several people cross in
 * different directions; now and then two of them meet and continue together.
 * Only what touches the glass is sharp: heel strike, roll, toe-off.
 */

type Pt = [number, number];
interface Track { pts: Pt[]; cum: number[]; len: number }
interface Foot { stance: boolean }
interface Walker {
  tr: Track; t0: number; speed: number; step: number; width: number; size: number;
  phase: number; feet: [Foot, Foot]; pair?: boolean;
}
interface Print { x: number; y: number; r: number; m: boolean; size: number; t0: number }

const FORE = 'M-4,-56 C12,-57 24,-44 25,-24 C26,-10 20,0 16,6 L-13,6 C-15,-4 -22,-14 -21,-30 C-20,-46 -14,-55 -4,-56Z';
const HEEL = 'M13,16 C11,30 14,44 6,53 C0,59 -12,58 -15,48 C-18,38 -12,26 -13,16Z';
const ARCH = 'M16,4 C14,10 13,14 13,18 L-13,18 C-13,12 -13,8 -13,4Z';
const SOLE = 'M-4,-56 C12,-57 24,-44 25,-24 C26,-8 18,4 14,18 C11,30 14,44 6,53 C0,59 -12,58 -15,48 C-18,38 -12,26 -13,12 C-14,-2 -22,-14 -21,-30 C-20,-46 -14,-55 -4,-56Z';
const STANCE = 1.25;
const OFF = 20000;

function cubic(p: Pt[], t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
    u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1],
  ];
}

function track(segments: Pt[][]): Track {
  const pts: Pt[] = [];
  segments.forEach((seg, k) => {
    for (let i = k === 0 ? 0 : 1; i <= 160; i++) pts.push(cubic(seg, i / 160));
  });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, len: cum[cum.length - 1] };
}

function at(tr: Track, s: number) {
  const { pts, cum } = tr;
  let i: number;
  if (s <= 0) i = 1;
  else if (s >= tr.len) i = pts.length - 1;
  else {
    let lo = 1, hi = pts.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    i = lo;
  }
  const a = pts[i - 1], b = pts[i], seg = cum[i] - cum[i - 1] || 1;
  const hx = (b[0] - a[0]) / seg, hy = (b[1] - a[1]) / seg, f = s - cum[i - 1];
  return { x: a[0] + hx * f, y: a[1] + hy * f, hx, hy };
}

export const footstepsScene: SceneFactory = (canvas, env) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const fore = new Path2D(FORE), heel = new Path2D(HEEL), arch = new Path2D(ARCH), sole = new Path2D(SOLE);
  const tread = new Path2D();
  for (let y = -52; y < 56; y += 6.5) { tread.moveTo(-24, y); tread.bezierCurveTo(-10, y - 3, 10, y + 3, 26, y); }

  const grain = document.createElement('canvas');
  grain.width = grain.height = 192;
  {
    const g = grain.getContext('2d')!;
    const d = g.createImageData(192, 192);
    const r = mulberry32(5);
    for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  let grainPattern: CanvasPattern | null = null;

  let K = 1, LW = 1000, LH = 1000, W = 0, H = 0;
  let walkers: Walker[] = [];
  let prints: Print[] = [];
  let rand = mulberry32(42);
  let lastT = 0;

  const edgePoint = (angle: number, margin: number): Pt => {
    const cx = LW / 2, cy = LH / 2, R = Math.hypot(LW, LH) / 2 + margin;
    return [cx + Math.cos(angle) * R, cy + Math.sin(angle) * R];
  };

  function randomWalker(t: number, preRoll: boolean): Walker {
    const a0 = rand() * Math.PI * 2;
    const a1 = a0 + Math.PI + (rand() - 0.5) * 1.6;
    const start = edgePoint(a0, 90), end = edgePoint(a1, 90);
    const r1: Pt = [LW * (0.25 + rand() * 0.5), LH * (0.25 + rand() * 0.5)];
    const r2: Pt = [LW * (0.25 + rand() * 0.5), LH * (0.25 + rand() * 0.5)];
    const tr = track([[start, [lerp(start[0], r1[0], 0.55), lerp(start[1], r1[1], 0.55)], [lerp(end[0], r2[0], 0.55), lerp(end[1], r2[1], 0.55)], end]]);
    const speed = 105 + rand() * 60;
    const step = 118 + rand() * 34;
    const w: Walker = {
      tr, speed, step, width: 21 + rand() * 6, size: 0.74 + rand() * 0.2, phase: rand() < 0.5 ? 0 : 1,
      t0: t + (preRoll ? -((0.28 + rand() * 0.44) * tr.len) / speed : 0.4 + rand() * 2.2), feet: [{ stance: true }, { stance: true }],
    };
    return w;
  }

  function pairWalkers(t: number): Walker[] {
    const out = rand() * Math.PI * 2;
    const dir: Pt = [Math.cos(out), Math.sin(out)];
    const perp: Pt = [-dir[1], dir[0]];
    const M: Pt = [LW * (0.42 + rand() * 0.16), LH * (0.4 + rand() * 0.2)];
    const spread = 0.7 + rand() * 0.5;
    const res: Walker[] = [];
    const legs = [1, -1].map((side) => {
      const back = out + Math.PI + side * spread;
      const start = edgePoint(back, 100);
      const meet: Pt = [M[0] + perp[0] * side * 46, M[1] + perp[1] * side * 46];
      const exitDist = Math.hypot(LW, LH);
      const seg1: Pt[] = [start, [lerp(start[0], meet[0], 0.4), lerp(start[1], meet[1], 0.4)], [meet[0] - dir[0] * 160, meet[1] - dir[1] * 160], meet];
      const seg2: Pt[] = [meet, [meet[0] + dir[0] * 200, meet[1] + dir[1] * 200], [meet[0] + dir[0] * exitDist * 0.7, meet[1] + dir[1] * exitDist * 0.7], [meet[0] + dir[0] * exitDist, meet[1] + dir[1] * exitDist]];
      return { tr: track([seg1, seg2]), firstLen: track([seg1]).len, side };
    });
    const speed = 128, step = 136;
    const longest = Math.max(legs[0].firstLen, legs[1].firstLen);
    legs.forEach((leg) => {
      res.push({
        tr: leg.tr, speed, step, width: 24, size: leg.side > 0 ? 0.92 : 0.84, phase: leg.side > 0 ? 0 : 1, pair: true,
        // Both arrive at the meeting point at the same moment and stay in step.
        t0: t + 1.5 + (longest - leg.firstLen) / speed, feet: [{ stance: true }, { stance: true }],
      });
    });
    return res;
  }

  function populate(t: number) {
    rand = mulberry32(42);
    walkers = [];
    const crowd = LW * LH > 700000 ? 7 : 6;
    for (let i = 0; i < crowd; i++) walkers.push(randomWalker(t, true));
    walkers.push(...pairWalkers(t - 6));
    prints = [];
  }

  function pose(w: Walker, s: number, side: number) {
    const q = at(w.tr, s);
    return { x: q.x + q.hy * side * w.width, y: q.y - q.hx * side * w.width, r: Math.atan2(q.hy, q.hx) + Math.PI / 2 };
  }

  function drawPart(path: Path2D, P: { x: number; y: number; r: number }, mirror: boolean, size: number, lift: number, dark: boolean, withTread: boolean) {
    const sc = size * (1 - lift * 0.1);
    const blur = (0.5 + lift * 20) * K;
    const alpha = 0.97 - lift * 0.6;
    const col = dark
      ? `rgb(${lerp(6, 24, lift) | 0},${lerp(5, 22, lift) | 0},${lerp(5, 20, lift) | 0})`
      : `rgb(${lerp(18, 70, lift) | 0},${lerp(16, 64, lift) | 0},${lerp(14, 57, lift) | 0})`;
    const cs = Math.cos(P.r), sn = Math.sin(P.r), a = K * sc * (mirror ? -1 : 1);
    ctx!.save();
    ctx!.globalAlpha = alpha;
    if (blur < 1.2) {
      ctx!.setTransform(a * cs, a * sn, -K * sc * sn, K * sc * cs, P.x * K, P.y * K);
      ctx!.fillStyle = col;
      ctx!.fill(path);
      if (withTread) {
        ctx!.clip(path);
        ctx!.strokeStyle = dark ? 'rgba(120,112,100,.4)' : 'rgba(214,206,194,.42)';
        ctx!.lineWidth = 1.2;
        ctx!.stroke(tread);
      }
    } else {
      ctx!.setTransform(a * cs, a * sn, -K * sc * sn, K * sc * cs, P.x * K - OFF, P.y * K);
      ctx!.shadowColor = col;
      ctx!.shadowBlur = blur;
      ctx!.shadowOffsetX = OFF;
      ctx!.fillStyle = '#000';
      ctx!.fill(path);
    }
    ctx!.restore();
  }

  function haze(x: number, y: number, rx: number, ry: number, blur: number, alpha: number, col: string) {
    ctx!.save();
    ctx!.globalAlpha = alpha;
    ctx!.setTransform(1, 0, 0, 1, -OFF, 0);
    ctx!.shadowColor = col;
    ctx!.shadowBlur = blur;
    ctx!.shadowOffsetX = OFF;
    ctx!.fillStyle = '#000';
    ctx!.beginPath();
    ctx!.ellipse(x * K, y * K, rx * K, ry * K, 0, 0, Math.PI * 2);
    ctx!.fill();
    ctx!.restore();
  }

  return {
    resize(w, h, dpr) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      W = canvas.width; H = canvas.height;
      K = W / 1000; LW = 1000; LH = H / K;
      grainPattern = ctx.createPattern(grain, 'repeat');
      populate(lastT);
    },
    draw(t, live) {
      const dark = env.isDark();
      if (!live || t < lastT - 1) populate(t);
      lastT = t;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
      bg.addColorStop(0, dark ? '#46413c' : '#f6f2ec');
      bg.addColorStop(1, dark ? '#171513' : '#cbc2b5');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Replace walkers that have left the glass.
      walkers = walkers.flatMap((w) => {
        const s = (t - w.t0) * w.speed - w.step;
        if (s <= w.tr.len + 2.5 * w.step) return [w];
        if (w.pair) return [];
        return [randomWalker(t, false)];
      });
      if (!walkers.some((w) => w.pair)) walkers.push(...pairWalkers(t));

      const legCol = dark ? '#000' : '#2a241c';
      for (const w of walkers) {
        const s = (t - w.t0) * w.speed - w.step;
        if (s < -w.step) continue;
        const c = at(w.tr, s);
        haze(c.x, c.y, 70 * w.size, 52 * w.size, 40 * K, 0.17, legCol);
      }

      prints = prints.filter((p) => t - p.t0 < 3 && t >= p.t0);
      for (const p of prints) {
        const a = (t - p.t0) / 3, cs = Math.cos(p.r), sn = Math.sin(p.r), sc = p.size * K, m = p.m ? -1 : 1;
        ctx.save();
        ctx.globalAlpha = 0.1 * (1 - a);
        ctx.setTransform(sc * cs * m, sc * sn * m, -sc * sn, sc * cs, p.x * K - OFF, p.y * K);
        ctx.shadowColor = dark ? '#000' : '#3a3229';
        ctx.shadowBlur = 3 * K;
        ctx.shadowOffsetX = OFF;
        ctx.fill(sole);
        ctx.restore();
      }

      for (const w of walkers) {
        const s = (t - w.t0) * w.speed - w.step;
        if (s < -w.step) continue;
        const u = s / w.step + w.phase;
        w.feet.forEach((f, i) => {
          const v = u - i, m = Math.floor(v / 2), r = v - 2 * m, side = i === 0 ? 1 : -1, mirror = i === 1;
          const toS = (vp: number) => (vp + i - w.phase) * w.step;
          let P: { x: number; y: number; r: number };
          let liftHeel: number, liftFore: number;
          if (r < STANCE) {
            const q = r / STANCE;
            P = pose(w, toS(2 * m + 1), side);
            liftHeel = q < 0.6 ? 0 : ease((q - 0.6) / 0.4) * 0.9;
            liftFore = q < 0.22 ? (1 - q / 0.22) * 0.45 : 0;
            f.stance = true;
          } else {
            const q = (r - STANCE) / (2 - STANCE), e = ease(q);
            const A = pose(w, toS(2 * m + 1), side), B = pose(w, toS(2 * m + 3), side);
            if (f.stance && live) prints.push({ x: A.x, y: A.y, r: A.r, m: mirror, size: w.size, t0: t });
            f.stance = false;
            let dr = B.r - A.r;
            if (dr > Math.PI) dr -= Math.PI * 2;
            if (dr < -Math.PI) dr += Math.PI * 2;
            P = { x: lerp(A.x, B.x, e), y: lerp(A.y, B.y, e), r: A.r + dr * e };
            const h = Math.sin(Math.PI * q);
            liftHeel = Math.max(h, 0.9 * (1 - q / 0.35));
            liftFore = Math.max(h, q > 0.75 ? (0.45 * (q - 0.75)) / 0.25 : 0);
          }
          drawPart(arch, P, mirror, w.size, Math.min(1, Math.max(liftHeel, liftFore) + 0.3), dark, false);
          drawPart(heel, P, mirror, w.size, liftHeel, dark, true);
          drawPart(fore, P, mirror, w.size, liftFore, dark, true);
        });
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const hz = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.6);
      hz.addColorStop(0, dark ? 'rgba(255,240,220,.06)' : 'rgba(255,253,248,.2)');
      hz.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, 0, W, H);
      if (grainPattern) {
        ctx.save();
        ctx.globalAlpha = dark ? 0.06 : 0.075;
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = grainPattern;
        ctx.translate(((t * 37) % 192) | 0, ((t * 53) % 192) | 0);
        ctx.fillRect(-192, -192, W + 384, H + 384);
        ctx.restore();
      }
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.16)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    },
  };
};
