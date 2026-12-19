"use client";
/**
 * The model's map in 3D (three.js): 21,799 PTB-XL ECGs as points coloured by superclass, "your ECG" as a ring that
 * flies in and lands, lines to its five nearest neighbours. Orbit and zoom by mouse, touch (OrbitControls) and keyboard
 * (arrows turn, + and - zoom, 0 resets). Renders only while something moves; with reduced motion the view is still
 * (no fly-in, no auto-turn) and complete. Measures its own frame rate for the first two seconds of motion and drops to
 * a lighter quality (pixel ratio 1, smaller points) under 45 fps.
 */
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { MapData } from "@/lib/cardiosense/hood/map";
import { colourFor } from "./palette";

export interface MapCanvasProps {
  map: MapData;
  theme: "light" | "dark";
  reduced: boolean;
  /** your ECG's position on the map, if any */
  you?: [number, number, number] | null;
  /** indices (into the map) of the neighbours to highlight */
  glow?: number[];
  /** superclasses shown (null = all) */
  shown?: Set<string> | null;
  label: string;
  keysHint: string;
  className?: string;
  onFps?: (fps: number, lowered: boolean) => void;
  /** where the middle of the map sits in the canvas, 0 to 1 across and down (words may stand beside it) */
  centre?: [number, number];
}

const SCALE = 10;
const MIDDLE: [number, number] = [0.5, 0.5];

function discTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fillStyle = "#fff";
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ringTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.lineWidth = 14;
  g.strokeStyle = "#fff";
  g.beginPath();
  g.arc(64, 64, 50, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(64, 64, 16, 0, Math.PI * 2);
  g.fillStyle = "#fff";
  g.fill();
  return new THREE.CanvasTexture(c);
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function MapCanvas({ map, theme, reduced, you, glow = [], shown = null, label, keysHint, className, onFps, centre = MIDDLE }: MapCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ draw: () => void; recolour: (shown: Set<string> | null) => void } | null>(null);
  const [failed, setFailed] = useState(false);
  const onFpsRef = useRef(onFps);
  onFpsRef.current = onFps;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    if (!webglAvailable()) {
      setFailed(true);
      return;
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      setFailed(true);
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "pan-y";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

    // the cloud
    const n = map.n;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = map.coords[i] * SCALE;
    // stand far enough back to see nearly all of it (95 in 100 points), looking at its middle
    const mid = new THREE.Vector3();
    for (let i = 0; i < n; i++) mid.add(new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
    mid.divideScalar(Math.max(1, n));
    const far = Array.from({ length: n }, (_, i) => Math.hypot(pos[i * 3] - mid.x, pos[i * 3 + 1] - mid.y, pos[i * 3 + 2] - mid.z)).sort((a, b) => a - b);
    const reach = far[Math.floor(n * 0.95)] || 8;
    const HOME = mid.clone().add(new THREE.Vector3(10, 4, 15).normalize().multiplyScalar(reach * 2.4));
    camera.position.copy(HOME);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const col = new Float32Array(n * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const disc = discTexture();
    const pointSize = 0.11;
    const mat = new THREE.PointsMaterial({ size: pointSize, vertexColors: true, map: disc, alphaTest: 0.5, transparent: false, sizeAttenuation: true });
    const cloud = new THREE.Points(geo, mat);
    scene.add(cloud);

    const tmp = new THREE.Color();
    const recolour = (only: Set<string> | null) => {
      const faint = new THREE.Color(theme === "dark" ? "#2b1e1b" : "#e9dcd4");
      for (let i = 0; i < n; i++) {
        const s = map.superclass[i] === 255 ? null : map.meta.superclasses[map.superclass[i]];
        const visible = !only || (s ? only.has(s) : only.has("none"));
        if (visible) tmp.set(colourFor(s, theme));
        else tmp.copy(faint);
        col[i * 3] = tmp.r;
        col[i * 3 + 1] = tmp.g;
        col[i * 3 + 2] = tmp.b;
      }
      geo.attributes.color.needsUpdate = true;
    };
    recolour(shown);

    // the neighbours and you
    const heart = getComputedStyle(el).getPropertyValue("--pen").trim() || (theme === "dark" ? "#ff6a4a" : "#cf4430");
    const ink = getComputedStyle(el).getPropertyValue("--ink").trim() || (theme === "dark" ? "#f2e6da" : "#241c1a");
    const extras: THREE.Object3D[] = [];
    let marker: THREE.Sprite | null = null;
    const target = you ? new THREE.Vector3(you[0] * SCALE, you[1] * SCALE, you[2] * SCALE) : null;
    if (glow.length) {
      const g = new Float32Array(glow.length * 3);
      glow.forEach((i, k) => { for (let a = 0; a < 3; a++) g[k * 3 + a] = pos[i * 3 + a]; });
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.BufferAttribute(g, 3));
      const ring = new THREE.Points(gg, new THREE.PointsMaterial({ size: 0.55, map: ringTexture(), color: new THREE.Color(ink), transparent: true, depthTest: false, sizeAttenuation: true }));
      ring.renderOrder = 2;
      scene.add(ring);
      extras.push(ring);
      if (target) {
        const lines = new Float32Array(glow.length * 6);
        glow.forEach((i, k) => {
          lines.set([target.x, target.y, target.z], k * 6);
          for (let a = 0; a < 3; a++) lines[k * 6 + 3 + a] = pos[i * 3 + a];
        });
        const lg = new THREE.BufferGeometry();
        lg.setAttribute("position", new THREE.BufferAttribute(lines, 3));
        const seg = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(heart), transparent: true, opacity: 0.85, depthTest: false }));
        seg.renderOrder = 3;
        scene.add(seg);
        extras.push(seg);
      }
    }
    if (target) {
      marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: new THREE.Color(heart), depthTest: false, transparent: true }));
      marker.scale.setScalar(1.1);
      marker.renderOrder = 4;
      marker.position.copy(target);
      scene.add(marker);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reduced;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4;
    controls.maxDistance = 60;
    controls.enablePan = false;
    const ctrlZoom = (e: WheelEvent) => { controls.enableZoom = e.ctrlKey || e.metaKey; };
    el.addEventListener("wheel", ctrlZoom, { capture: true, passive: true });
    const rest = target ? mid.clone().lerp(target, 0.45) : mid;
    controls.target.copy(rest);
    controls.update();

    // render on demand; animate only while something moves
    let raf = 0;
    let moving = 0;
    const flyStart = performance.now();
    const fly = !reduced && !!(marker && target);
    let autoTurn = !reduced;
    let frames = 0;
    let fpsT0 = 0;
    let lowered = false;
    const flyFrom = target ? target.clone().add(new THREE.Vector3(0, 12, 18)) : null;

    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      camera.aspect = w / h;
      camera.setViewOffset(w, h, (0.5 - centre[0]) * w, (0.5 - centre[1]) * h, w, h);
      camera.updateProjectionMatrix();
      draw();
    };
    let dirty = false;
    const frame = (now: number) => {
      raf = -1; // inside a frame: draw() only marks the scene dirty
      dirty = false;
      let again = false;
      if (fly && marker && target && flyFrom) {
        const t = Math.min(1, (now - flyStart) / 1400);
        const e = 1 - Math.pow(1 - t, 3);
        marker.position.lerpVectors(flyFrom, target, e);
        marker.scale.setScalar(1.1 + (1 - e) * 2.5);
        if (t < 1) again = true;
      }
      if (autoTurn && now - flyStart > 12000) stopAuto();
      if (autoTurn) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.6;
        again = true;
      }
      if (controls.update()) again = true;
      if (moving > 0) again = true;
      renderer.render(scene, camera);
      // frame rate over the first two seconds of motion
      if (again && !lowered) {
        if (!fpsT0) fpsT0 = now;
        frames++;
        if (now - fpsT0 > 2000) {
          const fps = (frames * 1000) / (now - fpsT0);
          if (fps < 45) {
            lowered = true;
            renderer.setPixelRatio(1);
            mat.size = pointSize * 0.85;
            resize();
          }
          el.dataset.fps = fps.toFixed(0);
          onFpsRef.current?.(fps, lowered);
          frames = 0;
          fpsT0 = now;
        }
      }
      raf = again || dirty ? requestAnimationFrame(frame) : 0;
    };
    function draw() {
      if (raf === -1) dirty = true;
      else if (!raf) raf = requestAnimationFrame(frame);
    }
    const stopAuto = () => {
      autoTurn = false;
      controls.autoRotate = false;
    };
    controls.addEventListener("start", () => { stopAuto(); moving++; draw(); });
    controls.addEventListener("end", () => { moving = Math.max(0, moving - 1); draw(); });
    controls.addEventListener("change", draw);

    const key = (e: KeyboardEvent) => {
      const step = 0.12;
      const off = camera.position.clone().sub(controls.target);
      const sph = new THREE.Spherical().setFromVector3(off);
      let handled = true;
      if (e.key === "ArrowLeft") sph.theta -= step;
      else if (e.key === "ArrowRight") sph.theta += step;
      else if (e.key === "ArrowUp") sph.phi = Math.max(0.1, sph.phi - step);
      else if (e.key === "ArrowDown") sph.phi = Math.min(Math.PI - 0.1, sph.phi + step);
      else if (e.key === "+" || e.key === "=") sph.radius = Math.max(controls.minDistance, sph.radius * 0.88);
      else if (e.key === "-" || e.key === "_") sph.radius = Math.min(controls.maxDistance, sph.radius / 0.88);
      else if (e.key === "0") {
        camera.position.copy(HOME);
        controls.target.copy(rest);
        controls.update();
        stopAuto();
        draw();
        e.preventDefault();
        return;
      } else handled = false;
      if (!handled) return;
      e.preventDefault();
      stopAuto();
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
      camera.lookAt(controls.target);
      draw();
    };
    el.addEventListener("keydown", key);
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    api.current = { draw, recolour: (s) => { recolour(s); draw(); } };

    return () => {
      if (raf > 0) cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("keydown", key);
      el.removeEventListener("wheel", ctrlZoom, { capture: true });
      controls.dispose();
      geo.dispose();
      mat.dispose();
      disc.dispose();
      for (const x of extras) {
        (x as THREE.Points).geometry?.dispose();
        ((x as THREE.Points).material as THREE.Material)?.dispose();
      }
      marker?.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
    // the scene is rebuilt when what it shows changes; `shown` only recolours (below)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, theme, reduced, you?.[0], you?.[1], you?.[2], glow.join(","), centre[0], centre[1]]);

  useEffect(() => {
    api.current?.recolour(shown);
  }, [shown]);

  return (
    <div
      ref={host}
      role="application"
      aria-roledescription="3D map"
      aria-label={`${label} ${keysHint}`}
      tabIndex={0}
      title={keysHint}
      className={className ?? "relative h-[420px] w-full overflow-hidden rounded border border-line bg-surface-2 outline-none focus-visible:ring-2 focus-visible:ring-heart"}
      data-testid="map-canvas"
    >
      {failed && <p className="p-5 text-sm text-ink-2">{label}</p>}
    </div>
  );
}
