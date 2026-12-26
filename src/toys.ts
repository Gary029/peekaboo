// The small 3D figures: four animals, one for each agent type (built in mochi.js, on the same body as Pe, Eka and Boo),
// and six toy blasters, one for each kind of gun. All are our own designs. They do not copy VALORANT's agents, guns or skins.
import * as THREE from 'three';
import './three-global';
import './mochi.js';
import type { AgentType } from './agent-types.ts';
import type { GunKind } from './gun-kinds.ts';

export type ToyKind = AgentType | GunKind;
/** The animals' names. The type's own name always stands next to them on screen. */
export const CREW: Record<AgentType, string> = {
  Duelist: 'Bonk',
  Initiator: 'Peep',
  Controller: 'Puff',
  Sentinel: 'Dome'
};

type At = [x: number, y: number, z: number];
type Rig = {
  time(): number;
  run(to: number, value: number, o: (t: number) => { look?: number[] | null; act: number }): void
};
const mochi = () => window.Mochi as unknown as { rig(g: THREE.Group, kind: string): Rig };

// The mascots' own colours, so the blasters belong to the same family.
const DARK = '#33233f',
  CREAM = '#fff3e0',
  CORAL = '#ff7d6c',
  AMBER = '#f7b267',
  PURPLE = '#8570b5',
  BLUE = '#4fa3ff',
  PINK = '#ff5c86',
  YELLOW = '#ffd23f';
const mat = (
  hex: string,
  rough = 0.62
) => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), roughness: rough });
const add = (
  g: THREE.Object3D,
  geo: THREE.BufferGeometry,
  hex: string,
  at: At,
  rough?: number
) => {
  const o = new THREE.Mesh(geo, mat(hex, rough));
  o.position.set(...at);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
};
const SPHERE = new THREE.SphereGeometry(1, 48, 32);
const ball = (g: THREE.Object3D, hex: string, at: At, size: At, rough?: number) => {
  const o = add(
    g,
    SPHERE,
    hex,
    at,
    rough
  );
  o.scale.set(...size);
  return o;
};
/** A ball pushed out towards a box: soft all over, like a cushion. */
const pillow = (() => {
  const g = new THREE.SphereGeometry(1, 64, 48),
    p = g.attributes.position,
    f = (v: number) => Math.sign(v) * Math.abs(v) ** 0.55;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)), f(p.getY(i)), f(p.getZ(i)));
  g.computeVertexNormals();
  return g;
})();
const cushion = (g: THREE.Object3D, hex: string, at: At, size: At, tilt = 0) => {
  const o = add(g, pillow, hex, at);
  o.scale.set(...size);
  o.rotation.z = tilt;
  return o;
};
/** A thick tube with round ends, along the length of the toy. */
const roll = (g: THREE.Object3D, hex: string, x: number, y: number, r: number, long: number, rough?: number) => {
  const q: THREE.Vector2[] = [], e = Math.min(r * 0.7, long / 2);
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI / 2;
    q.push(new THREE.Vector2(Math.max(1e-4, r - e + e * Math.sin(a)) * (i ? 1 : 0.001), e - e * Math.cos(a)));
  }
  for (let i = 10; i >= 0; i--) q.push(new THREE.Vector2(q[i].x, long - q[i].y));
  const o = add(g, new THREE.LatheGeometry(q, 36), hex, [x, y, 0], rough);
  o.rotation.z = -Math.PI / 2;
  return o;
};

