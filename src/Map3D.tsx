import { useEffect, useRef, useState, type PointerEvent } from 'react';
import * as THREE from 'three';
import type { MapInfo } from './data.ts';
import { visibleLabels } from './label-layout.ts';
import { placeLabels } from './MapView';

export type View = '2d' | '3d';
export const has3D = () => { try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; } };
/** The switch above both maps. */
export function ViewSwitch({ view, onView }: { view: View; onView: (v: View) => void }) {
  return <div className="modes" role="group" aria-label="Map view">{(['2d', '3d'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => onView(v)}>{v === '2d' ? '2D' : '3D'}</button>)}</div>;
}

type Heights = Record<string, (number | null)[]>;
let asked: Promise<Heights> | null = null;
const heights = () => (asked ??= fetch(`${import.meta.env.BASE_URL}results/heights.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`)))).catch((e) => { asked = null; throw e; }));

/** Column and row on the map, in squares, like the 2D map uses. */
export type Pawn = { x: number; y: number; team: 'us' | 'foe'; name: string; to?: [number, number] };
export type Scene3D = {
  bars?: { cell: number; v: number; color: string; dim: boolean }[]; picked?: number | null;
  pawns?: Pawn[]; casts?: { cell: number; team: 'us' | 'foe'; fresh: boolean }[]; routes?: { cells: number[]; on: boolean }[]; rings?: number[]; shout?: { cell: number; text: string } | null;
};
/** This three.js version mixes light in linear colours, so page colours are converted once here. */
const hue = (c: string) => new THREE.Color(c).convertSRGBToLinear();
const US = '#6cc6ff', FOE = '#ff4d7d', INK = '#1c1029', M = 4; // a square is 4 m, and height uses the same scale

/** Text that always faces the camera. */
function sign(text: string, size: number, color: string, font = '800 64px Figtree, sans-serif'): THREE.Sprite {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; x.font = font;
  c.width = Math.ceil(x.measureText(text).width) + 28; c.height = 92;
  x.font = font; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 16; x.strokeStyle = INK; x.fillStyle = color; x.strokeText(text, 14, 48); x.fillText(text, 14, 48);
  const map = new THREE.CanvasTexture(c); map.encoding = THREE.sRGBEncoding; map.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })); s.scale.set((size * c.width) / c.height, size, 1); s.renderOrder = 5; return s;
}
function clear(g: THREE.Object3D) {
  for (const o of [...g.children]) { clear(o); g.remove(o); const m = o as THREE.Mesh & { material?: THREE.Material & { map?: THREE.Texture | null } }; if (!(m as unknown as THREE.Sprite).isSprite) m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose?.(); }
}

type World = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; ground: THREE.Group; live: THREE.Group; floor: THREE.InstancedMesh | null; cells: number[]; sprites: Map<string, THREE.Sprite> };
const START = { turn: 0.35, tilt: 0.85, far: 1 };

