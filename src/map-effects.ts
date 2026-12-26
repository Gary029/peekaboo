// Short effects on the 3D map: what an ability mainly does, a player going out, the spike and its blast. Every picture is worked out
// from the age alone, so the time slider can jump anywhere and always shows the same thing. Our own simple toy shapes.
// No strobing: each effect gets brighter at most once, and parts shrink away instead of flickering.
import * as THREE from 'three';
import type { AbilityKind } from './ability-kinds.ts';

/** Seconds an ability effect lasts on screen. Long enough to notice it, find the player and read the name. */
export const LIFE: Record<AbilityKind, number> = {
  smoke: 3,
  flash: 2,
  wall: 2.8,
  trap: 2.4,
  scout: 2.6,
  burn: 2.6,
  other: 2.2
};
/** How long the map keeps moving after somebody goes out while the clock stands still. */
export const REST = 3;
export const KNOCK = 2.2, WIPE = 2.6, PLANT = 0.8, FUSE = 5, BLAST = 2.6, AFTER = 1.2;
export const STORY = PLANT + FUSE + BLAST + AFTER;

const keep = <T, >(make: () => T) => {
  let v: T | undefined;
  return () => (v ??= make());
};
const GEO = {
  puff: keep(() => new THREE.IcosahedronGeometry(1, 2)),
  ball: keep(() => new THREE.SphereGeometry(1, 14, 10)),
  cone: keep(() => new THREE.LatheGeometry([
    [0.001, -1],
    [0.7, -0.88],
    [1, -0.55],
    [0.92, -0.15],
    [0.55, 0.3],
    [0.2, 0.7],
    [0.001, 1]
  ].map(([x, y]) => new THREE.Vector2(x, y)), 14)),
  block: keep(() => new THREE.BoxGeometry(1, 1, 1)),
  ring: keep(() => new THREE.TorusGeometry(1, 0.07, 8, 40)),
  dome: keep(() => new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
  star: keep(() => {
    const s = new THREE.Shape(Array.from(
        { length: 10 },
        (_, i) => {
          const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 1;
          return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
        }
      )),
      g = new THREE.ExtrudeGeometry(
        s,
        { depth: 0.22, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }
      );
    g.translate(0, 0, -0.11);
    return g;
  }),
};
const paints = new Map<string, THREE.Material>();
const paint = (color: string, glow = 0.35) => {
  const k = `${color}${glow}`;
  let m = paints.get(k);
  if (!m) {
    const c = new THREE.Color(color).convertSRGBToLinear();
    paints.set(
      k,
      (m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: glow, roughness: 0.7 }))
    );
  }
  return m;
};
type Size = number | [number, number, number];

function group() {
  const g = new THREE.Group();
  const add = (
    geo: keyof typeof GEO,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    size: Size,
    turn?: [number, number, number]
  ) => {
    const [a, b, c] = typeof size === 'number' ? [size, size, size] : size;
    if (Math.min(a, b, c) < 0.004) return;
    const o = new THREE.Mesh(GEO[geo](), m);
    o.userData.keep = true;
    o.position.set(x, y, z);
    o.scale.set(a, b, c);
    if (turn) o.rotation.set(...turn);
    g.add(o);
  };
  return { g, add };
}

const clamp = (v: number) => Math.min(1, Math.max(0, v)),
  out = (a: number) => 1 - (1 - clamp(a)) ** 3,
  part = (a: number, from: number, to: number) => clamp((a - from) / (to - from));
/** Up quickly, then away. */
const pop = (a: number, up: number, down: number) => out(part(a, 0, up)) * (1 - part(a, down, 1) ** 2);
const FLAT: [number, number, number] = [Math.PI / 2, 0, 0],
  round = (i: number, n: number, r: number, from = 0) => {
    const a = from + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  };

