// Draws every 3D piece of the one-page PDF, and the 3D page behind its text. make.py opens this file and asks for the pictures.
// The animals, blasters and effects are the app's own (src/). The small objects below are made here. All are our own designs.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TTFLoader } from 'three/examples/jsm/loaders/TTFLoader.js';
import { AFTER, BLAST, FUSE, PLANT, abilityEffect, spikeEffect } from '../../src/map-effects.ts';
import { animal } from '../../src/map-figures.ts';
import { terrain } from '../../src/Map3D.tsx';
import { CREW, GUNS } from '../../src/toys.ts';

type At = [number, number, number];
const DARK = '#33233f', CREAM = '#fff3e0', CORAL = '#ff7d6c', AMBER = '#f7b267', PURPLE = '#8570b5', BLUE = '#4fa3ff', PINK = '#ff5c86', YELLOW = '#ffd23f', MINT = '#6fd0ae', WHITE = '#ffffff';
const color = (hex: string) => new THREE.Color(hex).convertSRGBToLinear();
const mat = (hex: string, rough = 0.6, glow = 0) => new THREE.MeshStandardMaterial({ color: color(hex), roughness: rough, emissive: color(hex), emissiveIntensity: glow });
const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, hex: string, at: At = [0, 0, 0], turn: At = [0, 0, 0], rough?: number, glow?: number) => { const o = new THREE.Mesh(geo, mat(hex, rough, glow)); o.position.set(...at); o.rotation.set(...turn); g.add(o); return o; };
const ball = (g: THREE.Object3D, hex: string, at: At, size: At | number, glow?: number) => { const o = add(g, new THREE.SphereGeometry(1, 40, 28), hex, at, [0, 0, 0], 0.55, glow); typeof size === 'number' ? o.scale.setScalar(size) : o.scale.set(...size); return o; };
const ring = (g: THREE.Object3D, hex: string, at: At, r: number, thick: number, turn: At = [0, 0, 0], arc = Math.PI * 2) => add(g, new THREE.TorusGeometry(r, thick, 18, 56, arc), hex, at, turn);
const rounded = (w: number, h: number, r: number) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2); s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false); return s; };
/** A shape with thickness and soft edges. Its front is at z = depth. The outline keeps its size. */
const thick = (s: THREE.Shape, depth: number, soft: number, smooth = 5, round = 10) => { const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, depth - 2 * soft), bevelEnabled: true, bevelSize: soft, bevelOffset: -soft, bevelThickness: soft, bevelSegments: smooth, curveSegments: round }); g.translate(0, 0, soft); return g; };
const box = (g: THREE.Object3D, hex: string, at: At, [w, h, d]: At, turn: At = [0, 0, 0], r = 0.14, glow?: number) => { const soft = Math.min(0.06, d / 3, w / 5, h / 5), geo = thick(rounded(w, h, Math.max(soft * 1.5, Math.min(r, w / 2.01, h / 2.01))), d, soft, 3, 5); geo.translate(0, 0, -d / 2); return add(g, geo, hex, at, turn, 0.6, glow); };
const can = (g: THREE.Object3D, hex: string, at: At, r: number, h: number, turn: At = [0, 0, 0]) => { const e = Math.min(0.07, h / 3, r / 3), q = [[0.001, 0], [r - e, 0], [r - e * 0.3, e * 0.3], [r, e], [r, h - e], [r - e * 0.3, h - e * 0.3], [r - e, h], [0.001, h]].map(([x, y]) => new THREE.Vector2(x, y - h / 2)); return add(g, new THREE.LatheGeometry(q, 48), hex, at, turn); };
const poly = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
const cog = (g: THREE.Object3D, hex: string, at: At, r: number, turn = 0) => { can(g, hex, at, r, 0.34, [Math.PI / 2, 0, 0]); for (let i = 0; i < 8; i++) { const a = turn + (i / 8) * Math.PI * 2; box(g, hex, [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]], [r * 0.5, r * 0.4, 0.32], [0, 0, a], 0.06); } can(g, CREAM, [at[0], at[1], at[2] + 0.05], r * 0.36, 0.34, [Math.PI / 2, 0, 0]); };

