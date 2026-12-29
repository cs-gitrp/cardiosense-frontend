/** The proof wall's crowd: one dot for every test, standing in the shape of the number those tests gave. Between two
 *  numbers the whole crowd runs through a heartbeat. Plain WebGL points, so 87,330 of them move on an old graphics card;
 *  without WebGL, or with motion turned down, each number is simply drawn. */
import { CAP, layout, settling, spacing, spine, stacked, wrongOnes } from "./stipple";

/** `wrong` is null where the dots are ECGs and not answers: those stand in an ink of their own. */
export interface Scene { id: string; numeral: string; n: number; wrong: number | null }
export interface Inks { right: string; warm: string; wrong: string; plain: string }
interface Placed { xy: Float32Array; bad: Uint8Array; n: number; r: number; rBad: number }
export interface Crowd { show(i: number): void; resize(): void; paint(): void; pointer(x: number, y: number): void; stop(): void; per(i: number): number }

const VS = `
attribute vec2 a; attribute vec2 b; attribute vec4 m; attribute float s;
uniform vec2 res; uniform float dpr, T, beat; uniform mediump float pass; uniform vec4 R; uniform vec2 mouse;
varying float vS; varying float vBig; varying float vE;
float g(float x, float c, float w){ float d=(x-c)/w; return exp(-d*d); }
float ecg(float x){ x=fract(x); return .13*g(x,.2,.035)-.16*g(x,.335,.013)+1.*g(x,.365,.015)-.3*g(x,.397,.014)+.26*g(x,.62,.062); }
void main(){
  float u=clamp((T-(.5*a.x/res.x+.22*s))/1.15,0.,1.), e=u*u*u*(u*(6.*u-15.)+10.);
  vec2 p=mix(a,b,e); float arc=sin(3.14159*e); arc=arc*arc;
  float line=res.y*.6-ecg(p.x/res.x*2.2)*res.y*.46+(s-.5)*res.y*.035;
  p.y=mix(p.y,line,arc*.94);
  vec2 c=p-res*vec2(.42,.5); float d=length(c)/res.x;
  p+=normalize(c+.001)*beat*3.2*exp(-d*2.)*(1.-arc);
  vec2 q=p-mouse; float l=length(q); if(l<74.) p+=q/max(l,.01)*pow((74.-l)/74.,2.)*30.;
  float from=m.y*mix(R.x,R.y,m.x), to=m.w*mix(R.z,R.w,m.z), size=mix(from,to,smoothstep(.35,.9,e));
  float big=u>.5?m.z:m.x;
  if(abs(big-pass)>.5) size=0.;
  size=mix(size,max(size*.6,.55),arc*step(.001,size));
  vS=s; vBig=size*dpr; vE=smoothstep(.3,.7,e);
  gl_Position=vec4(p/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.); if(size<=.001) gl_Position=vec4(2.,2.,2.,1.);
  gl_PointSize=max(1.,size*2.*dpr);
}`;
const FS = `
precision mediump float; uniform vec3 cr, cw, cr0, cw0, cb; uniform float pass; varying float vS; varying float vBig; varying float vE;
void main(){
  float a=1.; if(vBig>1.2){ float d=length(gl_PointCoord-.5)*2., w=1.4/max(vBig,1.); a=1.-smoothstep(1.-w,1.,d); }
  float k=vS*vS*.55; vec3 c=pass>.5?cb:mix(mix(cr0,cw0,k),mix(cr,cw,k),vE); gl_FragColor=vec4(c*a,a);
}`;

const rgb = (css: string): [number, number, number] => {
  const m = /^#([0-9a-f]{6})$/i.exec(css.trim()); if (!m) return [0.5, 0.5, 0.5];
  const v = parseInt(m[1], 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
const f = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (6 * t - 15) + 10); };
const ecg = (x: number) => { x -= Math.floor(x); const g = (c: number, w: number) => Math.exp(-(((x - c) / w) ** 2)); return 0.13 * g(0.2, 0.035) - 0.16 * g(0.335, 0.013) + g(0.365, 0.015) - 0.3 * g(0.397, 0.014) + 0.26 * g(0.62, 0.062); };

/** Where the number stands: as large as the stage allows, from the left margin; on two lines when that makes it larger. */
export function fit(numeral: string, w: number, h: number, pad: number) {
  const one = (text: string) => { const L = layout(text); return { text, L, size: Math.min((w - 2 * pad) / L.width, (h - 6) / (L.bottom - L.top)) }; };
  const a = one(numeral), b = one(stacked(numeral)), at = b.size > a.size * 1.12 ? b : a;
  return { ...at, x: pad, base: h - 3 - at.L.bottom * at.size - (h - 6 - (at.L.bottom - at.L.top) * at.size) / 2 };
}