export const GUNS: Record<GunKind, (g: THREE.Group) => void> = {
  pistol(g) {
    cushion(g, PURPLE, [-0.5, -0.5, 0], [0.3, 0.56, 0.27], -0.2);
    cushion(g, YELLOW, [0, 0.2, 0], [0.95, 0.42, 0.4]);
    roll(g, DARK, 0.85, 0.26, 0.2, 0.36, 0.45);
    ball(g, PINK, [0.62, 0.64, 0], [0.12, 0.12, 0.12]);
    ball(g, PINK, [0.02, -0.3, 0], [0.11, 0.17, 0.11]);
  },
  smg(g) {
    cushion(g, PURPLE, [-0.6, -0.5, 0], [0.26, 0.5, 0.25], -0.18);
    cushion(g, PINK, [0.38, -0.55, 0], [0.24, 0.62, 0.23], 0.12);
    cushion(g, PURPLE, [-1.08, 0.2, 0], [0.42, 0.24, 0.24]);
    cushion(g, BLUE, [0, 0.22, 0], [0.98, 0.46, 0.42]);
    roll(g, DARK, 0.88, 0.26, 0.2, 0.55, 0.45);
    cushion(g, YELLOW, [-0.05, 0.72, 0], [0.36, 0.14, 0.17]);
  },
  shotgun(g) {
    cushion(g, PURPLE, [-1.12, -0.12, 0], [0.62, 0.28, 0.27], 0.3);
    for (const y of [0.42, 0.06]) {
      roll(g, AMBER, 0.2, y, 0.21, 1.6);
      roll(g, DARK, 1.72, y, 0.16, 0.14, 0.45);
    }
    cushion(g, CORAL, [-0.2, 0.18, 0], [0.76, 0.48, 0.44]);
    cushion(g, PURPLE, [1.0, 0.02, 0], [0.38, 0.2, 0.3]);
    ball(g, YELLOW, [-0.3, -0.36, 0], [0.11, 0.16, 0.11]);
  },
  rifle(g) {
    cushion(g, PURPLE, [-1.12, 0.06, 0], [0.56, 0.28, 0.26], 0.06);
    cushion(g, PURPLE, [-0.52, -0.42, 0], [0.22, 0.44, 0.23], -0.24);
    cushion(g, YELLOW, [0.26, -0.5, 0], [0.24, 0.56, 0.22], 0.26);
    roll(g, AMBER, 0.6, 0.24, 0.27, 0.85);
    roll(g, DARK, 1.36, 0.24, 0.15, 0.5, 0.45);
    roll(g, DARK, 1.7, 0.24, 0.2, 0.24, 0.45);
    cushion(g, CORAL, [0, 0.2, 0], [0.9, 0.42, 0.4]);
    cushion(g, BLUE, [0, 0.68, 0], [0.3, 0.15, 0.16]);
  },
  sniper(g) {
    cushion(g, PINK, [-1.2, -0.04, 0], [0.55, 0.32, 0.26], 0.12);
    cushion(g, PINK, [-0.62, -0.42, 0], [0.2, 0.4, 0.22], -0.24);
    roll(g, YELLOW, 0.5, 0.12, 0.16, 1.5);
    roll(g, PINK, 1.86, 0.12, 0.23, 0.36);
    cushion(g, PURPLE, [-0.15, 0.1, 0], [0.88, 0.38, 0.38]);
    roll(g, DARK, -0.66, 0.74, 0.21, 0.95, 0.45);
    roll(g, BLUE, 0.1, 0.74, 0.28, 0.32, 0.35);
    roll(g, BLUE, -0.8, 0.74, 0.25, 0.22, 0.35);
    ball(g, DARK, [-0.2, 0.5, 0], [0.12, 0.14, 0.12], 0.45);
  },
  heavy(g) {
    cushion(g, PURPLE, [-1.12, 0.12, 0], [0.42, 0.3, 0.28]);
    const drum = add(g, new THREE.SphereGeometry(1, 48, 32), YELLOW, [0.1, -0.5, 0]);
    drum.scale.set(0.54, 0.54, 0.34);
    ball(g, CORAL, [0.1, -0.56, 0.31], [0.18, 0.18, 0.05]);
    roll(g, DARK, 0.7, 0.26, 0.19, 1.1, 0.45);
    for (const x of [0.92, 1.2, 1.48]) roll(g, PINK, x, 0.26, 0.27, 0.17);
    cushion(g, BLUE, [-0.08, 0.24, 0], [0.98, 0.5, 0.46]);
    const h = add(g, new THREE.TorusGeometry(0.27, 0.075, 14, 32, Math.PI), DARK, [-0.1, 0.68, 0], 0.45);
    h.scale.y = 0.9;
    ball(g, CREAM, [0.62, 0.56, 0.3], [0.08, 0.08, 0.05]);
  },
};

const SIZE = 256, LONG = 1.5;
type Made = { group: THREE.Group; pose(act: number): void; animal: boolean };
let shared: {
  r: THREE.WebGLRenderer;
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  back: THREE.DirectionalLight
} | null = null;
const made = new Map<ToyKind, Made>();