/** Small objects, standing on y = 0. */
const THINGS: Record<string, (g: THREE.Group) => void> = {
  magnifier(g) { const t = new THREE.Group(); ring(t, PURPLE, [0, 0, 0], 0.7, 0.14); const lens = add(t, new THREE.SphereGeometry(0.66, 40, 24), '#bfe5ff', [0, 0, 0], [0, 0, 0], 0.15); lens.scale.z = 0.16; ball(t, WHITE, [-0.24, 0.27, 0.12], [0.16, 0.09, 0.03], 0.4); can(t, YELLOW, [0, -1.22, 0], 0.17, 0.9); t.rotation.z = 0.62; t.position.set(-0.3, 1.58, 0); g.add(t); },
  clock(g) { can(g, PINK, [0, 1.1, 0], 0.95, 0.5, [Math.PI / 2, 0, 0]); can(g, CREAM, [0, 1.1, 0.08], 0.76, 0.46, [Math.PI / 2, 0, 0]); box(g, DARK, [0, 1.33, 0.34], [0.1, 0.52, 0.08]); box(g, DARK, [0.17, 1.1, 0.34], [0.42, 0.1, 0.08]); for (const s of [-1, 1]) { ball(g, YELLOW, [s * 0.62, 1.95, 0], [0.3, 0.24, 0.25]); ball(g, PINK, [s * 0.55, 0.16, 0], 0.17); } },
  film(g) { box(g, DARK, [0, 0.85, 0], [2.3, 1.6, 0.34], [0, 0, 0], 0.28); box(g, BLUE, [0, 0.85, 0.06], [1.8, 1.2, 0.34], [0, 0, 0], 0.18); add(g, thick(poly([[-0.3, -0.4], [0.45, 0], [-0.3, 0.4]]), 0.2, 0.06), WHITE, [0, 0.85, 0.2]); },
  bars(g) { [[-0.78, 0.7, BLUE], [0, 1.2, PINK], [0.78, 1.9, YELLOW]].forEach(([x, h, c]) => box(g, c as string, [x as number, (h as number) / 2, 0], [0.58, h as number, 0.58])); },
  board(g) { box(g, PURPLE, [0, 1.15, 0], [2.4, 1.7, 0.2], [0, 0, 0], 0.16); box(g, CREAM, [0, 1.15, 0.06], [2.1, 1.42, 0.2], [0, 0, 0], 0.1); for (const s of [-1, 1]) box(g, DARK, [s * 0.8, 0.3, -0.12], [0.14, 0.7, 0.14], [0, 0, s * 0.15]); ball(g, PINK, [-0.6, 0.85, 0.2], 0.16); ball(g, BLUE, [0.55, 1.5, 0.2], 0.16); for (let i = 0; i < 4; i++) ball(g, YELLOW, [-0.32 + i * 0.2, 0.98 + i * 0.11, 0.2], 0.065); },
  whistle(g) { can(g, YELLOW, [-0.3, 0.72, 0], 0.7, 0.72, [Math.PI / 2, 0, 0]); box(g, YELLOW, [0.65, 1.14, 0], [1.4, 0.5, 0.7], [0, 0, 0], 0.12); can(g, DARK, [-0.3, 0.72, 0.03], 0.36, 0.72, [Math.PI / 2, 0, 0]); ball(g, PINK, [-0.3, 0.72, 0.3], 0.24); ring(g, PURPLE, [-0.95, 1.35, 0], 0.24, 0.07); },
  laptop(g) { box(g, PURPLE, [0, 0.1, 0.5], [2.4, 1.4, 0.18], [-Math.PI / 2, 0, 0], 0.16); for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) box(g, CREAM, [-0.88 + i * 0.25, 0.22, 0.16 + r * 0.24], [0.19, 0.08, 0.17], [0, 0, 0], 0.03); const t = new THREE.Group(); t.position.set(0, 0.16, -0.22); t.rotation.x = -0.24; box(t, PURPLE, [0, 0.84, 0], [2.4, 1.6, 0.16], [0, 0, 0], 0.16); box(t, DARK, [0, 0.84, 0.04], [2.12, 1.32, 0.16], [0, 0, 0], 0.08); [[-0.55, 0.45, BLUE], [-0.1, 0.72, PINK], [0.35, 0.92, YELLOW]].forEach(([x, h, c]) => box(t, c as string, [x as number, 0.34 + (h as number) / 2, 0.13], [0.3, h as number, 0.12], [0, 0, 0], 0.05, 0.25)); g.add(t); },
  target(g) { [[1, PINK, 0.3], [0.72, CREAM, 0.38], [0.46, PINK, 0.46], [0.2, YELLOW, 0.56]].forEach(([r, c, d]) => can(g, c as string, [0, 1.05, 0], r as number, d as number, [Math.PI / 2, 0, 0])); },
  headset(g) { ring(g, PURPLE, [0, 1.05, 0], 0.85, 0.13, [0, 0, 0], Math.PI); for (const s of [-1, 1]) { can(g, YELLOW, [s * 0.85, 0.85, 0], 0.42, 0.36, [0, 0, Math.PI / 2]); can(g, DARK, [s * 0.66, 0.85, 0], 0.32, 0.2, [0, 0, Math.PI / 2]); } ring(g, DARK, [-0.4, 0.62, 0.3], 0.5, 0.05, [0, 0.5, Math.PI], Math.PI / 2); ball(g, PINK, [-0.36, 0.13, 0.52], [0.17, 0.12, 0.12]); },
  clipboard(g) { box(g, AMBER, [0, 1.1, 0], [1.6, 2.1, 0.2], [0, 0, 0], 0.18); box(g, WHITE, [0, 1.03, 0.07], [1.3, 1.7, 0.2]); box(g, PURPLE, [0, 2.06, 0.12], [0.75, 0.3, 0.26]); [PINK, BLUE, YELLOW].forEach((c, i) => { ball(g, c, [-0.42, 1.5 - i * 0.45, 0.2], 0.12); box(g, '#d9cff2', [0.14, 1.5 - i * 0.45, 0.17], [0.72, 0.13, 0.08], [0, 0, 0], 0.05); }); },
  mic(g) { ball(g, PINK, [0, 1.65, 0], [0.48, 0.58, 0.48]); ring(g, DARK, [0, 1.5, 0], 0.47, 0.06, [Math.PI / 2, 0, 0]); ring(g, PURPLE, [0, 1.42, 0], 0.68, 0.08, [0, 0, Math.PI], Math.PI); can(g, PURPLE, [0, 0.45, 0], 0.09, 0.7); can(g, YELLOW, [0, 0.1, 0], 0.58, 0.2); },
  check(g) { can(g, MINT, [0, 1, 0], 0.95, 0.4, [Math.PI / 2, 0, 0]); add(g, thick(poly([[-0.52, 0.02], [-0.33, 0.22], [-0.1, -0.02], [0.36, 0.46], [0.55, 0.27], [-0.1, -0.42]]), 0.24, 0.05), WHITE, [0, 0.98, 0.14]); },
  files(g) { [CORAL, AMBER, BLUE].forEach((c, i) => { box(g, c, [i * 0.24 - 0.24, 0.95 + i * 0.05, i * 0.34 - 0.3], [1.7, 1.45, 0.16]); box(g, c, [i * 0.24 - 0.72, 1.68 + i * 0.05, i * 0.34 - 0.3], [0.7, 0.3, 0.16]); }); box(g, WHITE, [0.24, 0.9, 0.48], [1.2, 0.5, 0.06]); },
  cogs(g) { cog(g, PURPLE, [-0.38, 0.95, 0], 0.68); cog(g, YELLOW, [0.72, 1.55, 0.05], 0.46, 0.3); },
  blocks(g) { box(g, BLUE, [-0.5, 0.45, 0], [0.88, 0.88, 0.88]); box(g, YELLOW, [0.5, 0.45, 0.05], [0.88, 0.88, 0.88]); box(g, PINK, [0, 1.34, 0], [0.88, 0.88, 0.88], [0, 0.3, 0]); },
  chip(g) { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { box(g, AMBER, [s * 0.95, 0.55 + i * 0.36, 0], [0.4, 0.14, 0.14], [0, 0, 0], 0.05); box(g, AMBER, [-0.54 + i * 0.36, 1.09 + s * 0.95, 0], [0.14, 0.4, 0.14], [0, 0, 0], 0.05); } box(g, DARK, [0, 1.09, 0], [1.6, 1.6, 0.36], [0, 0, 0], 0.2); box(g, YELLOW, [0, 1.09, 0.08], [0.9, 0.9, 0.36], [0, 0, 0], 0.16); for (const s of [-1, 1]) ball(g, DARK, [s * 0.18, 1.14, 0.27], [0.07, 0.1, 0.03]); },
  lock(g) { ring(g, DARK, [0, 1.25, 0], 0.48, 0.13, [0, 0, 0], Math.PI); for (const s of [-1, 1]) can(g, DARK, [s * 0.48, 1.05, 0], 0.13, 0.5); box(g, YELLOW, [0, 0.62, 0], [1.5, 1.2, 0.6], [0, 0, 0], 0.24); ball(g, DARK, [0, 0.72, 0.29], [0.15, 0.15, 0.05]); box(g, DARK, [0, 0.5, 0.29], [0.12, 0.34, 0.08], [0, 0, 0], 0.04); },
  database(g) { [BLUE, CREAM, BLUE, CREAM, BLUE].forEach((c, i) => can(g, c, [0, 0.22 + i * 0.36, 0], i % 2 ? 0.74 : 0.84, 0.4)); ball(g, YELLOW, [0.35, 0.24, 0.76], 0.07, 0.4); ball(g, YELLOW, [0.35, 0.95, 0.76], 0.07, 0.4); },
  server(g) { [PURPLE, PURPLE, PURPLE].forEach((c, i) => { box(g, c, [0, 0.35 + i * 0.66, 0], [1.9, 0.58, 1], [0, 0, 0], 0.14); box(g, DARK, [-0.25, 0.35 + i * 0.66, 0.48], [0.9, 0.14, 0.1], [0, 0, 0], 0.05); ball(g, i ? MINT : YELLOW, [0.62, 0.35 + i * 0.66, 0.5], 0.1, 0.4); }); },
  robot(g) { box(g, BLUE, [0, 0.85, 0], [1.7, 1.3, 1.1], [0, 0, 0], 0.4); box(g, DARK, [0, 0.9, 0.08], [1.3, 0.75, 1.1], [0, 0, 0], 0.3); for (const s of [-1, 1]) { ball(g, YELLOW, [s * 0.3, 0.95, 0.64], [0.12, 0.17, 0.05], 0.5); can(g, PINK, [s * 0.95, 0.85, 0], 0.25, 0.22, [0, 0, Math.PI / 2]); } can(g, DARK, [0, 1.68, 0], 0.06, 0.4); ball(g, PINK, [0, 1.95, 0], 0.17); },
  chat(g) { box(g, PINK, [-0.25, 1.35, -0.15], [1.8, 1.1, 0.4], [0, 0, 0], 0.4); add(g, thick(poly([[-0.2, 0], [0.35, 0], [-0.3, -0.5]]), 0.36, 0.06), PINK, [-0.6, 0.95, -0.33]); box(g, WHITE, [0.4, 0.72, 0.25], [1.5, 0.85, 0.36], [0, 0, 0], 0.36); for (let i = 0; i < 3; i++) ball(g, PURPLE, [0.05 + i * 0.35, 0.72, 0.44], 0.1); },
  phone(g) { box(g, DARK, [0, 1.12, 0], [1.2, 2.2, 0.24], [0, 0, 0], 0.26); box(g, YELLOW, [0, 1.12, 0.05], [1, 1.86, 0.22], [0, 0, 0], 0.16); add(g, thick(poly([[-0.3, 0.02], [-0.18, 0.14], [-0.05, 0], [0.24, 0.3], [0.36, 0.18], [-0.05, -0.24]]), 0.14, 0.03), DARK, [0, 1.2, 0.12]); },
  flag(g) { can(g, DARK, [-0.6, 1.1, 0], 0.08, 2.2); ball(g, YELLOW, [-0.6, 2.25, 0], 0.15); add(g, thick(poly([[0, 0], [1.5, 0.05], [1.15, 0.5], [1.5, 0.95], [0, 1]]), 0.2, 0.06), PINK, [-0.54, 1.05, -0.1]); can(g, PURPLE, [-0.6, 0.09, 0], 0.42, 0.18); },
  warning(g) { add(g, thick(poly([[-1.05, 0], [1.05, 0], [0.12, 1.75], [-0.12, 1.75]]), 0.4, 0.13), YELLOW, [0, 0.1, -0.2]); box(g, DARK, [0, 0.98, 0.2], [0.18, 0.6, 0.1], [0, 0, 0], 0.08); ball(g, DARK, [0, 0.47, 0.22], [0.12, 0.12, 0.05]); },
  upload(g) { box(g, PURPLE, [0, 0.4, 0], [2, 0.7, 1.1], [0, 0, 0], 0.18); box(g, DARK, [0, 0.72, 0.08], [1.5, 0.2, 0.7], [0, 0, 0], 0.08); box(g, WHITE, [0, 1.2, 0], [1.1, 1.3, 0.14]); add(g, thick(poly([[0, 0.45], [0.38, 0.05], [0.15, 0.05], [0.15, -0.35], [-0.15, -0.35], [-0.15, 0.05], [-0.38, 0.05]]), 0.16, 0.04), PINK, [0, 1.3, 0.04]); },
  calendar(g) { box(g, WHITE, [0, 0.95, 0], [1.8, 1.75, 0.4], [0, 0, 0], 0.22); box(g, PINK, [0, 1.6, 0.04], [1.82, 0.5, 0.42], [0, 0, 0], 0.18); for (const s of [-1, 1]) can(g, DARK, [s * 0.45, 1.88, 0], 0.09, 0.4); for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) box(g, r === 1 && i === 2 ? YELLOW : '#d9cff2', [-0.5 + i * 0.5, 0.95 - r * 0.46, 0.2], [0.34, 0.32, 0.12], [0, 0, 0], 0.07); },
  stars(g) { const star = poly(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 1; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; })); for (const [x, y, s, c] of [[0, 1.2, 0.95, YELLOW], [-0.95, 0.55, 0.5, PINK], [0.95, 0.55, 0.5, BLUE]] as const) { const o = add(g, thick(star, 0.4, 0.1), c, [x, y, -0.1]); o.scale.setScalar(s); } },
  spike(g) { can(g, DARK, [0, 0.14, 0], 0.72, 0.28); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; box(g, PURPLE, [Math.cos(a) * 0.42, 0.75, Math.sin(a) * 0.42], [0.24, 1.1, 0.24], [0, -a, 0], 0.08); } ball(g, '#7dffcb', [0, 0.92, 0], [0.34, 0.5, 0.34], 0.5); can(g, YELLOW, [0, 1.4, 0], 0.52, 0.18); ball(g, '#7dffcb', [0, 1.6, 0], 0.16, 0.6); },
};

