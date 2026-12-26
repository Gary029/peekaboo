// The 3D map, for the map view and the practice round.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import * as THREE from 'three';
import type { AbilityKind } from './ability-kinds.ts';
import type { AgentType } from './agent-types.ts';
import type { MapInfo } from './data.ts';
import { covers, freeLine, visibleLabels, type LabelBox } from './label-layout.ts';
import {
  abilityEffect,
  abilityMark,
  cheerHop,
  cheerUp,
  BLAST,
  FUSE,
  KNOCK,
  knockedOut,
  LIFE,
  PLANT,
  STORY,
  spikeBeat,
  spikeEffect,
  WIPE
} from './map-effects.ts';
import { animal } from './map-figures.ts';
import { Loading } from './Loading.tsx';
import { placeLabels } from './MapView';

export type View = '2d' | '3d';
let can3D: boolean | undefined;
/** Asked once: every try opens a drawing context, and a browser allows only a few. */
export const has3D = () => {
  try { return (can3D ??= !!document.createElement('canvas').getContext('webgl')); } catch { return (can3D = false); }
};

/** The switch above both maps. */
export function ViewSwitch({ view, onView }: { view: View; onView: (v: View) => void }) {
  return <div className="modes" role="group" aria-label="Map view">{(['2d', '3d'] as const).map((v) => <button key={v}
    type="button"
    aria-pressed={view === v}
    onClick={() => onView(v)}>{v === '2d' ? '2D' : '3D'}</button>)}</div>;
}

type Heights = Record<string, (number | null)[]>;
let asked: Promise<Heights> | null = null;
const heights = () => (asked ??= fetch(`${import.meta.env.BASE_URL}results/heights.json`).then((r) => (r.ok
  ? r.json()
  : Promise.reject(new Error(`${r.status}`)))).catch((e) => {
  asked = null;
  throw e;
}));

/** Column and row on the map, in squares, like the 2D map uses. */
export type Pawn = {
  x: number;
  y: number;
  team: 'us' | 'foe';
  name: string;
  to?: [number, number];
  type?: AgentType | null;
  /** seconds since this player went out */ out?: number;
  /** said beside a player who just went out */ fell?: string
};
export type Scene3D = {
  bars?: { cell: number; v: number; color: string; dim: boolean; tip?: string }[];
  picked?: number | null;
  pawns?: Pawn[];
  casts?: {
    cell: number;
    team: 'us' | 'foe';
    age: number;
    kind: AbilityKind;
    /** what it is, for the label beside the effect */ name?: string;
    short?: string;
    /** the whole story, when somebody points at it */ tip?: string;
    /** where the player who used it is now, in squares */ by?: [number, number]
  }[];
  routes?: { cells: number[]; on: boolean }[];
  rings?: number[];
  shout?: { cell: number; text: string } | null;
  /** A planted spike, standing on the square where most of them went down. */
  spike?: number | null;
  /** Seconds into the story of the spike: planted, beating, blast. */
  story?: number;
  /** One whole team is out, for this many seconds. */
  wipe?: { out: 'us' | 'foe'; age: number } | null;
  /** How fast the round is played, so an effect stays long enough to be seen. */
  speed?: number;
};
/** This three.js version mixes light in linear colours, so page colours are converted once here. */
const hue = (c: string) => new THREE.Color(c).convertSRGBToLinear();
const US = '#6cc6ff', FOE = '#ff4d7d', INK = '#1c1029', M = 4; // a square is 4 m, and height uses the same scale

/** Text that always faces the camera. */
function sign(text: string, size: number, color: string, font = '800 64px Figtree, sans-serif'): THREE.Sprite {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  x.font = font;
  c.width = Math.ceil(x.measureText(text).width) + 28;
  c.height = 92;
  x.font = font;
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = 16;
  x.strokeStyle = INK;
  x.fillStyle = color;
  x.strokeText(text, 14, 48);
  x.fillText(text, 14, 48);
  const map = new THREE.CanvasTexture(c);
  map.encoding = THREE.sRGBEncoding;
  map.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
  s.scale.set((size * c.width) / c.height, size, 1);
  s.renderOrder = 5;
  return s;
}

function clear(g: THREE.Object3D) {
  for (const o of [...g.children]) {
    clear(o);
    g.remove(o);
    if (o.userData.keep) continue;
    const m = o as THREE.Mesh & { material?: THREE.Material & { map?: THREE.Texture | null } };
    if (!(m as unknown as THREE.Sprite).isSprite) m.geometry?.dispose();
    m.material?.map?.dispose();
    m.material?.dispose?.();
  }
}

