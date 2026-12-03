import type { SceneFactory } from '../MotionCanvas';
import { createQuadProgram, ease, lerp } from './util';

/** Two people meet behind reeded glass, shake hands and leave together. */
const FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;
uniform sampler2D S;uniform vec2 res;uniform float fw;uniform float dark;
void main(){vec2 fc=gl_FragCoord.xy;float idx=floor(fc.x/fw);float u=fract(fc.x/fw)*2.-1.;
float sl=u/sqrt(max(1.-.82*u*u,.04));float cx=(idx+.5)*fw;float sx=cx-sl*fw*1.3;
vec3 col=vec3(0);float ws=0.;
for(int i=-7;i<=7;i++){float fi=float(i);float w=exp(-fi*fi/20.);vec2 p=vec2(sx+fi*5.5,fc.y);vec2 ca=vec2(sl*1.4,0.);
col.r+=texture(S,(p+ca)/res).r*w;col.g+=texture(S,p/res).g*w;col.b+=texture(S,(p-ca)/res).b*w;ws+=w;}
col/=ws;
float hi=pow(max(0.,1.-abs(u+.4)*3.),3.)*mix(.15,.07,dark);
float hi2=pow(max(0.,1.-abs(u-.72)*7.),2.)*.06;
float groove=smoothstep(.8,1.,abs(u));
col*=1.-groove*.16;col+=hi+hi2;
col=mix(col,mix(vec3(.96,.94,.91),vec3(.18,.17,.16),dark),pow(abs(u),5.)*.08);
col+=(fc.y/res.y-.5)*.035;
o=vec4(col,1);}`;

interface Look { coat: string; coatL: string; coatD: string; leg: string; legL: string; skin: string; skinL: string; hair: string }
const PA: Look = { coat: '#2c2b2e', coatL: '#4a4850', coatD: '#232225', leg: '#1f1e21', legL: '#38363c', skin: '#7a5a45', skinL: '#a07a5f', hair: '#1b1714' };
const PB: Look = { coat: '#7d6550', coatL: '#a88b70', coatD: '#664f3d', leg: '#2a2623', legL: '#46403a', skin: '#8b6650', skinL: '#b48a6e', hair: '#3a2a20' };

export const flutedScene: SceneFactory = (canvas, env) => {
  const prog = createQuadProgram(canvas, FS);
  if (!prog) return null;
  const { gl, uniforms: U } = prog;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const back = document.createElement('canvas');
  const b = back.getContext('2d')!;

  const limb = (x: number, y: number, len: number, ang: number, wd: number) => {
    b.save(); b.translate(x, y); b.rotate(ang); b.beginPath(); b.roundRect(-wd / 2, -wd / 2, wd, len + wd, wd / 2); b.fill(); b.restore();
  };
  const person = (x: number, face: number, ph: number, walk: number, shake: number, L: Look) => {
    const fy = 0.9, hipY = fy - 0.4, shY = fy - 0.64;
    const sw = Math.sin(ph) * 0.36 * walk, aw = Math.sin(ph) * 0.3 * walk, bob = Math.abs(Math.sin(ph)) * 0.008 * walk;
    const grad = (c1: string, c2: string) => { const g = b.createLinearGradient(x - 0.09, 0, x + 0.09, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
    b.fillStyle = grad(L.legL, L.leg); limb(x - 0.012 * face, hipY - bob, 0.38, -sw, 0.055);
    b.fillStyle = grad(L.coatL, L.coatD); limb(x - 0.05 * face, shY - bob + 0.01, 0.27, aw, 0.04);
    b.fillStyle = grad(L.legL, L.leg); limb(x + 0.012 * face, hipY - bob, 0.38, sw, 0.055);
    b.fillStyle = grad(L.coatL, L.coat); b.beginPath(); b.roundRect(x - 0.072, shY - bob, 0.144, 0.32, [0.05, 0.05, 0.02, 0.02]); b.fill();
    const front = shake > 0 ? lerp(-aw, -face * 1.15, shake) : -aw;
    b.fillStyle = grad(L.coatL, L.coatD); limb(x + 0.055 * face, shY - bob + 0.01, 0.27, front, 0.04);
    b.fillStyle = grad(L.skinL, L.skin); b.beginPath(); b.ellipse(x, shY - bob - 0.075, 0.042, 0.05, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = L.hair; b.beginPath(); b.ellipse(x - 0.004 * face, shY - bob - 0.1, 0.044, 0.03, 0, Math.PI, Math.PI * 2); b.fill();
  };
  const soft = (H: number, color: string, blur: number, shape: () => void) => {
    b.save(); b.shadowColor = color; b.shadowBlur = blur; b.shadowOffsetX = 10000; b.translate(-10000 / H, 0); b.beginPath(); shape(); b.fill(); b.restore();
  };

  return {
    resize(w, h, dpr) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      back.width = Math.max(2, Math.round(canvas.width / 2));
      back.height = Math.max(2, Math.round(canvas.height / 2));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(t) {
      const W = back.width, H = back.height, A = W / H, dark = env.isDark();
      b.setTransform(H, 0, 0, H, 0, 0);
      const wall = b.createLinearGradient(0, 0, A, 0);
      wall.addColorStop(0, dark ? '#4c463f' : '#f1ebe2');
      wall.addColorStop(1, dark ? '#1d1b19' : '#c9bfb1');
      b.fillStyle = wall; b.fillRect(0, 0, A, 1);
      soft(H, dark ? 'rgba(255,236,205,.18)' : 'rgba(255,250,240,.85)', H * 0.08, () => {
        b.moveTo(A * 0.08, 0.06); b.lineTo(A * 0.42, 0.1); b.lineTo(A * 0.38, 0.7); b.lineTo(A * 0.05, 0.74); b.closePath();
      });
      const floor = b.createLinearGradient(0, 0.84, 0, 1);
      floor.addColorStop(0, dark ? '#2a2724' : '#d8cfc2');
      floor.addColorStop(1, dark ? '#141210' : '#b9ae9f');
      b.fillStyle = floor; b.fillRect(0, 0.84, A, 0.16);

      const p = t % 14, cx = A / 2, gap = Math.min(0.17, A * 0.12);
      let xa: number, xb: number, walk: number, shake = 0, faceB = -1;
      if (p < 5.5) { const e = ease(p / 5.5); xa = lerp(-0.25, cx - gap, e); xb = lerp(A + 0.25, cx + gap, e); walk = 1 - e * e * e; }
      else if (p < 9) { xa = cx - gap; xb = cx + gap; walk = 0; shake = ease((p - 5.6) / 0.8) * (1 - ease((p - 8.2) / 0.7)); }
      else { const e = ease((p - 9) / 5); xa = cx - gap + e * A * 0.85; xb = cx + gap + e * A * 0.85; walk = Math.min(1, (p - 9) * 1.4); faceB = 1; }
      const ph = t * 4.6, jiggle = Math.sin(t * 14) * 0.04 * shake;
      soft(H, 'rgba(0,0,0,.28)', H * 0.03, () => { b.ellipse(xa, 0.905, 0.09, 0.012, 0, 0, Math.PI * 2); b.ellipse(xb, 0.905, 0.09, 0.012, 0, 0, Math.PI * 2); });
      person(xa, 1, ph, walk, shake + jiggle, PA);
      person(xb, faceB, ph + Math.PI, walk, shake - jiggle, PB);

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, back);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.fw, Math.max(18, canvas.width / 30));
      gl.uniform1f(U.dark, dark ? 1 : 0);
      gl.uniform1i(U.S, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose: prog.dispose,
  };
};