type Rig = { run(to: number, value: number, o: () => { look: number[]; act: number }): void; label?(t: string): void; texs?: { paint(): void }[] };
const mochi = () => window.Mochi as unknown as { rig(g: THREE.Group, kind: string): Rig };
const mascot = (kind: string, value: number, turn = 0) => { const g = new THREE.Group(), m = mochi().rig(g, kind); if (kind === 'pe') m.label?.('Mid Shops!'); m.texs?.forEach((t) => t.paint()); m.run(kind === 'boo' ? 3.6 : 3, value, () => ({ look: [0, 0], act: -1 })); g.rotation.y = turn; return g; };
const effect = (kind: string, age: number) => { const g = abilityEffect(kind as never, '#ff4d7d', age), who = animal(Object.keys(CREW)[['smoke', 'flash', 'wall', 'trap', 'scout', 'burn', 'other'].indexOf(kind) % 4] as never); g.add(who); return g; };
async function map(name: string) {
  const d = await (await fetch('/results/map.json')).json(), tall = (await (await fetch('/results/heights.json')).json())[name], t = terrain(d.maps[name], tall), g = new THREE.Group();
  g.add(new THREE.Mesh(t.body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })), new THREE.LineSegments(t.edge, new THREE.LineBasicMaterial({ vertexColors: true })));
  const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()); for (const o of g.children) o.position.set(-c.x, -b.min.y, -c.z); return g;
}
const PARTS: Record<string, () => THREE.Object3D | Promise<THREE.Object3D>> = {
  ...Object.fromEntries(Object.entries(THINGS).map(([k, f]) => [k, () => { const g = new THREE.Group(); f(g); return g; }])),
  pe: () => mascot('pe', 80), eka: () => mascot('eka', 3), boo: () => mascot('boo', 4.3),
  ...Object.fromEntries(Object.entries(CREW).map(([type, n]) => [`animal-${type.toLowerCase()}`, () => mascot(n.toLowerCase(), 0, -0.2)])),
  ...Object.fromEntries(Object.entries(GUNS).map(([k, f]) => [`blaster-${k}`, () => { const g = new THREE.Group(); f(g); return g; }])),
  ...Object.fromEntries(Object.entries({ smoke: 0.35, flash: 0.24, wall: 0.55, trap: 0.52, scout: 0.42, burn: 0.42 }).map(([k, a]) => [`effect-${k}`, () => effect(k, a)])),
  'effect-blast': () => spikeEffect(PLANT + FUSE + BLAST * 0.24), map: () => map('pearl'),
};