type Cam = { turn: number; tilt: number; far: number; x: number; z: number };
type World = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  ground: THREE.Group;
  live: THREE.Group;
  floor: THREE.Mesh | null;
  cells: number[];
  sprites: Map<string, THREE.Sprite>;
  now: Cam;
  goal: Cam;
  grow: number;
  grown: string;
  bars: { mesh: THREE.Mesh; base: number; h: number }[];
  frame: number;
  last: number;
  paint: () => void;
};
const START: Cam = { turn: 0.35, tilt: 0.85, far: 1, x: 0, z: 0 },
  ABOVE: Cam = { ...START, turn: 0, tilt: 1.5, far: 0.95 };
/** Ground that changes less than this between two squares is a slope; more is a drop. */
const SLOPE = 1.4 / M, BASE = -0.7;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** One still picture for each part of the spike's story, for people who asked for less motion. */
const still = (s: number) => (s < PLANT + FUSE ? PLANT : s < PLANT + FUSE + BLAST ? PLANT + FUSE + BLAST * 0.3 : STORY);

/** One smooth surface for the whole map: slopes between close heights, cliffs between far ones, and a lit edge around it. */
export function terrain(g: MapInfo, tall: (number | null)[]) {
  const pos: number[] = [],
    col: number[] = [],
    cells: number[] = [],
    edge: number[] = [],
    edgeCol: number[] = [],
    grid: number[] = [],
    inside = new Set(g.outline),
    top = Math.max(1, ...tall.map((v) => v ?? 0));
  const low = hue('#46366d'),
    high = hue('#9a86cf'),
    site = hue('#d9a441'),
    side = hue('#2f2350'),
    glow = hue('#8f6bff'),
    dark = new THREE.Color(0, 0, 0);
  const h = (c: number) => (tall[c] ?? 0) / M,
    has = (x: number, y: number) => x >= 0 && y >= 0 && x < g.cols && y < g.rows && inside.has(y * g.cols + x);
  const corner = (c: number, dx: number, dy: number) => {
    const x = c % g.cols, y = Math.floor(c / g.cols), mine = h(c);
    let sum = 0, n = 0;
    for (const cx of [x + dx - 1, x + dx]) for (const cy of [y + dy - 1, y + dy]) if (has(cx, cy)) {
      const v = h(cy * g.cols + cx);
      if (Math.abs(v - mine) < SLOPE) {
        sum += v;
        n++;
      }
    }
    return n ? sum / n : mine;
  };
  const face = (c: number, a: number[], b: number[], d: number[], e: number[], ca: THREE.Color, cb: THREE.Color) => {
    for (const v of [a, b, d, a, d, e]) pos.push(...v);
    for (const k of [ca, ca, cb, ca, cb, cb]) col.push(k.r, k.g, k.b);
    cells.push(c, c);
  };
  for (const c of g.outline) {
    const x = c % g.cols,
      y = Math.floor(c / g.cols),
      X = x - g.cols / 2,
      Z = y - g.rows / 2, [nw, ne, sw, se] = [corner(c, 0, 0), corner(c, 1, 0), corner(c, 0, 1), corner(c, 1, 1)];
    const paint = low.clone().lerp(high, (tall[c] ?? 0) / top);
    if (g.places[g.near[c]].kind === 'site') paint.lerp(site, 0.42);
    face(c, [X, nw, Z], [X, sw, Z + 1], [X + 1, se, Z + 1], [X + 1, ne, Z], paint, paint);
    // North, east, south, west: the neighbour, my two corners, and the same two corners seen from the neighbour.
    const around: [number, number, number[], number[], [number, number], [number, number]][] = [
      [x, y - 1, [X + 1, ne, Z], [X, nw, Z], [1, 1], [0, 1]],
      [x + 1, y, [X + 1, se, Z + 1], [X + 1, ne, Z], [0, 1], [0, 0]],
      [x, y + 1, [X, sw, Z + 1], [X + 1, se, Z + 1], [0, 0], [1, 0]],
      [x - 1, y, [X, nw, Z], [X, sw, Z + 1], [1, 0], [1, 1]]
    ];
    for (const [nx, ny, a, b, na, nb] of around) {
      const next = has(nx, ny),
        n = ny * g.cols + nx,
        ya = next ? corner(n, ...na) : BASE,
        yb = next ? corner(n, ...nb) : BASE;
      if (a[1] - ya > 0.01 || b[1] - yb > 0.01) face(
        c,
        a,
        b,
        [b[0], Math.min(yb, b[1]), b[2]],
        [a[0], Math.min(ya, a[1]), a[2]],
        next ? paint.clone().multiplyScalar(0.6) : side.clone().lerp(paint, 0.35),
        side
      );
      if (next) {
        if (n > c && Math.abs(a[1] - ya) < 0.05 && Math.abs(b[1] - yb) < 0.05) grid.push(
          a[0],
          a[1] + 0.012,
          a[2],
          b[0],
          b[1] + 0.012,
          b[2]
        );
        continue;
      }
      const up = 0.42, wall = [a, b, [b[0], b[1] + up, b[2]], a, [b[0], b[1] + up, b[2]], [a[0], a[1] + up, a[2]]];
      for (const v of wall) edge.push(...v);
      for (const k of [glow, glow, dark, glow, dark, dark]) edgeCol.push(k.r, k.g, k.b);
    }
  }
  const make = (p: number[], c?: number[]) => {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (c) q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return q;
  };
  const body = make(pos, col);
  body.computeVertexNormals();
  return { body, edge: make(edge, edgeCol), grid: make(grid), cells };
}