/** The effect around the player who used an ability. `age` runs from 0 to 1. The front is +z. The size says nothing about the real area. */
export function abilityEffect(kind: AbilityKind, team: string, age: number): THREE.Group {
  const { g, add } = group(), a = clamp(age), base = pop(a, 0.2, 0.6);
  add('ring', paint(team, 0.6), 0, 0.07, 0, [0.95 * base, 0.95 * base, 0.6], FLAT);
  if (kind === 'smoke') for (let i = 0; i < 9; i++) {
    const [x, z] = round(i, 9, 0.35 + 0.5 * out(a * 2), i % 2),
      s = (0.3 + 0.1 * ((i * 7) % 3)) * out(a * 4) * (1 - part(a, 0.45 + (i % 4) * 0.07, 0.78 + (i % 4) * 0.07) ** 2);
    add('puff', paint(i % 3 ? '#ded6f5' : '#c3b6e8', 0.12), x, 0.35 + (i % 3) * 0.3 + a * 0.55, z, s);
  }
  if (kind === 'flash') {
    const s = pop(a, 0.2, 0.35);
    add('star', paint('#fff0b8', 0.7), 0, 1.5, 0.5, 0.52 * s, [0, 0, a * 0.5]);
    for (let i = 0; i < 8; i++) {
      const [x, y] = round(i, 8, 0.7 + 0.45 * out(a));
      add(
        'block',
        paint('#ffe27a', 0.6),
        x,
        1.5 + y,
        0.45,
        [0.34 * s, 0.07 * s, 0.07 * s],
        [0, 0, (i / 8) * Math.PI * 2]
      );
    }
  }
  if (kind === 'wall') for (let i = 0; i < 7; i++) {
    const at = (i - 3) * 0.3,
      up = part(a, i * 0.05, 0.25 + i * 0.05),
      h = 1.05 * (out(up) + 0.14 * Math.sin(up * Math.PI)) * (1 - part(a, 0.72, 1) ** 2);
    add(
      'block',
      paint(i % 2 ? '#8fe3c4' : '#6fd0ae', 0.15),
      at,
      h / 2,
      1.05 - at * at * 0.25,
      [0.27, h, 0.24],
      [0, at * 0.5, 0]
    );
  }
  if (kind === 'trap') {
    const fall = out(part(a, 0, 0.3)),
      gone = 1 - part(a, 0.8, 1) ** 2,
      flat = 1 - 0.35 * Math.sin(part(a, 0.28, 0.5) * Math.PI);
    add(
      'dome',
      paint('#ffc24d', 0.25),
      0,
      0.05 + 1.3 * (1 - fall),
      1.05,
      [0.36 * gone / Math.sqrt(flat), 0.34 * flat * gone, 0.36 * gone / Math.sqrt(flat)]
    );
    add('ball', paint('#ff7d4d', 0.6), 0, 0.42 * flat + 1.3 * (1 - fall), 1.05, 0.1 * gone);
    const close = part(a, 0.3, 0.75);
    if (close > 0 && close < 1) add(
      'ring',
      paint('#ffc24d', 0.6),
      0,
      0.1,
      1.05,
      [1 - 0.55 * out(close), 1 - 0.55 * out(close), 0.7],
      FLAT
    );
  }
  if (kind === 'scout') for (let i = 0; i < 3; i++) {
    const b = part(a, i * 0.18, 0.64 + i * 0.18);
    if (b > 0 && b < 1) {
      const r = 0.35 + 0.95 * out(b);
      add('ring', paint('#7df0ff', 0.7), 0, 0.25 + i * 0.35, 0, [r, r, 1.1 * (1 - b * b)], FLAT);
    }
  }
  if (kind === 'burn') {
    for (let i = 0; i < 7; i++) {
      const [x, z] = round(i, 7, 0.82),
        b = part(a, (i % 3) * 0.09, 0.8 + (i % 3) * 0.09),
        h = Math.sin(b * Math.PI) * (0.48 + 0.14 * (i % 2));
      add('cone', paint('#ff8a3d', 0.55), x, h, z, [0.27 * Math.sqrt(h * 2), h, 0.27 * Math.sqrt(h * 2)]);
      add(
        'cone',
        paint('#ffd75e', 0.7),
        x * 1.2,
        h * 0.6,
        z * 1.2 + 0.08,
        [0.16 * Math.sqrt(h * 2), h * 0.58, 0.16 * Math.sqrt(h * 2)]
      );
    }
    for (let i = 0; i < 6; i++) {
      const [x, z] = round(i, 6, 0.4 + 0.75 * a, 0.5);
      add('ball', paint('#ffd75e', 0.7), x, 0.3 + 3.2 * a - 2.6 * a * a, z, 0.09 * (1 - a));
    }
  }
  if (kind === 'other') for (let i = 0; i < 6; i++) {
    const [x, z] = round(i, 6, 0.85, a * Math.PI),
      b = part(a, i * 0.05, 0.75 + i * 0.05);
    add('ball', paint(team, 0.6), x, 0.2 + 1.5 * out(b), z, 0.13 * Math.sin(b * Math.PI));
  }
  return g;
}

