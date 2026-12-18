/** The heart, drawn with a few lines of raw WebGL2: one mesh baked at build time (plans/design-research/pilot/src/
 *  bake-mesh.mjs), one draw call, one small shader. The beat (atria, then ventricles), the electrical glow, the
 *  dent under your finger and the wobble are all done in the vertex and fragment shaders, so the CPU does almost
 *  nothing per frame. If WebGL2 is missing or the context is lost, the caller shows a still poster instead. */
import type { Beat } from "./beat";

type Mesh = { verts: number; tris: number; pos: string; nrm: string; w: string; idx: string; cA: number[]; cV: number[]; balls: [string, number, number, number, number][] };

const VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec4 aW0; in vec4 aW1;
uniform mat4 uMVP; uniform mat4 uModel; uniform float uAtria, uVent, uTouchK, uWob, uTime; uniform vec3 uCA, uCV, uTouch;
out vec3 vN; out vec4 vW0; out vec4 vW1; out vec3 vP;
void main(){
  float atr = aW0.x + aW0.y, ven = aW0.w + aW1.x, art = aW1.y + aW1.z;
  vec3 p = aPos;
  p -= (p - uCA) * 0.16 * uAtria * atr;                 // atria squeeze after the P wave
  p -= (p - uCV) * 0.13 * uVent * ven;                  // ventricles squeeze after QRS
  p += aNrm * 0.06 * uVent * art;                       // the great arteries swell as blood leaves
  float d = distance(aPos, uTouch);
  p -= aNrm * uTouchK * 0.16 * exp(-d * d / 0.035);     // the dent your finger leaves
  p += aNrm * uWob * 0.02 * sin(aPos.y * 13.0 + uTime * 16.0);
  vN = mat3(uModel) * aNrm; vW0 = aW0; vW1 = aW1; vP = (uModel * vec4(p, 1.0)).xyz;
  gl_Position = uMVP * vec4(p, 1.0);
}`;
const FS = `#version 300 es
precision mediump float;
in vec3 vN; in vec4 vW0; in vec4 vW1; in vec3 vP;
uniform vec4 uAct0; uniform vec4 uAct1; uniform vec3 uGlow; uniform vec3 uSheen;
out vec4 o;
// region colours: ra la av rv | lv ao pa svc  (oxygen-poor vessels blue, by the textbook convention)
const vec3 cRA = vec3(.80,.33,.29), cLA = vec3(.84,.36,.30), cAV = vec3(.86,.38,.30), cRV = vec3(.90,.42,.33);
const vec3 cLV = vec3(.87,.36,.28), cAO = vec3(.92,.55,.47), cPA = vec3(.55,.61,.85), cSV = vec3(.51,.57,.82);
void main(){
  vec3 base = vW0.x*cRA + vW0.y*cLA + vW0.z*cAV + vW0.w*cRV + vW1.x*cLV + vW1.y*cAO + vW1.z*cPA + vW1.w*cSV;
  float g = clamp(dot(vW0, uAct0) + dot(vW1, uAct1), 0.0, 1.0);
  base = mix(base, uGlow, g * 0.55);
  vec3 N = normalize(vN), V = vec3(0.0, 0.0, 1.0), L = normalize(vec3(-0.45, 0.6, 0.65)), L2 = normalize(vec3(0.7, -0.2, 0.4));
  float wrap = max(dot(N, L) * 0.6 + 0.4, 0.0), fill = max(dot(N, L2), 0.0) * 0.18;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.55 + pow(max(dot(N, H), 0.0), 10.0) * 0.08;   // a wet, glossy surface
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 col = base * (0.28 + 0.78 * wrap + fill) + vec3(1.0, 0.96, 0.9) * spec + uSheen * rim * 0.45;
  col += base * 0.12 * (1.0 - wrap);                                                             // light through the muscle
  o = vec4(col, 1.0);
}`;

function b64(s: string) { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; }
type M4 = Float32Array;
const m4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
function mul(a: M4, b: M4): M4 { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function persp(fovDeg: number, aspect: number, n: number, f: number): M4 { const t = 1 / Math.tan((fovDeg * Math.PI) / 360), m = new Float32Array(16); m[0] = t / aspect; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = (2 * f * n) / (n - f); return m; }
function rotX(a: number): M4 { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function rotY(a: number): M4 { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function scl(x: number, y: number, z: number): M4 { const m = m4(); m[0] = x; m[5] = y; m[10] = z; return m; }
function trn(x: number, y: number, z: number): M4 { const m = m4(); m[12] = x; m[13] = y; m[14] = z; return m; }
const xf = (m: M4, v: number[]) => [0, 1, 2, 3].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3]);

export type HeartGL = {
  draw(b: Beat, s: { yaw: number; tilt: number; sx: number; sy: number; touch: number[] | null; touchK: number; wob: number; glow: number[]; sheen: number[] }): void;
  pick(fx: number, fy: number, yaw: number, tilt: number): { region: string; point: number[] } | null;
  resize(cssSize: number, scale: number): void;
  lost: boolean;
  dispose(): void;
};

export function createHeartGL(canvas: HTMLCanvasElement, mesh: Mesh, onLost: () => void): HeartGL | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "default" });
  if (!gl) return null;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader"); return s; };
  const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
  gl.useProgram(prog);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = (data: ArrayBuffer, name: string, size: number, type: number, norm: boolean, stride = 0, off = 0, existing?: WebGLBuffer) => {
    let b = existing; if (!b) { b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); } else gl.bindBuffer(gl.ARRAY_BUFFER, b);
    const loc = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, stride, off); return b;
  };
  buf(b64(mesh.pos), "aPos", 3, gl.SHORT, true);
  buf(b64(mesh.nrm), "aNrm", 3, gl.BYTE, true);
  const wb = buf(b64(mesh.w), "aW0", 4, gl.UNSIGNED_BYTE, true, 8, 0);
  buf(new ArrayBuffer(0), "aW1", 4, gl.UNSIGNED_BYTE, true, 8, 4, wb);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b64(mesh.idx), gl.STATIC_DRAW);
  const count = mesh.tris * 3;
  const U: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ["uMVP", "uModel", "uAtria", "uVent", "uTouchK", "uWob", "uTime", "uCA", "uCV", "uTouch", "uAct0", "uAct1", "uGlow", "uSheen"]) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform3fv(U.uCA, mesh.cA); gl.uniform3fv(U.uCV, mesh.cV);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);
  const proj = persp(28, 1, 0.1, 50), view = trn(0, 0, -6.1);
  const model = (yaw: number, tilt: number, sx = 1, sy = 1) => mul(rotY(yaw), mul(rotX(tilt), mul(trn(0, -0.05, 0), scl(1.68 * sx, 1.68 * sy, 1.68 * sx))));
  const api: HeartGL = {
    lost: false,
    draw(b, s) {
      if (api.lost) return;
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const M = model(s.yaw, s.tilt, s.sx, s.sy);
      gl.uniformMatrix4fv(U.uMVP, false, mul(proj, mul(view, M))); gl.uniformMatrix4fv(U.uModel, false, M);
      gl.uniform1f(U.uAtria, b.atria); gl.uniform1f(U.uVent, b.vent);
      gl.uniform4f(U.uAct0, b.act.ra, b.act.la, b.act.av, b.act.rv); gl.uniform4f(U.uAct1, b.act.lv, 0, 0, 0);
      gl.uniform3fv(U.uTouch, s.touch ?? [9, 9, 9]); gl.uniform1f(U.uTouchK, s.touchK); gl.uniform1f(U.uWob, s.wob); gl.uniform1f(U.uTime, performance.now() / 1000);
      gl.uniform3fv(U.uGlow, s.glow); gl.uniform3fv(U.uSheen, s.sheen);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    },
    /** The part under a point on the canvas (0..1), and a spot on its surface facing you, for the dent. */
    pick(fx, fy, yaw, tilt) {
      const M = model(yaw, tilt), MVP = mul(proj, mul(view, M));
      let best: { region: string; point: number[] } | null = null, bd = Infinity;
      const inv = mul(rotX(-tilt), rotY(-yaw)), toCam = xf(inv, [0, 0, 1, 0]);
      for (const [g, x, y, z, r] of mesh.balls) {
        const c = xf(MVP, [x, y, z, 1]), sx = (c[0] / c[3] + 1) / 2, sy = (1 - c[1] / c[3]) / 2;
        const front = xf(M, [x, y, z, 1])[2];                    // prefer parts nearer the viewer
        const d = Math.hypot(sx - fx, sy - fy) / (r * 0.32) - front * 0.25;
        if (d < bd) { bd = d; best = { region: g, point: [x + toCam[0] * r * 0.9, y + toCam[1] * r * 0.9, z + toCam[2] * r * 0.9] }; }
      }
      return bd < 2.2 ? best : null;
    },
    resize(css, scale) { const px = Math.max(160, Math.round(css * scale)); if (canvas.width !== px) { canvas.width = canvas.height = px; } },
    dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); api.lost = true; onLost(); });
  return api;
}