export function Map3D({ map, g, show, onPick, label }: {
  map: string;
  g: MapInfo;
  show: Scene3D;
  onPick?: (cell: number) => void;
  label: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    world = useRef<World | null>(null), [tall, setTall] = useState<(number | null)[] | null>(null), [bad, setBad] = useState(
      ''), [size, setSize] = useState(0),
    drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null), used = show.casts?.length ?? 0;
  useEffect(() => setTip(null), [used]); // another moment of the round, so other marks
  useEffect(() => {
    let live = true;
    setTall(null);
    heights().then(
      (h) => { if (live) setTall(h[map]); },
      () => { if (live) setBad('The 3D map could not be loaded. The 2D map still works.'); }
    );
    return () => { live = false; };
  }, [map]);

  useEffect(() => {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas.current!, antialias: true, alpha: true });
    } catch {
      setBad('This browser cannot show 3D. The 2D map still works.');
      return;
    }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(35, 4 / 3, 0.5, 200),
      ground = new THREE.Group(),
      live = new THREE.Group(),
      sun = new THREE.DirectionalLight(0xfff0dd, 0.95),
      back = new THREE.DirectionalLight(0xff6fb0, 0.28);
    sun.position.set(-14, 24, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
    back.position.set(16, 8, -18);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x4a3180, 0.62), sun, back, ground, live);
    const w: World = {
      renderer,
      scene,
      camera,
      ground,
      live,
      floor: null,
      cells: [],
      sprites: new Map(),
      now: { ...START, far: 1.25, turn: 0.05 },
      goal: START,
      grow: 1,
      grown: '',
      bars: [],
      frame: 0,
      last: 0,
      paint: () => {}
    };
    world.current = w;
    const see = new ResizeObserver(([e]) => setSize(Math.round(e.contentRect.width)));
    see.observe(canvas.current!.parentElement!);
    return () => {
      see.disconnect();
      cancelAnimationFrame(w.frame);
      clear(ground);
      clear(live);
      for (const s of w.sprites.values()) {
        s.material.map?.dispose();
        s.material.dispose();
      }
      renderer.dispose();
      world.current = null;
    };
  }, []);

  /** Draws until the camera and the bars have arrived, then stops, so a still map costs nothing. */
  const run = () => {
    const w = world.current;
    if (!w || w.frame) return;
    w.last = performance.now();
    const step = (time: number) => {
      const dt = Math.min(0.05, Math.max(0, (time - w.last) / 1000)),
        k = calm() ? 1 : 1 - Math.exp(-dt * 7),
        keys = ['turn', 'tilt', 'far', 'x', 'z'] as const;
      w.last = time;
      for (const n of keys) w.now[n] =
        Math.abs(w.goal[n] - w.now[n]) < 0.002 ? w.goal[n] : w.now[n] + (w.goal[n] - w.now[n]) * k;
      w.grow = calm() ? 1 : Math.min(1, w.grow + dt * 1.8);
      w.paint();
      w.frame = keys.some((n) => w.now[n] !== w.goal[n]) || w.grow < 1 ? requestAnimationFrame(step) : 0;
    };
    w.frame = requestAnimationFrame(step);
  };
  const look = (c: (now: Cam) => Cam) => {
    const w = world.current;
    if (!w) return;
    w.goal = c(w.goal);
    setTip(null);
    run();
  };

  const up = (cell: number) => (tall?.[cell] ?? 0) / M,
    at = (cell: number) => new THREE.Vector3(
      (cell % g.cols) + 0.5 - g.cols / 2,
      up(cell),
      Math.floor(cell / g.cols) + 0.5 - g.rows / 2
    );
  /** Between two squares the height changes smoothly, so a bot walks up a step and does not jump. */
  const stand = (x: number, y: number) => {
    const near = (c: number, r: number) => {
      const i = r * g.cols + c;
      return c >= 0 && c < g.cols && tall?.[i] != null ? tall[i]! / M : null;
    }, fx = x - 0.5, fy = y - 0.5, c = Math.floor(fx), r = Math.floor(fy);
    let sum = 0, all = 0;
    for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const h = near(c + dc, r + dr),
        k = (dc ? fx - c : 1 - fx + c) * (dr ? fy - r : 1 - fy + r);
      if (h !== null) {
        sum += h * k;
        all += k;
      }
    }
    return new THREE.Vector3(x - g.cols / 2, all ? sum / all : 0, y - g.rows / 2);
  };
  const small = size > 0 && size < 480; // names would cover each other
  // The ground changes only with the map.
  useEffect(() => {
    const w = world.current;
    if (!w || !tall) return;
    clear(w.ground);
    const t = terrain(g, tall),
      floor = new THREE.Mesh(
        t.body,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 })
      );
    floor.castShadow = floor.receiveShadow = true;
    w.floor = floor;
    w.cells = t.cells;
    w.ground.add(floor);
    w.ground.add(new THREE.Mesh(
      t.edge,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    ));
    w.ground.add(new THREE.LineSegments(
      t.grid,
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07 })
    ));
    for (const p of placeLabels(g)) if (!small || p.kind !== 'area') {
      const s = sign(
        p.text,
        p.kind === 'site' ? 2 : 0.85,
        p.kind === 'site' ? '#ffd23f' : '#fff4e2'
      ), c = Math.min(g.rows - 1, Math.floor(p.y)) * g.cols + Math.min(g.cols - 1, Math.floor(p.x));
      s.position.copy(stand(p.x, p.y));
      s.position.y = up(c) + (p.kind === 'site' ? 1.5 : 0.7);
      s.userData.site = p.kind === 'site';
      w.ground.add(s);
    }
    w.goal = START;
  }, [tall, g, small]);

  // Everything that moves is placed again for each picture. Nothing is drawn while nothing changes.
  useEffect(() => {
    const w = world.current;
    if (!w || !tall || !size) return;
    clear(w.live);
    w.bars = [];
    const mat = (
        color: string,
        o: THREE.MeshStandardMaterialParameters = {}
      ) => new THREE.MeshStandardMaterial({ color: hue(color), roughness: 0.55, ...o }),
      put = (
        geo: THREE.BufferGeometry,
        m: THREE.Material,
        p: THREE.Vector3,
        shade = true
      ) => {
        const o = new THREE.Mesh(geo, m);
        o.position.copy(p);
        o.castShadow = shade;
        w.live.add(o);
        return o;
      };
    const text = (key: string, make: () => THREE.Sprite) => {
      let s = w.sprites.get(key);
      if (!s) w.sprites.set(key, (s = make()));
      const c = s.clone();
      c.material = s.material.clone();
      c.material.map = s.material.map!.clone();
      c.material.map.needsUpdate = true;
      w.live.add(c);
      return c;
    };
    for (const b of show.bars ?? []) {
      const h = 0.12 + b.v * 3.4, p = at(b.cell), base = p.y;
      p.y += h / 2;
      const mesh = put(
        new THREE.CylinderGeometry(0.36, 0.42, h, 24),
        mat(
          b.color,
          {
            transparent: b.dim,
            opacity: b.dim ? 0.3 : 1,
            emissive: hue(b.color),
            emissiveIntensity: b.dim ? 0.1 : 0.35,
            roughness: 0.35
          }
        ),
        p
      );
      w.bars.push({ mesh, base, h });
      if (!b.dim) {
        const f = at(b.cell);
        f.y += 0.03;
        const o = put(
          new THREE.CircleGeometry(0.75, 28),
          new THREE.MeshBasicMaterial({
            color: hue(b.color),
            transparent: true,
            opacity: 0.12 + b.v * 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          }),
          f,
          false
        );
        o.rotation.x = -Math.PI / 2;
      }
    }
    const names: THREE.Sprite[] = [], notes: THREE.Sprite[] = []; // players, and what is happening
    const note = (says: string, p: THREE.Vector3, below: number) => {
      const s = text(
        `?${small}|${says}`,
        () => sign(says, small ? 1.35 : 0.95, '#ffe27a')
      );
      s.position.copy(p);
      s.center.set(0.5, 0.5 + below / s.scale.y);
      s.userData.y = s.center.y;
      notes.push(s);
    };
    const key = (show.bars ?? []).map((b) => `${b.cell}:${b.v.toFixed(2)}`).join();
    if (key !== w.grown) {
      w.grown = key;
      w.grow = 0;
    }
    if (show.spike != null) {
      // Our own simple spike: a dark case with a lit core, not the game's model.
      const o = new THREE.Group(),
        add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => {
          const q = new THREE.Mesh(geo, m);
          q.position.y = y;
          q.castShadow = true;
          o.add(q);
          return q;
        };
      add(new THREE.CylinderGeometry(0.34, 0.46, 0.22, 6), mat('#3a2b55'), 0.11);
      add(new THREE.CylinderGeometry(0.16, 0.26, 0.9, 6), mat('#5d4a86'), 0.65);
      add(new THREE.OctahedronGeometry(0.28), mat('#7dffcb', { emissive: hue('#2be3a0'), emissiveIntensity: 1 }), 1.35);
      const ring = add(
        new THREE.TorusGeometry(1.1, 0.05, 8, 48),
        new THREE.MeshBasicMaterial({ color: '#7dffcb', transparent: true, opacity: 0.8 }),
        0.08
      );
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = false;
      const bar = show.bars?.find((b) => b.cell === show.spike), p = at(show.spike);
      o.position.copy(p);
      o.position.y += bar ? 0.12 + bar.v * 3.4 : 0;
      w.live.add(o);
      if (show.story !== undefined) {
        const s = calm() ? still(show.story) : show.story,
          b = spikeBeat(s),
          e = spikeEffect(s),
          wide = b.size / Math.sqrt(b.flat),
          big = small ? 1.7 : 1.35;
        ring.visible = false;
        o.visible = b.there;
        o.position.y += b.up;
        o.scale.set(wide * big, b.size * b.flat * big, wide * big);
        e.position.copy(p);
        e.scale.setScalar(big);
        w.live.add(e);
        if (s < PLANT + FUSE + BLAST) note(s < PLANT + 1.2 ? 'Spike planted' : s < PLANT + FUSE
          ? 'Beeps faster and faster'
          : 'Explosion', p, 3.1);
      }
    }
    if (show.picked != null) {
      const p = at(show.picked);
      p.y += 0.06;
      const o = put(
        new THREE.RingGeometry(0.5, 0.68, 4, 1, Math.PI / 4),
        new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, depthTest: false }),
        p,
        false
      );
      o.rotation.x = -Math.PI / 2;
      o.renderOrder = 4;
    }
    for (const r of show.routes ?? []) if (r.cells.length > 1) {
      const pts = r.cells.map((c) => at(c).add(new THREE.Vector3(0, 0.22, 0))),
        line = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      put(
        new THREE.TubeGeometry(line, pts.length * 3, r.on ? 0.13 : 0.06, 6),
        new THREE.MeshBasicMaterial({ color: hue(US), transparent: true, opacity: r.on ? 1 : 0.55 }),
        new THREE.Vector3(),
        false
      );
    }
    const turning: THREE.Object3D[] = []; // effects and players standing still face the camera, also while it turns
    for (const c of show.casts ?? []) {
      // The effect plays around the player for a moment, then a small mark stays on the ground.
      const color = c.team === 'us' ? US : FOE,
        a = c.age / (LIFE[c.kind] * Math.max(1, show.speed ?? 1)),
        o = a < 1 ? abilityEffect(c.kind, color, calm() ? 0.35 : a) : abilityMark(c.kind, color);
      o.position.copy(at(c.cell));
      o.scale.setScalar(a < 1 ? (small ? 2.3 : 1.9) : small ? 1.7 : 1.3);
      o.rotation.y = w.now.turn;
      turning.push(o);
      w.live.add(o);
      if (a < 1 && c.by) {
        // The player walks on while the effect plays, so a line shows whose it was.
        const from = stand(...c.by), to = at(c.cell), far = from.distanceTo(to);
        if (far > 0.8) {
          from.y += 0.7;
          to.y += 0.3;
          const top = from.clone().lerp(to, 0.5);
          top.y += 0.6 + far * 0.25;
          put(
            new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, top, to), 16, small ? 0.13 : 0.09, 6),
            new THREE.MeshBasicMaterial({ color: hue(color), transparent: true, opacity: 0.9 }),
            new THREE.Vector3(),
            false
          );
        }
      }
      if (c.name && c.age < Math.max(2, LIFE[c.kind]) * Math.max(1, show.speed ?? 1)) note(
        (small && c.short) || c.name,
        o.position,
        small ? 2.8 : 2.2
      );
    }
    notes.reverse(); // the newest one gets its place first
    for (const c of show.rings ?? []) {
      const p = at(c);
      p.y += 0.1;
      const o = put(
        new THREE.TorusGeometry(1.4, 0.09, 8, 40),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
        p,
        false
      );
      o.rotation.x = Math.PI / 2;
    }
    const wiped = show.wipe && show.wipe.age < WIPE * Math.max(1, show.speed ?? 1) ? {
      ...show.wipe,
      a: calm() ? 0.35 : show.wipe.age / (WIPE * Math.max(1, show.speed ?? 1))
    } : null;
    let cheering = 0;
    for (const p of show.pawns ?? []) {
      // The animal of the agent's type on a ring in the team's colour, or a plain round friend when there is no agent. It looks where it walks.
      const o = new THREE.Group(),
        type = p.type, [dx, dy] = p.to ?? [0, 0],
        down = p.out === undefined ? 0 : calm() ? 1 : Math.min(1, p.out / (0.45 * Math.max(1, show.speed ?? 1))),
        happy = !!wiped && wiped.out !== p.team && p.out === undefined,
        moving = !down && Math.hypot(dx, dy) > 0.05,
        hop = happy && !calm() ? cheerHop(wiped!.a, cheering++) : moving
          ? Math.abs(Math.sin((p.x + p.y) * 3)) * 0.22
          : 0,
        skin = mat(p.team === 'us' ? US : FOE);
      const add = (
        geo: THREE.BufferGeometry,
        m: THREE.Material,
        x: number,
        y: number,
        z: number,
        sy = 1
      ) => {
        const q = new THREE.Mesh(geo, m);
        q.position.set(x, y, z);
        q.scale.y = sy;
        q.castShadow = true;
        o.add(q);
      };
      o.scale.setScalar(small ? 1.7 : 1.3);
      if (type) {
        const a = animal(type);
        a.scale.set(1 - hop * 0.3, 1 + hop * 0.5, 1 - hop * 0.3);
        o.add(a);
        const r = new THREE.Mesh(
          new THREE.TorusGeometry(0.72, 0.085, 8, 36),
          new THREE.MeshBasicMaterial({ color: hue(p.team === 'us' ? US : FOE) })
        );
        r.rotation.x = Math.PI / 2;
        r.position.y = 0.08 - hop / o.scale.y;
        o.add(r);
      } else {
        add(new THREE.SphereGeometry(0.56, 20, 16), skin, 0, 0.5, 0, 0.95 + hop * 0.6);
        for (const s of [-1, 1]) {
          add(new THREE.SphereGeometry(0.17, 10, 8), skin, s * 0.32, 0.98, 0);
          add(new THREE.SphereGeometry(0.085, 10, 8), mat(INK), s * 0.2, 0.62, 0.5, 1.3);
        }
      }
      o.position.copy(stand(p.x, p.y));
      o.position.y += hop;
      o.rotation.y = moving ? Math.atan2(dx, dy) : w.now.turn;
      if (!moving) turning.push(o);
      w.live.add(o);
      if (happy) {
        const e = cheerUp(p.team === 'us' ? US : FOE, wiped!.a);
        e.position.copy(o.position);
        e.position.y -= hop;
        e.scale.setScalar(small ? 1.7 : 1.3);
        w.live.add(e);
      }
      if (down) {
        // Out: the figure rolls onto its back and stays there. For a moment a ring, dust, stars and a line of text show it.
        o.rotation.order = 'YXZ';
        o.rotation.x = (-Math.PI / 2) * (1 - (1 - down) ** 3);
        o.position.y += 0.35 * down;
        const a = p.out! / (KNOCK * Math.max(1, show.speed ?? 1));
        if (a < 1) {
          const e = knockedOut(p.team === 'us' ? US : FOE, calm() ? 0.35 : a);
          e.position.copy(o.position);
          e.scale.setScalar(small ? 2.1 : 1.7);
          w.live.add(e);
          if (p.fell) {
            note(p.fell, o.position, small ? 2.6 : 2);
            notes.unshift(notes.pop()!); // it matters more than an ability, so it gets its place first
          }
        }
      }
      const s = text(
        `${small}|${p.team}|${p.name}`,
        () => sign(p.name, small ? 1.5 : 1.05, p.team === 'us' ? '#bfe6ff' : '#ffc2d2')
      );
      s.position.copy(o.position);
      s.userData.y = 0.5;
      names.push(s);
      if (down) s.material.opacity = 0.45;
      s.position.y += down ? (small ? 1.9 : 1.5) : type ? (small ? 3.0 : 2.35) : small ? 2.6 : 2.05;
    }
    if (show.shout) {
      const s = text(
        `!${show.shout.text}`,
        () => sign(show.shout!.text, 2.8, '#ffd23f', '64px "Bagel Fat One", Figtree, sans-serif')
      );
      s.position.copy(at(show.shout.cell));
      s.position.y += 3.4;
    }
    w.paint = () => {
      const h = Math.round(size * 0.8),
        ratio = Math.min(devicePixelRatio, 2), { turn, tilt, far: near, x, z } = w.now,
        ease = 1 - (1 - w.grow) ** 3;
      if (w.renderer.getPixelRatio() !== ratio) w.renderer.setPixelRatio(ratio);
      const is = w.renderer.getSize(new THREE.Vector2());
      if (is.x !== size || is.y !== h) w.renderer.setSize(size, h, false);
      for (const o of turning) o.rotation.y = turn;
      for (const b of w.bars) {
        const s = Math.max(0.02, ease);
        b.mesh.scale.y = s;
        b.mesh.position.y = b.base + (b.h * s) / 2;
      }
      const far = Math.max(g.cols, g.rows) * 1.6 * near;
      w.camera.aspect = size / h;
      w.camera.position.set(
        x + Math.sin(turn) * Math.cos(tilt) * far,
        Math.sin(tilt) * far,
        z + Math.cos(turn) * Math.cos(tilt) * far
      );
      w.camera.lookAt(x, -0.9, z);
      w.camera.updateProjectionMatrix();
      w.camera.updateMatrixWorld();
      const labels = w.ground.children.filter((o): o is THREE.Sprite => o instanceof THREE.Sprite);
      const LINE = 0.72, boxOf = (s: THREE.Sprite, tight = 1): LabelBox => { // the letters fill about 0.72 of the picture's height
        const p = s.position.clone().applyMatrix4(w.camera.matrixWorldInverse),
          depth = -p.z,
          center = s.position.clone().project(w.camera);
        const halfWidth = s.scale.x * w.camera.projectionMatrix.elements[0] / (2 * depth) + 2 / size,
          high = s.scale.y * w.camera.projectionMatrix.elements[5] / depth,
          halfHeight = (high / 2) * tight + (tight === 1 ? 2 / h : 0),
          y = center.y + (0.5 - s.center.y) * high;
        return { left: center.x - halfWidth, right: center.x + halfWidth, top: y - halfHeight, bottom: y + halfHeight };
      };
      // Player names move up and effect names move down when they would cover another. Then place names give way.
      const taken: LabelBox[] = [], letters = labels.filter((s) => s.userData.site).map((s) => boxOf(s, LINE));
      for (const [list, way] of [[names, 1], [notes, -1]] as const) for (const s of list) {
        s.center.y = s.userData.y;
        const n = freeLine(boxOf(s, LINE), way === 1 ? taken : [...taken, ...letters], way);
        s.visible = n !== null || way === 1;
        s.center.y -= (n ?? 0) * LINE;
        if (s.visible) taken.push(boxOf(s, LINE));
      }
      const boxes = labels.map((s) => boxOf(s)), home = show.spike != null ? at(show.spike) : null;
      visibleLabels(boxes).forEach((visible, i) => {
        const s = labels[i];
        s.visible = visible && (s.userData.site
          ? !(show.story !== undefined && home && s.position.distanceTo(home) < 5)
          : !taken.some((t) => covers(t, boxes[i])));
      });
      w.renderer.render(w.scene, w.camera);
    };
    w.paint();
    run();
  }, [show, tall, g, size, small]);

  const turn = (by: number) => look((c) => ({ ...c, turn: c.turn + by })),
    zoom = (by: number) => look((c) => ({ ...c, far: Math.min(1.2, Math.max(0.35, c.far * by)) }));
  const hit = (e: PointerEvent) => {
    const w = world.current;
    if (!w?.floor) return null;
    const b = canvas.current!.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(
      { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 },
      w.camera
    );
    const bar = ray.intersectObjects(w.bars.map((x) => x.mesh))[0],
      n = bar ? w.bars.findIndex((x) => x.mesh === bar.object) : -1;
    if (n >= 0) return show.bars![n].cell;
    const f = ray.intersectObject(w.floor)[0]?.faceIndex;
    return f == null ? null : w.cells[f];
  };
  /** The effect or mark under the pointer, with a little room around it for a finger. */
  const about = (e: PointerEvent) => {
    const w = world.current, b = canvas.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (!w) return null;
    let best: { x: number; y: number; text: string } | null = null, close = e.pointerType === 'touch' ? 34 : 24;
    for (const c of show.casts ?? []) {
      if (!c.tip) continue;
      const p = at(c.cell).project(w.camera),
        px = ((p.x + 1) / 2) * b.width,
        py = ((1 - p.y) / 2) * b.height,
        far = Math.hypot(px - x, py - y);
      if (far <= close) {
        close = far;
        best = { x: Math.min(b.width - 125, Math.max(125, px)), y: py, text: c.tip };
      }
    }
    return best;
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) {
      if (e.pointerType === 'touch') return;
      if (!show.bars) {
        setTip(about(e));
        return;
      }
      const c = hit(e),
        b = canvas.current!.getBoundingClientRect(),
        said = c === null ? undefined : show.bars.find((x) => x.cell === c)?.tip;
      setTip(said ? { x: e.clientX - b.left, y: e.clientY - b.top, text: said } : null);
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    d.x = e.clientX;
    d.y = e.clientY;
    look((c) => ({
      ...c,
      turn: c.turn - dx * 0.008,
      tilt: e.pointerType === 'touch' ? c.tilt : Math.min(1.5, Math.max(0.35, c.tilt + dy * 0.006))
    }));
  };
  const lift = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const said = about(e);
    setTip(said);
    if (!onPick || (said && e.pointerType === 'touch')) return;
    const c = hit(e);
    if (c !== null) onPick(c);
  };
  const sites = g.places.filter((p) => p.kind === 'site').sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="map3d">
      <div className="stage3d">
        <canvas ref={canvas}
          role="img"
          aria-label={label}
          className={onPick ? 'pick' : ''}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY, moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={lift}
          onPointerCancel={() => { drag.current = null; }}
          onPointerLeave={(e) => { if (e.pointerType !== 'touch') setTip(null); }} />
        {tip && <span className={`tip${show.bars ? '' : ' long'}${tip.y < 90 ? ' under' : ''}`}
          style={{ left: tip.x, top: tip.y }}>{tip.text}</span>}
      </div>
      {bad ? <p className="wait" role="status">{bad}</p> : !tall && <Loading text="Loading the 3D map…" />}
      <div className="tokens" role="group" aria-label="Move the camera">
        <button type="button" className="wide" onClick={() => look(() => START)}>Whole map</button>
        {sites.map((p) => <button key={p.name}
          type="button"
          className="wide"
          aria-label={`Look at ${p.name}`}
          onClick={() => look((c) => ({
            ...c,
            tilt: 0.8,
            far: 0.45,
            x: p.col - g.cols / 2,
            z: p.row - g.rows / 2
          }))}>{p.name[0]}</button>)}
        <button type="button" className="wide" onClick={() => look(() => ABOVE)}>From above</button>
        <button type="button" aria-label="Turn left" onClick={() => turn(-Math.PI / 8)}>↺</button>
        <button type="button" aria-label="Turn right" onClick={() => turn(Math.PI / 8)}>↻</button>
        <button type="button" aria-label="Closer" onClick={() => zoom(0.8)}>+</button>
        <button type="button" aria-label="Farther" onClick={() => zoom(1.25)}>−</button>
      </div>
      <p className="small">Drag to turn the map. Heights are measured from where players stood. Gold ground is a bomb
        site. Walls are not shown.</p>
    </div>
  );
}