export function Map3D({ map, g, show, onPick, label }: { map: string; g: MapInfo; show: Scene3D; onPick?: (cell: number) => void; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), world = useRef<World | null>(null), [tall, setTall] = useState<(number | null)[] | null>(null), [bad, setBad] = useState(''), [cam, setCam] = useState(START), [size, setSize] = useState(0), drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => { let live = true; setTall(null); heights().then((h) => { if (live) setTall(h[map]); }, () => { if (live) setBad('The 3D map could not be loaded. The 2D map still works.'); }); return () => { live = false; }; }, [map]);

  useEffect(() => {
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas.current!, antialias: true, alpha: true }); } catch { setBad('This browser cannot show 3D. The 2D map still works.'); return; }
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 4 / 3, 0.5, 200), ground = new THREE.Group(), live = new THREE.Group(), sun = new THREE.DirectionalLight(0xfff0dd, 0.85);
    sun.position.set(-14, 26, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5a3f86, 0.75), sun, ground, live);
    const w: World = { renderer, scene, camera, ground, live, floor: null, cells: [], sprites: new Map() }; world.current = w;
    const see = new ResizeObserver(([e]) => setSize(Math.round(e.contentRect.width))); see.observe(canvas.current!.parentElement!);
    return () => { see.disconnect(); clear(ground); clear(live); for (const s of w.sprites.values()) { s.material.map?.dispose(); s.material.dispose(); } renderer.dispose(); world.current = null; };
  }, []);

  const up = (cell: number) => (tall?.[cell] ?? 0) / M, at = (cell: number) => new THREE.Vector3((cell % g.cols) + 0.5 - g.cols / 2, up(cell), Math.floor(cell / g.cols) + 0.5 - g.rows / 2);
  /** Between two squares the height changes smoothly, so a bot walks up a step and does not jump. */
  const stand = (x: number, y: number) => {
    const near = (c: number, r: number) => { const i = r * g.cols + c; return c >= 0 && c < g.cols && tall?.[i] != null ? tall[i]! / M : null; }, fx = x - 0.5, fy = y - 0.5, c = Math.floor(fx), r = Math.floor(fy); let sum = 0, all = 0;
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const h = near(c + dc, r + dr), k = (dc ? fx - c : 1 - fx + c) * (dr ? fy - r : 1 - fy + r); if (h !== null) { sum += h * k; all += k; } }
    return new THREE.Vector3(x - g.cols / 2, all ? sum / all : 0, y - g.rows / 2);
  };
  const small = size > 0 && size < 480; // names would cover each other
  // The ground changes only with the map.
  useEffect(() => {
    const w = world.current; if (!w || !tall) return;
    clear(w.ground);
    const top = Math.max(...tall.map((v) => v ?? 0)), box = new THREE.BoxGeometry(0.97, 1, 0.97), floor = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.9 }), g.outline.length), m = new THREE.Matrix4(), low = hue('#4d3c74'), high = hue('#8f7bc0');
    g.outline.forEach((c, i) => { const p = at(c), h = p.y + 0.6; m.makeScale(1, h, 1).setPosition(p.x, p.y - h / 2, p.z); floor.setMatrixAt(i, m); floor.setColorAt(i, low.clone().lerp(high, (tall[c] ?? 0) / Math.max(1, top))); });
    floor.castShadow = floor.receiveShadow = true; w.floor = floor; w.cells = g.outline; w.ground.add(floor);
    for (const p of placeLabels(g)) if (!small || p.kind !== 'area') { const s = sign(p.text, p.kind === 'site' ? 2 : 0.85, p.kind === 'site' ? '#ffd23f' : '#fff4e2'), c = Math.min(g.rows - 1, Math.floor(p.y)) * g.cols + Math.min(g.cols - 1, Math.floor(p.x)); s.position.copy(stand(p.x, p.y)); s.position.y = up(c) + (p.kind === 'site' ? 1.5 : 0.7); w.ground.add(s); }
  }, [tall, g, small]);

  // Everything that moves is placed again for each picture. Nothing is drawn while nothing changes.
  useEffect(() => {
    const w = world.current; if (!w || !tall || !size) return;
    clear(w.live);
    const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: hue(color), roughness: 0.55, ...o }), put = (geo: THREE.BufferGeometry, m: THREE.Material, p: THREE.Vector3, shade = true) => { const o = new THREE.Mesh(geo, m); o.position.copy(p); o.castShadow = shade; w.live.add(o); return o; };
    const text = (key: string, make: () => THREE.Sprite) => { let s = w.sprites.get(key); if (!s) w.sprites.set(key, (s = make())); const c = s.clone(); c.material = s.material.clone(); c.material.map = s.material.map!.clone(); c.material.map.needsUpdate = true; w.live.add(c); return c; };
    for (const b of show.bars ?? []) { const h = 0.15 + b.v * 3.4, p = at(b.cell); p.y += h / 2; put(new THREE.BoxGeometry(0.72, h, 0.72), mat(b.color, { transparent: b.dim, opacity: b.dim ? 0.35 : 1, emissive: hue(b.color), emissiveIntensity: 0.25 }), p); }
    if (show.picked != null) { const p = at(show.picked); p.y += 0.06; const o = put(new THREE.RingGeometry(0.42, 0.62, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, depthTest: false }), p, false); o.rotation.x = -Math.PI / 2; o.renderOrder = 4; }
    for (const r of show.routes ?? []) if (r.cells.length > 1) { const pts = r.cells.map((c) => at(c).add(new THREE.Vector3(0, 0.22, 0))), line = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); put(new THREE.TubeGeometry(line, pts.length * 3, r.on ? 0.13 : 0.06, 6), new THREE.MeshBasicMaterial({ color: hue(US), transparent: true, opacity: r.on ? 1 : 0.55 }), new THREE.Vector3(), false); }
    for (const c of show.casts ?? []) {
      const color = c.team === 'us' ? US : FOE, p = at(c.cell); p.y += 0.5; put(new THREE.OctahedronGeometry(0.34), mat(color, { emissive: hue(color), emissiveIntensity: c.fresh ? 0.8 : 0.15 }), p);
      if (c.fresh) { const q = at(c.cell); q.y += 2.5; put(new THREE.CylinderGeometry(0.3, 0.3, 5, 14, 1, true), new THREE.MeshBasicMaterial({ color: hue(color), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }), q, false); }
    }
    for (const c of show.rings ?? []) { const p = at(c); p.y += 0.1; const o = put(new THREE.TorusGeometry(1.4, 0.09, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffffff' }), p, false); o.rotation.x = Math.PI / 2; }
    for (const p of show.pawns ?? []) {
      // A small round friend, in the family of Boo, Pe and Eka, looking where it walks.
      const o = new THREE.Group(), [dx, dy] = p.to ?? [0, 0], moving = Math.hypot(dx, dy) > 0.05, hop = moving ? Math.abs(Math.sin((p.x + p.y) * 3)) * 0.22 : 0, skin = mat(p.team === 'us' ? US : FOE);
      const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sy = 1) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.scale.y = sy; q.castShadow = true; o.add(q); };
      o.scale.setScalar(small ? 1.7 : 1.3); add(new THREE.SphereGeometry(0.56, 20, 16), skin, 0, 0.5, 0, 0.95 + hop * 0.6); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.17, 10, 8), skin, s * 0.32, 0.98, 0); add(new THREE.SphereGeometry(0.085, 10, 8), mat(INK), s * 0.2, 0.62, 0.5, 1.3); }
      o.position.copy(stand(p.x, p.y)); o.position.y += hop; o.rotation.y = moving ? Math.atan2(dx, dy) : cam.turn; w.live.add(o);
      const s = text(`${small}|${p.team}|${p.name}`, () => sign(p.name, small ? 1.5 : 1.05, p.team === 'us' ? '#bfe6ff' : '#ffc2d2')); s.position.copy(o.position); s.position.y += small ? 2.6 : 2.05;
    }
    if (show.shout) { const s = text(`!${show.shout.text}`, () => sign(show.shout!.text, 2.8, '#ffd23f', '64px "Bagel Fat One", Figtree, sans-serif')); s.position.copy(at(show.shout.cell)); s.position.y += 3.4; }
    const h = Math.round(size * 0.8), ratio = Math.min(devicePixelRatio, 2); w.renderer.setPixelRatio(ratio); w.renderer.setSize(size, h, false);
    const far = Math.max(g.cols, g.rows) * 1.72 * cam.far; w.camera.aspect = size / h; w.camera.position.set(Math.sin(cam.turn) * Math.cos(cam.tilt) * far, Math.sin(cam.tilt) * far, Math.cos(cam.turn) * Math.cos(cam.tilt) * far); w.camera.lookAt(0, 0.5, 0); w.camera.updateProjectionMatrix();
    w.camera.updateMatrixWorld();
    const labels = w.ground.children.filter((o): o is THREE.Sprite => o instanceof THREE.Sprite);
    const boxes = labels.map((s) => {
      const p = s.position.clone().applyMatrix4(w.camera.matrixWorldInverse), depth = -p.z, center = s.position.clone().project(w.camera);
      const halfWidth = s.scale.x * w.camera.projectionMatrix.elements[0] / (2 * depth) + 2 / size, halfHeight = s.scale.y * w.camera.projectionMatrix.elements[5] / (2 * depth) + 2 / h;
      return { left: center.x - halfWidth, right: center.x + halfWidth, top: center.y - halfHeight, bottom: center.y + halfHeight };
    });
    visibleLabels(boxes).forEach((visible, i) => { labels[i].visible = visible; });
    w.renderer.render(w.scene, w.camera);
  }, [show, tall, g, cam, size, small]);

  const turn = (by: number) => setCam((c) => ({ ...c, turn: c.turn + by })), zoom = (by: number) => setCam((c) => ({ ...c, far: Math.min(1.2, Math.max(0.45, c.far * by)) }));
  const move = (e: PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true; d.x = e.clientX; d.y = e.clientY; setCam((c) => ({ ...c, turn: c.turn - dx * 0.008, tilt: e.pointerType === 'touch' ? c.tilt : Math.min(1.5, Math.max(0.35, c.tilt + dy * 0.006)) }));
  };
  const lift = (e: PointerEvent) => {
    const d = drag.current, w = world.current; drag.current = null; if (!d || d.moved || !onPick || !w?.floor) return;
    const b = canvas.current!.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 }, w.camera);
    const hit = ray.intersectObject(w.floor)[0]; if (hit?.instanceId !== undefined) onPick(w.cells[hit.instanceId]);
  };
  return (
    <div className="map3d">
      <canvas ref={canvas} role="img" aria-label={label} className={onPick ? 'pick' : ''} onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={lift} onPointerCancel={() => { drag.current = null; }} />
      {(bad || !tall) && <p className="wait" role="status">{bad || 'Loading the 3D map…'}</p>}
      <div className="tokens" role="group" aria-label="Move the camera">
        <button type="button" aria-label="Turn left" onClick={() => turn(-Math.PI / 8)}>↺</button><button type="button" aria-label="Turn right" onClick={() => turn(Math.PI / 8)}>↻</button>
        <button type="button" aria-label="Closer" onClick={() => zoom(0.85)}>+</button><button type="button" aria-label="Farther" onClick={() => zoom(1 / 0.85)}>−</button>
        <button type="button" className="wide" onClick={() => setCam({ turn: 0, tilt: 1.5, far: 0.95 })}>From above</button><button type="button" className="wide" onClick={() => setCam(START)}>Reset</button>
      </div>
      <p className="small">Drag to turn the map. Heights are real, measured from where players stood. Walls are not shown, only the ground.</p>
    </div>
  );
}