function* place(s: Scene, per: number, w: number, h: number, pad: number, i: number): Generator<void, Placed> {
  const n = Math.max(1, Math.round(s.n / per)), wrong = s.wrong ? Math.max(1, Math.round(s.wrong / per)) : 0, at = fit(s.numeral, w, h, pad);
  // a mask fine enough for the crowd, never finer than it needs
  const q = n > 20000 ? 1.5 : 1, mw = Math.ceil(w * q), mh = Math.ceil(h * q), cv = document.createElement("canvas"); cv.width = mw; cv.height = mh;
  const c = cv.getContext("2d", { willReadFrequently: true })!, k = at.size * q;
  for (const p of at.L.parts) { c.setTransform(k, 0, 0, k, (at.x + p.x * at.size) * q, (at.base + p.y * at.size) * q); c.fill(new Path2D(p.d)); }
  const img = c.getImageData(0, 0, mw, mh).data; let mask: Uint8Array = new Uint8Array(mw * mh), area = 0;
  for (let j = 0; j < mask.length; j++) if (img[4 * j + 3] > 127) { mask[j] = 1; area++; }
  yield;
  if (n < 30 * s.numeral.length) mask = spine(mask, mw, mh);
  const work = settling(mask, mw, mh, n, i + 1); let done = work.next(); while (!done.done) { yield; done = work.next(); }
  const xy = done.value; for (let j = 0; j < xy.length; j++) xy[j] /= q;
  // left to right, so a crowd turning into another keeps its order and runs as one line
  const ord = Uint32Array.from({ length: n }, (_, j) => j).sort((a, b) => xy[2 * a] - xy[2 * b]), sorted = new Float32Array(n * 2);
  ord.forEach((o, j) => { sorted[2 * j] = xy[2 * o]; sorted[2 * j + 1] = xy[2 * o + 1]; });
  const pitch = Math.sqrt(area / (q * q) / n), r = n <= 400 ? spacing(sorted) * 0.47 : Math.max(0.5, pitch * (n > 20000 ? 0.46 : n > 6000 ? 0.54 : 0.42));
  return { xy: sorted, bad: wrongOnes(n, wrong, 11 + i), n, r, rBad: wrong / n < 0.02 ? Math.max(1.9, n > 6000 ? pitch * 1.35 : r) : r * 1.12 };
}