/** One hidden 3D canvas draws every toy, because browsers allow only a few 3D canvases on a page. Light and shadow as in mochi.js. */
function stage() {
  if (shared) return shared;
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true }),
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(20, 1, 0.1, 60);
  r.outputEncoding = THREE.sRGBEncoding;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.setSize(SIZE, SIZE, false);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9c4, 0.62));
  const key = new THREE.DirectionalLight(0xfff4e6, 0.7);
  key.position.set(-1.8, 9, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 1, far: 20 });
  key.shadow.normalBias = 0.04;
  key.shadow.radius = 5;
  scene.add(key);
  const back = new THREE.DirectionalLight(0x4fa3ff, 0.75);
  back.position.set(4, 4, -5);
  scene.add(back);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.ShadowMaterial({ opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  return (shared = { r, scene, cam, back });
}

function make(kind: ToyKind): Made {
  let m = made.get(kind);
  if (m) return m;
  const group = new THREE.Group();
  if (kind in CREW) {
    // The bodies are moved by springs, so they run forward in time and never jump back.
    const rig = mochi().rig(group, CREW[kind as AgentType].toLowerCase()), rest = { look: [0, 0], act: -1 };
    let last = 0;
    rig.run(2.2, 0, () => rest);
    group.rotation.y = -0.22;
    m = {
      group, animal: true, pose(act) {
        if (act <= 0) return;
        if (act < last) last = 0;
        const from = rig.time(), was = last;
        rig.run(from + act - was, 0, (t) => ({ look: [0, 0], act: was + t - from }));
        last = act;
      }
    };
  } else {
    const toy = new THREE.Group(), lift = new THREE.Group();
    GUNS[kind as GunKind](toy);
    const s = new THREE.Box3().setFromObject(toy).getBoundingSphere(new THREE.Sphere()), k = 1.32 / s.radius;
    toy.position.copy(s.center).multiplyScalar(-1);
    lift.add(toy);
    lift.scale.setScalar(k);
    group.add(lift);
    // A small kick back, a squash and a wobble, dying away like the mascots' springs.
    m = {
      group,
      animal: false,
      pose(act) {
        const u = act / LONG,
          fade = u > 0 && u < 1 ? Math.exp(-3.4 * act) * (1 - u) : 0,
          w = Math.sin(act * 15) * fade;
        lift.scale.set(k * (1 - 0.13 * w), k * (1 + 0.13 * w), k * (1 + 0.06 * w));
        lift.position.set(-0.22 * w, 1.14 + 0.12 * Math.abs(w), 0);
        lift.rotation.set(0.1, -0.42, 0.14 + 0.2 * w);
      }
    };
  }
  m.pose(0);
  made.set(kind, m);
  return m;
}

function render(kind: ToyKind, act: number) {
  const { r, scene, cam, back } = stage(), m = make(kind);
  m.pose(act);
  back.color.set(m.animal ? 0xffd23f : 0x4fa3ff);
  if (m.animal) {
    cam.position.set(0, 2.6, 9.4);
    cam.lookAt(0, 1.16, 0);
  } else {
    cam.position.set(0, 2.2, 8.6);
    cam.lookAt(0, 1.08, 0);
  }
  scene.add(m.group);
  r.render(scene, cam);
  scene.remove(m.group);
  return r.domElement;
}

// Every picture of the same toy moves together, so one 3D drawing serves them all.
const shown = new Map<ToyKind, Set<HTMLCanvasElement>>(), playing = new Set<ToyKind>();
const copy = (from: HTMLCanvasElement, to: Iterable<HTMLCanvasElement>) => {
  for (const c of to) {
    if (c.width !== SIZE) c.width = c.height = SIZE;
    const x = c.getContext('2d')!;
    x.clearRect(0, 0, SIZE, SIZE);
    x.drawImage(from, 0, 0);
  }
};

/** Puts a toy on a normal canvas. Throws when the browser has no 3D. */
export function showToy(canvas: HTMLCanvasElement, kind: ToyKind) {
  const pic = playing.has(kind) ? null : render(kind, 0);
  let set = shown.get(kind);
  if (!set) shown.set(kind, (set = new Set()));
  set.add(canvas);
  if (pic) copy(pic, [canvas]);
}

export const hideToy = (canvas: HTMLCanvasElement, kind: ToyKind) => { shown.get(kind)?.delete(canvas); };

/** The toy's little move: a hop for the animals, a kick for the blasters. */
export function playToy(kind: ToyKind) {
  if (playing.has(kind)) return;
  playing.add(kind);
  const from = performance.now(), step = (now: number) => {
    const act = Math.max(0, now - from) / 1000, set = shown.get(kind);
    if (!set?.size) {
      playing.delete(kind);
      return;
    }
    copy(render(kind, Math.min(act, LONG + 0.6)), set);
    if (act < LONG + 0.6) requestAnimationFrame(step); else playing.delete(kind);
  };
  requestAnimationFrame(step);
}