const shown = (o: THREE.Object3D) => { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
const renderer = (w: number, h: number) => { const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(w, h, false); r.outputEncoding = THREE.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; return r; };
let one: THREE.WebGLRenderer | null = null;
/** One piece on a see-through background, lit like in the app, with its own soft shadow. */
async function part(name: string, size = 640) {
  one ??= renderer(size, size); one.setSize(size, size, false);
  const scene = new THREE.Scene(), g = shown(await PARTS[name]()), wrap = new THREE.Group(); wrap.add(g);
  const gun = name.startsWith('blaster'), flat = name === 'map', animalLike = /^(pe|eka|boo|animal)/.test(name); if (gun) { g.rotation.set(0.1, -0.42, 0.14); } else if (!animalLike && !flat) g.rotation.y = -0.42;
  let b = new THREE.Box3().setFromObject(wrap); const r0 = b.getBoundingSphere(new THREE.Sphere()).radius; wrap.scale.setScalar(1.4 / r0); b = new THREE.Box3().setFromObject(wrap); wrap.position.y -= b.min.y - (gun ? 0.12 : 0); b = new THREE.Box3().setFromObject(wrap);
  const mid = b.getCenter(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 60), tilt = flat ? 0.85 : 0.24, far = animalLike ? 9.6 : 8.6; if (flat) wrap.rotation.y = 0.35;
  cam.position.set(mid.x, mid.y + Math.sin(tilt) * far, mid.z + Math.cos(tilt) * far); cam.lookAt(mid);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9c4, 0.62)); const key = new THREE.DirectionalLight(0xfff4e6, 0.72); key.position.set(-1.8, 9, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 1, far: 20 }); key.shadow.normalBias = 0.03; key.shadow.radius = 5;
  const back = new THREE.DirectionalLight(animalLike ? 0xffd23f : 0x4fa3ff, 0.6); back.position.set(4, 4, -5); const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.ShadowMaterial({ opacity: 0.24 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(key, back, floor, wrap); one.render(scene, cam); return one.domElement.toDataURL('image/png');
}
/** The same piece as a 3D file that other programs can open. */
async function model(name: string) {
  const g = await PARTS[name](); g.updateMatrixWorld(true);
  g.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh && !m.isSkinnedMesh) { const q = m.geometry.clone(); q.deleteAttribute('uv'); m.geometry = BufferGeometryUtils.mergeVertices(q); } }); // a smaller file
  const data = await new Promise<ArrayBuffer>((ok) => new GLTFExporter().parse(g, (x) => ok(x as ArrayBuffer), { binary: true })); let s = ''; const u = new Uint8Array(data); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s);
}