type Idle = (f: (d: { timeRemaining(): number }) => void) => number;
export function createCrowd(canvas: HTMLCanvasElement, scenes: Scene[], o: { inks: () => Inks; pad: () => number; still: boolean; beatMs?: number; /** the graphics card let go of it */ onLost?: () => void }): Crowd {
  let w = 0, h = 0, dpr = 1, at = 0, t0 = -1e9, raf = 0, seen = true, dead = false, idle = 0;
  const cache = new Map<number, Placed>(), half = new Map<number, Generator<void, Placed>>(), mouse = { x: -999, y: -999 };
  // on a small screen the largest crowds would be a solid colour: there one dot stands for ten
  const roomFor = (s: Scene) => { const p = fit(s.numeral, w, h, o.pad()); return p.size * p.size * p.L.width * CAP * 1000 * p.text.split("\n").length * 0.5; };
  const per = (i: number) => (w && scenes[i].n > 5000 && roomFor(scenes[i]) / scenes[i].n < 1.35 ? 10 : 1);
  const step = (i: number): Placed | null => { let g = half.get(i); if (!g) half.set(i, (g = place(scenes[i], per(i), w, h, o.pad(), i))); const r = g.next(); if (!r.done) return null; half.delete(i); cache.set(i, r.value); return r.value; };
  const placed = (i: number) => { let p = cache.get(i) ?? null; while (!p) p = step(i); return p; };
  // the crowds still to come are worked out in the page's spare moments, a round at a time
  const later: Idle = typeof requestIdleCallback === "function" ? (f) => requestIdleCallback(f) : (f) => window.setTimeout(() => f({ timeRemaining: () => 8 }), 60);
  const ahead = () => { if (!idle && !dead) idle = later((d) => { idle = 0; if (dead || !w) return; do { const i = scenes.map((_, j) => j).sort((a, b) => Math.abs(a - at - 0.1) - Math.abs(b - at - 0.1)).find((j) => !cache.has(j)); if (i === undefined) return; step(i); } while (d.timeRemaining() > 14); ahead(); }); };
  const measure = () => { const b = canvas.getBoundingClientRect(), r = Math.min(2, window.devicePixelRatio || 1); if (!b.width || !b.height || (b.width === w && b.height === h && r === dpr)) return false; w = b.width; h = b.height; dpr = r; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); cache.clear(); half.clear(); return true; };
  const pair = (i: number, k: Inks): [string, string] => (scenes[i].wrong === null ? [k.plain, k.plain] : [k.right, k.warm]);
  let gl: WebGLRenderingContext | null = null;
  if (!o.still) try { gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" }); } catch { gl = null; }

  // ── drawn once, without WebGL or motion ──
  const drawStill = () => {
    const c = canvas.getContext("2d"); if (!c || !w) return;
    const p = placed(at), k = o.inks(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    for (const pass of [0, 1]) {
      c.fillStyle = pass ? k.wrong : pair(at, k)[0]; const r = pass ? p.rBad : p.r; c.beginPath();
      for (let i = 0; i < p.n; i++) if (p.bad[i] === pass) { const x = p.xy[2 * i], y = p.xy[2 * i + 1]; if (r < 1) c.rect(x - r, y - r, 2 * r, 2 * r); else { c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832); } }
      c.fill();
    }
  };
  if (!gl) {
    const size = () => { if (measure()) { drawStill(); ahead(); } };
    size();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(size); ro?.observe(canvas);
    return { show: (i) => { at = i; drawStill(); ahead(); }, resize: size, paint: drawStill, pointer: () => {}, stop: () => { dead = true; ro?.disconnect(); }, per };
  }

  // ── the moving crowd ──
  const G = gl, sh = (type: number, src: string) => { const s = G.createShader(type)!; G.shaderSource(s, src); G.compileShader(s); if (!G.getShaderParameter(s, G.COMPILE_STATUS)) throw new Error(G.getShaderInfoLog(s) ?? "shader"); return s; };
  const prog = G.createProgram()!; G.attachShader(prog, sh(G.VERTEX_SHADER, VS)); G.attachShader(prog, sh(G.FRAGMENT_SHADER, FS)); G.linkProgram(prog); if (!G.getProgramParameter(prog, G.LINK_STATUS)) throw new Error(G.getProgramInfoLog(prog) ?? "link"); G.useProgram(prog);
  const U = (n: string) => G.getUniformLocation(prog, n), u = { res: U("res"), dpr: U("dpr"), T: U("T"), pass: U("pass"), beat: U("beat"), R: U("R"), mouse: U("mouse"), cr: U("cr"), cw: U("cw"), cr0: U("cr0"), cw0: U("cw0"), cb: U("cb") };
  const buf = { a: G.createBuffer(), b: G.createBuffer(), m: G.createBuffer(), s: G.createBuffer() };
  const bind = (k: keyof typeof buf, d: Float32Array, size: number, usage: number) => { G.bindBuffer(G.ARRAY_BUFFER, buf[k]); G.bufferData(G.ARRAY_BUFFER, d, usage); const l = G.getAttribLocation(prog, k); G.enableVertexAttribArray(l); G.vertexAttribPointer(l, size, G.FLOAT, false, 0, 0); };
  G.enable(G.BLEND); G.blendFunc(G.ONE, G.ONE_MINUS_SRC_ALPHA);
  let was = at, N = 0, A = new Float32Array(0), B = A, M = A, S = A, rad = [0, 0, 0, 0];
  /** Dot i of the whole crowd stands on this dot of a smaller one; the first to arrive is the one that stays. */
  const seat = (i: number, n: number) => Math.min(n - 1, Math.floor((i * n) / N)), first = (i: number, n: number) => i === 0 || seat(i, n) !== seat(i - 1, n);
  const load = (i: number, target: Float32Array, off: 0 | 2) => { const p = placed(i); for (let q = 0; q < N; q++) { const j = seat(q, p.n); target[2 * q] = p.xy[2 * j]; target[2 * q + 1] = p.xy[2 * j + 1]; M[4 * q + off] = p.bad[j]; M[4 * q + off + 1] = first(q, p.n) ? 1 : 0; } rad[off] = p.r; rad[off + 1] = p.rBad; };
  const send = () => { bind("a", A, 2, G.DYNAMIC_DRAW); bind("b", B, 2, G.DYNAMIC_DRAW); bind("m", M, 4, G.DYNAMIC_DRAW); };
  const build = () => {
    N = Math.max(...scenes.map((s, i) => Math.round(s.n / per(i)))); A = new Float32Array(N * 2); B = new Float32Array(N * 2); M = new Float32Array(N * 4); S = new Float32Array(N);
    for (let i = 0, x = 0.5; i < N; i++) { x = (x + 0.61803398875) % 1; S[i] = x; } bind("s", S, 1, G.STATIC_DRAW);
    load(at, B, 2); A.set(B); for (let q = 0; q < N; q++) { M[4 * q] = M[4 * q + 2]; M[4 * q + 1] = M[4 * q + 3]; } rad[0] = rad[2]; rad[1] = rad[3]; send(); ahead();
  };
  const DUR = 1.9, beatMs = o.beatMs ?? 940;
  const draw = (now: number) => {
    raf = 0; if (dead || !w) return;
    const T = (now - t0) / 1000, ph = (now % beatMs) / beatMs, beat = Math.exp(-((ph - 0.12) ** 2) / 0.0022) + 0.45 * Math.exp(-((ph - 0.36) ** 2) / 0.004), k = o.inks();
    G.viewport(0, 0, canvas.width, canvas.height); G.clearColor(0, 0, 0, 0); G.clear(G.COLOR_BUFFER_BIT);
    G.uniform2f(u.res, w, h); G.uniform1f(u.dpr, dpr); G.uniform1f(u.T, T); G.uniform1f(u.beat, beat); G.uniform4f(u.R, rad[0], rad[1], rad[2], rad[3]); G.uniform2f(u.mouse, mouse.x, mouse.y);
    const a = pair(at, k), b = pair(was, k); G.uniform3fv(u.cr, rgb(a[0])); G.uniform3fv(u.cw, rgb(a[1])); G.uniform3fv(u.cr0, rgb(b[0])); G.uniform3fv(u.cw0, rgb(b[1])); G.uniform3fv(u.cb, rgb(k.wrong));
    G.uniform1f(u.pass, 0); G.drawArrays(G.POINTS, 0, N); G.uniform1f(u.pass, 1); G.drawArrays(G.POINTS, 0, N);
    if (seen) raf = requestAnimationFrame(draw);
  };
  const go = () => { if (!raf && !dead) raf = requestAnimationFrame(draw); };
  const size = () => { if (measure()) { t0 = -1e9; build(); if (raf) cancelAnimationFrame(raf); draw(performance.now()); } };
  const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }); io?.observe(canvas);
  const lost = (e: Event) => { e.preventDefault(); if (dead) return; dead = true; cancelAnimationFrame(raf); o.onLost?.(); };
  canvas.addEventListener("webglcontextlost", lost);
  size();
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(size); ro?.observe(canvas);
  return {
    show(i) {
      if (i === at || !w) { at = i; return; }
      const T = (performance.now() - t0) / 1000;
      // caught half way: every dot sets off from where it is
      if (T < DUR) for (let q = 0; q < N; q++) {
        const e = f((T - (0.5 * A[2 * q]) / w - 0.22 * S[q]) / 1.15), arc = Math.sin(Math.PI * e) ** 2, x = A[2 * q] + (B[2 * q] - A[2 * q]) * e, y = A[2 * q + 1] + (B[2 * q + 1] - A[2 * q + 1]) * e;
        const line = h * 0.6 - ecg((x / w) * 2.2) * h * 0.46 + (S[q] - 0.5) * h * 0.035; A[2 * q] = x; A[2 * q + 1] = y + (line - y) * arc * 0.94; if (e > 0.5) { M[4 * q] = M[4 * q + 2]; M[4 * q + 1] = M[4 * q + 3]; }
      } else { A.set(B); for (let q = 0; q < N; q++) { M[4 * q] = M[4 * q + 2]; M[4 * q + 1] = M[4 * q + 3]; } }
      rad[0] = rad[2]; rad[1] = rad[3]; was = at; at = i; load(i, B, 2); send(); t0 = performance.now(); go(); ahead();
    },
    resize: size, paint: go,
    pointer(x, y) { mouse.x = x; mouse.y = y; },
    stop() { dead = true; cancelAnimationFrame(raf); io?.disconnect(); ro?.disconnect(); canvas.removeEventListener("webglcontextlost", lost); G.getExtension("WEBGL_lose_context")?.loseContext(); },
    per,
  };
}