/** The small thing that stays where the player stood. */
export function abilityMark(kind: AbilityKind, team: string): THREE.Group {
  const { g, add } = group(), m = paint(team, 0.3);
  add('ring', m, 0, 0.05, 0, [0.42, 0.42, 0.5], FLAT);
  if (kind === 'smoke') for (const [x, z, s] of [[-0.14, 0.05, 0.16], [0.13, 0.08, 0.14], [0.02, -0.12, 0.17]]) add(
    'puff',
    m,
    x,
    0.12,
    z,
    [s, s * 0.8, s]
  );
  else if (kind === 'flash') add('star', m, 0, 0.1, 0, [0.27, 0.27, 0.27], [-Math.PI / 2, 0, 0]);
  else if (kind === 'wall') for (const x of [-0.18, 0, 0.18]) add('block', m, x, 0.14, 0, [0.14, 0.24, 0.13]);
  else if (kind === 'trap') add('dome', m, 0, 0.04, 0, [0.24, 0.24, 0.24]);
  else if (kind === 'scout') add('ball', m, 0, 0.13, 0, 0.12);
  else if (kind === 'burn') for (const [x, z, h] of [[-0.13, 0.05, 0.13], [0.13, 0.05, 0.15], [0, -0.1, 0.21]]) add(
    'cone',
    m,
    x,
    h,
    z,
    [0.1, h, 0.1]
  );
  return g;
}

/** A player just went out: one ring in the team's colour runs outwards, dust rises, and stars circle above. */
export function knockedOut(team: string, age: number): THREE.Group {
  const { g, add } = group(), s = 0.26 * pop(age, 0.2, 0.7), wave = part(age, 0, 0.55), r = 0.5 + 1.5 * out(wave);
  if (wave < 1) add('ring', paint(team, 0.7), 0, 0.12, 0, [r, r, 2.4 * (1 - wave)], FLAT);
  for (let i = 0; i < 7; i++) {
    const b = part(age, 0.06, 0.6), [x, z] = round(i, 7, 0.55 + 0.7 * out(b));
    if (b > 0 && b < 1) add('puff', paint('#d9cff2', 0.12), x, 0.2 + 0.45 * b, z, 0.3 * out(b * 4) * (1 - b * b));
  }
  for (let i = 0; i < 4; i++) {
    const [x, z] = round(i, 4, 0.6, age * 5);
    add('star', paint('#ffd23f', 0.6), x, 1.3, z, s);
  }
  return g;
}

/** One wide ring and rising beads around a player of the team that is still standing. */
export function cheerUp(team: string, age: number): THREE.Group {
  const { g, add } = group(), r = 0.8 + 1.1 * out(age);
  add('ring', paint(team, 0.6), 0, 0.12, 0, [r, r, 1.3 * (1 - age) ** 1.5], FLAT);
  for (let i = 0; i < 8; i++) {
    const [x, z] = round(i, 8, 0.5 + 0.8 * out(age));
    add(
      i % 2 ? 'star' : 'ball',
      paint(i % 2 ? '#ffd23f' : team, 0.6),
      x,
      0.5 + 3.4 * age - 2.2 * age * age,
      z,
      0.13 * (1 - age * age)
    );
  }
  return g;
}

/** How often a player hops while the team cheers, as a height. They start one after another. */
export const cheerHop = (age: number, i: number) => Math.abs(Math.sin(part(age, i * 0.07, 0.72 + i * 0.07) * Math.PI
  * 3)) * 0.75;

