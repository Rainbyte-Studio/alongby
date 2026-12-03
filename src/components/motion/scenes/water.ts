import type { SceneFactory } from '../MotionCanvas';
import { createQuadProgram } from './util';

/** Shallow water over travertine; two drops fall in turn and their waves meet. */
const FS = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;
uniform sampler2D Hm;uniform vec2 tx0;uniform float t;uniform float dark;uniform vec2 res;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.03;a*=.5;}return s;}
vec3 stone(vec2 p){float asp=res.x/res.y;vec2 q=vec2(p.x*asp,p.y);
float v=fbm(vec2(q.x*2.,q.y*10.)+fbm(q*2.5)*1.6);float pores=smoothstep(.55,.85,fbm(q*9.))*.03;
vec3 a=mix(vec3(.94,.91,.86),vec3(.33,.31,.29),dark);vec3 b=mix(vec3(.80,.75,.68),vec3(.17,.16,.15),dark);
vec3 c=mix(b,a,v)-pores;vec2 g=fract(q*vec2(1.3,1.3)+vec2(.37,.21));float j=smoothstep(0.,.005,g.x)*smoothstep(0.,.005,g.y);c*=mix(.8,1.,j);
c*=mix(.8,1.1,smoothstep(1.2,0.,length(q-vec2(asp*.28,.78))));return c;}
void main(){vec2 tx=tx0*2.;vec2 uv=vUv;float h=texture(Hm,uv).r;
float hl=texture(Hm,uv-vec2(tx.x,0)).r,hr=texture(Hm,uv+vec2(tx.x,0)).r,hd=texture(Hm,uv-vec2(0,tx.y)).r,hu=texture(Hm,uv+vec2(0,tx.y)).r;
vec3 n=normalize(vec3((hl-hr)*1.8,(hd-hu)*1.8,1.));float lap=hl+hr+hd+hu-4.*h;
vec3 c=stone(uv+n.xy*.04);
float cs=fbm(uv*vec2(res.x/res.y,1.)*5.+vec2(t*.06,t*.045));float caus=pow(1.-abs(sin(cs*13.)),7.)*.06;
vec3 lc=mix(vec3(1.,.97,.9),vec3(.55,.52,.47),dark);
c+=caus*lc;c+=clamp(-lap*4.,-.1,.25)*lc;
c*=mix(vec3(.945,.965,.96),vec3(.86,.9,.9),dark);
float fr=.02+.98*pow(1.-n.z,5.);c=mix(c,mix(vec3(.97,.96,.94),vec3(.1),dark),clamp(fr*2.5,0.,.4));
vec3 hv=normalize(normalize(vec3(-.35,.45,1.))+vec3(0,0,1));c+=pow(max(dot(n,hv),0.),300.)*1.5*mix(vec3(1),vec3(.85),dark);
c*=1.-.28*pow(length(uv-.5)*1.25,2.);o=vec4(c,1);}`;

export const waterScene: SceneFactory = (canvas, env) => {
  const prog = createQuadProgram(canvas, FS);
  if (!prog) return null;
  const { gl, uniforms: U } = prog;
  const GW = 256, GH = 160;
  let A = new Float32Array(GW * GH), B = new Float32Array(GW * GH);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GW, GH, 0, gl.RED, gl.FLOAT, A);
  const SRC: [number, number][] = [[0.36, 0.53], [0.64, 0.47]];
  const drop = (fx: number, fy: number, amp: number) => {
    const cx = fx * GW, cy = fy * GH, R = 8;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y);
      if (d > R) continue;
      A[((cy + y) | 0) * GW + ((cx + x) | 0)] -= amp * Math.cos((d / R) * (Math.PI / 2));
    }
  };
  const step = () => {
    for (let y = 1; y < GH - 1; y++) {
      const row = y * GW;
      for (let x = 1; x < GW - 1; x++) {
        const i = row + x;
        B[i] = ((A[i - 1] + A[i + 1] + A[i - GW] + A[i + GW]) * 0.5 - B[i]) * 0.986;
      }
    }
    const tmp = A; A = B; B = tmp;
  };
  let nextDrop = 0, count = 0, last = -1, warmed = false;
  return {
    resize(w, h, dpr) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(t, live) {
      if (t < last) { A.fill(0); B.fill(0); nextDrop = t; }
      last = t;
      if (live) {
        while (t >= nextDrop) { const [x, y] = SRC[count % 2]; drop(x, y, 0.7); count++; nextDrop += 1.7; }
        step(); step();
      } else if (!warmed) {
        for (let n = 0; n < 4; n++) { const [x, y] = SRC[n % 2]; drop(x, y, 0.7); for (let j = 0; j < 55; j++) step(); }
        warmed = true;
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RED, gl.FLOAT, A);
      gl.uniform2f(U.tx0, 1 / GW, 1 / GH);
      gl.uniform1f(U.t, t);
      gl.uniform1f(U.dark, env.isDark() ? 1 : 0);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1i(U.Hm, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose: prog.dispose,
  };
};