type Slab = { x: number; y: number; w: number; h: number; r: number; color: string; from: number; deep: number; kind: string };
type Word = { text: string; x: number; y: number; size: number; color: string; side: string; from: number; deep: number };
/** The page itself: real blocks and letters on a soft floor. Every front face stays exactly where the text on top of it expects it,
 *  because the view is slanted (like a drawing on squared paper) and not in perspective. */
function page(o: { w: number; h: number; scale: number; paper: string; /** Where text stands on the floor: no studs there. */ clear: { x: number; y: number; w: number; h: number }[]; slabs: Slab[]; words: Word[]; font: string }) {
  const r = renderer(o.w * o.scale, o.h * o.scale), scene = new THREE.Scene(), SX = 0.22, SY = 0.62;
  const cam = new THREE.OrthographicCamera(0, o.w, 0, -o.h, 0.1, 2000); cam.position.z = 1000; cam.updateProjectionMatrix();
  // A point z closer to us moves up and left by a fixed amount, so the lower and right sides can be seen.
  const slant = new THREE.Matrix4().set(1, 0, -SX, -SX * 1000, 0, 1, SY, SY * 1000, 0, 0, 1, 0, 0, 0, 0, 1); cam.projectionMatrix.multiply(slant); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const put = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, from: number, deep: number) => { const f = from + deep, b = new THREE.Mesh(geo, m); b.position.set(x + SX * f, -y - SY * f, from); b.castShadow = b.receiveShadow = true; scene.add(b); return b; };
  scene.add(new THREE.AmbientLight(0xffffff, 0.5)); const sun = new THREE.DirectionalLight(0xfffaf2, 0.62); sun.position.set(o.w / 2 - 330, -o.h / 2 + 520, 900); sun.target.position.set(o.w / 2, -o.h / 2, 0); sun.castShadow = true; sun.shadow.mapSize.set(8192, 8192); const half = Math.max(o.w, o.h) * 0.56; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 10, far: 3000 }); sun.shadow.normalBias = 1; sun.shadow.radius = 4; scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(o.w * 1.4, o.h * 1.4), mat(o.paper, 0.9)); floor.position.set(o.w / 2, -o.h / 2, 0); floor.receiveShadow = true; scene.add(floor);
  // The floor is a toy base plate with small round studs.
  const step = 47, nx = Math.ceil(o.w / step) + 1, ny = Math.ceil(o.h / step) + 1, studs = new THREE.InstancedMesh(new THREE.CylinderGeometry(9, 10.5, 3, 24), mat(o.paper, 0.8), nx * ny), k = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationX(Math.PI / 2); for (let i = 0; i < nx * ny; i++) { const x = (i % nx) * step, y = Math.floor(i / nx) * step, under = o.clear.some((c) => x > c.x - 20 && x < c.x + c.w + 24 && y > c.y - 14 && y < c.y + c.h + 22); studs.setMatrixAt(i, k.makeTranslation(x, -y, under ? -50 : 1.5).multiply(turn)); } studs.castShadow = studs.receiveShadow = true; scene.add(studs);
  for (const s of o.slabs) {
    const { w, h } = s, tri: Record<string, [number, number][]> = { right: [[-w / 2, h / 2], [-w / 2, -h / 2], [w / 2, 0]], left: [[w / 2, h / 2], [-w / 2, 0], [w / 2, -h / 2]], down: [[-w / 2, h / 2], [0, -h / 2], [w / 2, h / 2]], up: [[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]] };
    put(thick(tri[s.kind] ? poly(tri[s.kind]) : rounded(w, h, s.r), s.deep, Math.min(5, s.deep / 3, w / 5, h / 5)), mat(s.color, 0.62), s.x + w / 2, s.y + h / 2, s.from, s.deep);
  }
  if (o.words.length) {
    const bytes = Uint8Array.from(atob(o.font), (c) => c.charCodeAt(0)), font = new THREE.Font(new TTFLoader().parse(bytes.buffer as never));
    for (const t of o.words) { const soft = Math.min(2, t.size / 30), geo = new THREE.TextGeometry(t.text, { font, size: t.size * 0.72, height: t.deep - 2 * soft, curveSegments: 8, bevelEnabled: true, bevelSize: soft * 0.6, bevelThickness: soft, bevelSegments: 4 }); geo.translate(0, 0, soft); put(geo, [mat(t.color, 0.55), mat(t.side, 0.6)], t.x, t.y, t.from, t.deep); }
  }
  r.render(scene, cam); const out = r.domElement.toDataURL('image/jpeg', 0.9); r.dispose(); return out;
}
Object.assign(window, { studio: { part, model, page, names: Object.keys(PARTS), AFTER } });