/** How the spike stands: dropped, then beating faster and faster, at most twice a second. */
export function spikeBeat(s: number): { up: number; size: number; flat: number; there: boolean } {
  if (s < PLANT) {
    const a = s / PLANT;
    return { up: 2.2 * (1 - out(a * 1.8)), size: 1, flat: 1 - 0.3 * Math.sin(part(a, 0.5, 1) * Math.PI), there: true };
  }
  const u = s - PLANT;
  if (u < FUSE) {
    const turns = 0.7 * u + (1.3 * u * u) / (2 * FUSE);
    return { up: 0, size: 1 + 0.1 * (0.5 - 0.5 * Math.cos(turns * Math.PI * 2)), flat: 1, there: true };
  }
  const b = (u - FUSE) / BLAST;
  return { up: 0, size: 1, flat: 1 - 2.4 * Math.min(0.08, Math.max(0, b)), there: b < 0.09 };
}

/** Rings and the blast around the spike, `s` seconds into the story. The blast is small on purpose: its size is not the real area. */
export function spikeEffect(s: number): THREE.Group {
  const { g, add } = group(),
    u = s - PLANT,
    warm = paint('#ff9d4d', 0.6),
    sun = paint('#ffe08a', 0.75),
    mint = paint('#7dffcb', 0.7);
  if (u >= 0 && u < FUSE) {
    const turns = 0.7 * u + (1.3 * u * u) / (2 * FUSE), a = turns % 1, r = 0.7 + 1.2 * out(a);
    add('ring', mint, 0, 0.1, 0, [r, r, 1.2 * (1 - a)], FLAT);
  }
  const a = (u - FUSE) / BLAST;
  if (a <= 0) return g;
  if (a < 0.4) {
    const ball = out(part(a, 0.05, 0.2)) * (1 - part(a, 0.2, 0.4) ** 2);
    add('puff', sun, 0, 1, 0, 1.55 * ball);
    add('puff', warm, 0, 0.85, 0, [1.8 * ball, 1.35 * ball, 1.8 * ball]);
  }
  if (a < 0.6) {
    const b = part(a, 0.08, 0.6), r = 0.8 + 2.3 * out(b);
    add('ring', warm, 0, 0.15, 0, [r, r, 2.2 * (1 - b)], FLAT);
  }
  for (let i = 0; i < 12; i++) {
    const b = part(a, 0.08, 0.75), [x, z] = round(
      i,
      12,
      0.4 + (1.7 + (i % 3) * 0.5) * out(b * 0.8),
      i % 2
    );
    if (b > 0 && b < 1) add(
      i % 3 ? 'ball' : 'star',
      i % 2 ? sun : mint,
      x,
      Math.max(0.1, 0.8 + (5 + (i % 4)) * b - (6.5 + (i % 4)) * b * b),
      z,
      0.18 * (1 - b)
    );
  }
  for (let i = 0; i < 12; i++) {
    const from = 0.16 + (i % 4) * 0.03,
      b = part(a, from, 0.72 + (i % 5) * 0.06), [x, z] = round(
        i,
        12,
        (i % 2 ? 0.75 : 1.25) * (0.5 + 0.6 * out(b)),
        i % 3
      );
    if (b > 0 && b < 1) add(
      'puff',
      paint(i % 3 ? '#d9cff2' : '#ffc9a3', 0.12),
      x,
      0.5 + (i % 3) * 0.45 + 1.1 * b,
      z,
      (0.42 + (i % 3) * 0.12) * out(b * 4) * (1 - part(b, 0.45, 1) ** 2)
    );
  }
  if (a > 0.3) {
    const b = out(part(a, 0.3, 0.6));
    add('dome', paint('#3a2b55', 0), 0, 0.02, 0, [1.1 * b, 0.07, 1.1 * b]);
    for (let i = 0; i < 3; i++) {
      const [x, z] = round(i, 3, 0.55, 1);
      add('ball', paint('#5d4a86', 0), x, 0.12, z, 0.13 * b);
    }
  }
  return g;
}
