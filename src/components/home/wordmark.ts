/** The footer's name, as a small cast of characters.
 *  When it comes into view the letters are unruly: the c shivers, the a leans on the r, the r wobbles, the o rocks,
 *  the s squishes, the e hops, the n keeps nudging its neighbour, and the i's dot lies on the floor. A small heart
 *  rolls in from the left: each letter it reaches straightens up with a hop, the dot is knocked back onto the i,
 *  and the heart bounces to rest as the full stop. Settled, they stay alive: a pulse runs through them on every
 *  real beat, the full stop beats, and you can poke any of them. Reduced motion shows the settled word, still. */

type Spring = { v: number; vel: number };
type Glyph = { el: HTMLElement; ch: string; cx: number; w: number; x: Spring; y: Spring; r: Spring; sy: Spring; settled: boolean; poke: number };
const sp = (v = 0): Spring => ({ v, vel: 0 });
const step = (s: Spring, target: number, k: number, c: number, dt: number) => { const a = -k * (s.v - target) - c * s.vel; s.vel += a * dt; s.v += s.vel * dt; };

export function createWordmark(root: HTMLElement, opt: { reduced: boolean; onPoke?: () => void }) {
  const WORD = "cardıosense";   // dotless i: its dot is its own character
  root.innerHTML = "";
  const line = document.createElement("div"); line.className = "wm-line"; root.appendChild(line);
  const glyphs: Glyph[] = Array.from(WORD).map((ch) => {
    const el = document.createElement("span"); el.className = "wm-l"; el.textContent = ch; el.setAttribute("aria-hidden", "true"); line.appendChild(el);
    return { el, ch, cx: 0, w: 0, x: sp(), y: sp(), r: sp(), sy: sp(1), settled: false, poke: 0 };
  });
  const stopSpace = document.createElement("span"); stopSpace.className = "wm-stop"; stopSpace.setAttribute("aria-hidden", "true"); line.appendChild(stopSpace);
  const dot = document.createElement("i"); dot.className = "wm-dot"; root.appendChild(dot);
  const heart = document.createElementNS("http://www.w3.org/2000/svg", "svg"); heart.setAttribute("viewBox", "0 0 32 30"); heart.classList.add("wm-heart");
  heart.innerHTML = '<path d="M16 29 C 6 21, 0 15, 0 8.5 C 0 3.5, 3.8 0, 8.4 0 C 11.6 0, 14.4 1.8, 16 4.6 C 17.6 1.8, 20.4 0, 23.6 0 C 28.2 0, 32 3.5, 32 8.5 C 32 15, 26 21, 16 29 Z"/>';
  root.appendChild(heart);
  root.setAttribute("role", "img"); root.setAttribute("aria-label", "cardiosense.");

  // metrics, from the font itself
  const M = { F: 100, base: 80, dotD: 14, dotX: 0, dotY: 0, heartD: 22, stopX: 0, floorDotX: 0 };
  function fit() {
    const avail = root.clientWidth; if (!avail) return;
    line.style.fontSize = "100px"; stopSpace.style.width = "0.31em";
    const natural = stopSpace.offsetLeft + stopSpace.offsetWidth - glyphs[0].el.offsetLeft || 1;   // the word itself, not the box it sits in
    M.F = Math.max(40, Math.floor((100 * avail * 0.995) / natural)); line.style.fontSize = `${M.F}px`;
    const cs = getComputedStyle(line), c = document.createElement("canvas").getContext("2d")!;
    c.font = `${cs.fontWeight} ${M.F}px ${cs.fontFamily}`;
    const mi = c.measureText("i"), md = c.measureText("ı"), mH = c.measureText("H");
    const asc = mH.fontBoundingBoxAscent || M.F * 0.9, desc = mH.fontBoundingBoxDescent || M.F * 0.22;
    const lineH = line.getBoundingClientRect().height || M.F;
    M.base = (lineH - (asc + desc)) / 2 + asc;                                        // the baseline inside the line box
    const iTop = mi.actualBoundingBoxAscent, xTop = md.actualBoundingBoxAscent;
    M.dotD = Math.max(6, (iTop - xTop) * 0.66); M.heartD = M.dotD * 1.45;
    glyphs.forEach((g) => { g.cx = g.el.offsetLeft + g.el.offsetWidth / 2; g.w = g.el.offsetWidth; });
    const ig = glyphs[4]; M.dotX = ig.cx; M.dotY = M.base - iTop + M.dotD / 2;
    M.stopX = glyphs[glyphs.length - 1].el.offsetLeft + glyphs[glyphs.length - 1].el.offsetWidth + M.heartD * 0.62;
    M.floorDotX = ig.el.offsetLeft + ig.w + M.dotD * 0.62;                                 // on the floor, between the ı and the o
    stopSpace.style.width = `${M.heartD * 1.35}px`;
    dot.style.width = dot.style.height = `${M.dotD}px`; heart.style.width = `${M.heartD}px`; heart.style.height = `${M.heartD * 0.94}px`;
  }

  // the show
  type Phase = "idle" | "unruly" | "roll" | "bounce" | "live";
  let phase: Phase = opt.reduced ? "live" : "idle", t0 = 0, rollStart = 0, beatAt = -1e9;
  const H = { x: 0, y: 0, rot: 0, s: 1 }, D = { x: 0, y: 0, vx: 0, vy: 0, flying: false, onI: opt.reduced, rot: 0, sq: sp(1), bounced: 0 };
  function begin(now: number) {
    phase = "unruly"; t0 = now; D.onI = false; D.flying = false; D.x = M.floorDotX; D.y = M.base - M.dotD / 2; H.x = -M.heartD * 2; H.y = M.base - M.heartD * 0.47; H.s = 1;
    glyphs.forEach((g) => { g.settled = false; g.x.v = 0; g.y.v = 0; g.r.v = 0; g.sy.v = 1; g.x.vel = g.y.vel = g.r.vel = g.sy.vel = 0; });
  }
  function settleAll() { phase = "live"; D.onI = true; glyphs.forEach((g) => { g.settled = true; }); H.x = M.stopX; H.y = M.base - M.heartD * 0.47; }
  if (opt.reduced) settleAll();

  // what each character does while it is still unruly (offsets in em, degrees)
  function unruly(i: number, t: number): [number, number, number, number] {
    const F = M.F, s = Math.sin;
    switch (i) {
      case 0: return [s(t * 58) * 0.012 * F, 0, s(t * 47) * 2, 1];                                  // c: shivers
      case 1: return [0.018 * F, 0, 8 + s(t * 2) * 2, 1];                                              // a: leans on the r
      case 2: return [0.012 * F, 0, s(t * 6.5) * 9, 1];                                                // r: wobbles
      case 3: return [0, 0, s(t * 1.8) * 4, 1.02];                                                     // d: sways, a bit proud
      case 4: return [0, 0.03 * F, -4, 0.9];                                                           // ı: hunched, missing its dot
      case 5: return [M.dotD * 1.5 + s(t * 3) * 0.03 * F, 0, s(t * 3) * 22, 1];                          // o: rocks, shuffled aside for the fallen dot
      case 6: return [0, 0, 0, 1 + s(t * 9) * 0.07];                                                    // s: squishes
      case 7: return [0, -Math.abs(s(t * 5.5)) * 0.06 * F, 0, 1];                                      // e: hops
      case 8: { const push = Math.max(0, s(t * 2.6)) ** 3; return [push * 0.05 * F, 0, push * 9, 1]; } // n: nudges the s
      case 9: { const push = Math.max(0, s(t * 2.6 - 0.35)) ** 3; return [push * 0.04 * F, -push * 0.02 * F, push * 12, 1]; } // s: gets nudged
      default: return [0, 0, -8 + s(t * 3.3) * 3, 1];                                                  // e: peers over
    }
  }

  /** Seconds until a dot thrown up at `vy` from `y` comes down onto the i. */
  const flight = (vy: number, y: number, F: number) => (-vy + Math.sqrt(Math.max(0, vy * vy - 18 * F * (y - M.dotY)))) / (9 * F);

  function update(now: number, dt: number, inView: number) {
    // inView: how far the name is into the screen (0 = just entering, 1 = fully visible)
    if (phase === "idle") { if (inView > 0.15) begin(now); else return; }
    if (phase === "unruly" && inView > 0.75 && now - t0 > 1500) { phase = "roll"; rollStart = now; }
    if (inView <= 0 && phase !== "idle" && !opt.reduced) { phase = "idle"; return; }      // off screen: they can perform again next time
    const t = (now - t0) / 1000, F = M.F;
    if (phase === "roll") {
      const u = Math.min(1, (now - rollStart) / 2600), e = 1 - (1 - u) ** 2.2, from = -M.heartD * 2, to = M.stopX;
      H.x = from + (to - from) * e; H.rot = (H.x - from) / (M.heartD / 2); H.y = M.base - M.heartD * 0.47 - Math.abs(Math.sin(H.x / (F * 0.09))) * F * 0.02;
      glyphs.forEach((g) => { if (!g.settled && H.x + M.heartD * 0.5 > g.cx - g.w * 0.25) { g.settled = true; g.y.vel -= F * 3.2; g.r.vel += (Math.random() - 0.5) * 300; } });
      if (!D.onI && !D.flying && H.x > D.x - M.heartD * 0.6) { D.flying = true; D.bounced = 0; D.vy = -F * 4.3; D.vx = (M.dotX - D.x) / flight(D.vy, D.y, F); }
      if (u >= 1) { phase = "bounce"; rollStart = now; }
    }
    if (phase === "bounce") {
      const b = (now - rollStart) / 1000, A = F * 0.16;
      H.x = M.stopX; H.rot *= 0.9; H.y = M.base - M.heartD * 0.47 - Math.abs(Math.sin(b * 9)) * A * Math.exp(-b * 4.2);
      if (b > 1.1) { phase = "live"; H.y = M.base - M.heartD * 0.47; H.rot = 0; }
    }
    // the dot: on the floor, in flight, or home on the i
    if (D.flying) { D.vy += F * 9 * dt; D.x += D.vx * dt; D.y += D.vy * dt; if (!D.bounced) D.rot += dt * 720; else D.rot = 0; if (D.bounced) D.x = M.dotX + glyphs[4].x.v;
      if (D.vy > 0 && D.y >= M.dotY) {
        // lands on the i like a ball: the letter dips under it, it springs up again a little lower each time, then rests
        D.y = M.dotY; D.x = M.dotX; D.vx = 0; D.bounced++; D.sq.vel -= (D.vy / F) * 4.5; glyphs[4].sy.vel -= (D.vy / F) * 1.5;
        if (D.vy < F * 0.45) { D.flying = false; D.onI = true; } else D.vy *= -0.6;
      } }
    else if (D.onI) { D.x = M.dotX + glyphs[4].x.v; D.y = M.dotY + glyphs[4].y.v * 1.05 - (1 - glyphs[4].sy.v) * F * 0.3; D.rot = 0; }
    else { D.x = M.floorDotX + Math.sin(t * 2.2) * F * 0.006; D.y = M.base - M.dotD * 0.36; D.rot = Math.sin(t * 2.2) * 6; }
    // the letters: unruly targets until the heart reaches them, then springs home; the pulse once settled
    const beatT = (now - beatAt) / 1000;
    glyphs.forEach((g, i) => {
      let tx = 0, ty = 0, tr = 0, tsy = 1;
      if (!g.settled && !opt.reduced) { [tx, ty, tr, tsy] = unruly(i, t); if (i > 5) tx += M.dotD * 1.25; }   // the rest of the word scoots along with the o
      if (phase === "live" && !opt.reduced) { const k = beatT - i * 0.035; if (k > 0 && k < 0.36) tsy = 1 + 0.09 * Math.sin((k / 0.36) * Math.PI) * (k < 0.12 ? 1 : 0.5); }
      if (g.poke > 0) { g.poke = Math.max(0, g.poke - dt * 2.2); }
      step(g.x, tx, 170, 14, dt); step(g.y, ty, 170, 13, dt); step(g.r, tr, 150, 11, dt); step(g.sy, tsy, 300, 12, dt);
      const tf = `translate(${g.x.v.toFixed(1)}px,${g.y.v.toFixed(1)}px) rotate(${g.r.v.toFixed(2)}deg) scale(${(1 / Math.sqrt(Math.max(0.4, g.sy.v))).toFixed(3)},${g.sy.v.toFixed(3)})`;
      if (g.el.style.transform !== tf) g.el.style.transform = tf;
    });
    // the heart: rolling, bouncing, then the full stop that beats
    if (phase === "live" && !opt.reduced) { const k = beatT; H.s = 1 + (k > 0 && k < 0.42 ? 0.28 * Math.sin((k / 0.42) * Math.PI) * (k < 0.15 ? 1 : 0.6) : 0); }
    heart.style.transform = `translate(${(H.x - M.heartD / 2).toFixed(1)}px,${(H.y - M.heartD * 0.47).toFixed(1)}px) rotate(${H.rot.toFixed(1)}rad) scale(${H.s.toFixed(3)})`;
    heart.style.opacity = phase === "idle" || (phase === "unruly") ? "0" : "1";
    step(D.sq, 1, 420, 15, dt);
    const lying = !D.onI && !D.flying, sq = Math.min(1.25, Math.max(0.6, D.sq.v));   // lying down: a little flattened, the way a ball rests
    dot.style.transform = `translate(${(D.x - M.dotD / 2).toFixed(1)}px,${(D.y - M.dotD / 2).toFixed(1)}px) rotate(${D.rot.toFixed(0)}deg) scale(${lying ? "1.18,0.72" : `${(1 / Math.sqrt(sq)).toFixed(3)},${sq.toFixed(3)}`})`;
  }
  // poke a letter: it squashes and wobbles, its neighbours jostle; poke the i and its dot pops off and falls back
  root.addEventListener("pointerdown", (e) => {
    const t = (e.target as HTMLElement).closest(".wm-l, .wm-dot, .wm-heart"); if (!t || opt.reduced) return;
    if (t === heart) { H.s = 1.6; beatAt = performance.now(); opt.onPoke?.(); return; }
    const i = glyphs.findIndex((g) => g.el === t), g = glyphs[i]; if (!g && t !== dot) return;
    const F = M.F;
    if (g) { g.sy.vel -= 9; g.r.vel += (Math.random() - 0.5) * 520; g.y.vel += F * 0.6; g.poke = 1; for (const [j, dir] of [[i - 1, -1], [i + 1, 1]] as const) { const n = glyphs[j]; if (n) { n.x.vel += dir * F * 1.6; n.r.vel += dir * 120; } } }
    if ((i === 4 || t === dot) && D.onI) { D.onI = false; D.flying = true; D.bounced = 1; D.x = M.dotX; D.y = M.dotY; D.vx = 0; D.vy = -F * 3; }
    opt.onPoke?.();
  });
  return { fit, update, beat: (now: number) => { beatAt = now; }, settleAll };
}
