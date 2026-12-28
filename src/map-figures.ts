// Light copies of our animals for the 3D map. Each one is made once and then reused, because
// the map is drawn again for every picture of a running round. All are our own designs.
import * as THREE from 'three';
import './three-global';
import './mochi.js';
import type { AgentType } from './agent-types.ts';
import { CREW, GUNS } from './toys.ts';

/** The biggest step that divides `n` and still leaves at least `least` parts. */
const stepOf = (n: number, least: number) => {
  for (let s = Math.floor(n / least); s > 1; s--) if (n % s === 0) return s;
  return 1;
};

/** The points of a round shape as rows and columns, or null for a shape that is small already. */
function gridOf(g: THREE.BufferGeometry): {
  row: number;
  col: number;
  at: (r: number, c: number) => number;
  rs: number;
  cs: number
} | null {
  const p = (g as unknown as { parameters?: Record<string, number> & { points?: unknown[] } }).parameters;
  if (!p) return null;
  if (g.type === 'SphereGeometry') return {
    row: p.heightSegments,
    col: p.widthSegments,
    at: (r, c) => r * (p.widthSegments + 1) + c,
    rs: stepOf(p.heightSegments, p.widthSegments > 60 ? 14 : 7),
    cs: stepOf(p.widthSegments, p.widthSegments > 60 ? 24 : 10)
  };
  if (g.type === 'LatheGeometry') {
    const n = p.points!.length;
    return { row: p.segments, col: n - 1, at: (r, c) => r * n + c, rs: stepOf(p.segments, 7), cs: stepOf(n - 1, 8) };
  }
  if (g.type === 'TorusGeometry') return {
    row: p.radialSegments,
    col: p.tubularSegments,
    at: (r, c) => r * (p.tubularSegments + 1) + c,
    rs: stepOf(p.radialSegments, 5),
    cs: stepOf(p.tubularSegments, 10)
  };
  return null;
}

/** One plain shape with colours, from a figure standing at rest: bones, balls and springs are all fixed in place. */
function freeze(g: THREE.Object3D): THREE.BufferGeometry {
  const pos: number[] = [],
    nor: number[] = [],
    col: number[] = [],
    P = new THREE.Vector3(),
    Q = new THREE.Vector3(),
    N = new THREE.Vector3();
  g.updateMatrixWorld(true);
  g.traverseVisible((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const geo = m.geometry,
      a = geo.attributes,
      base = (m.material as THREE.MeshStandardMaterial).color,
      turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    const point = (i: number) => {
      P.fromBufferAttribute(a.position as THREE.BufferAttribute, i);
      N.fromBufferAttribute(a.normal as THREE.BufferAttribute, i);
      if (m.isSkinnedMesh) {
        const move = m as unknown as { boneTransform(i: number, v: THREE.Vector3): THREE.Vector3 },
          keep = P.clone(),
          b = a.position as THREE.BufferAttribute;
        move.boneTransform(i, P);
        b.setXYZ(i, keep.x + N.x * 0.01, keep.y + N.y * 0.01, keep.z + N.z * 0.01);
        move.boneTransform(i, Q);
        b.setXYZ(i, keep.x, keep.y, keep.z);
        N.copy(Q.applyMatrix4(m.matrixWorld));
        P.applyMatrix4(m.matrixWorld);
        N.sub(P).normalize();
      } else {
        P.applyMatrix4(m.matrixWorld);
        N.applyMatrix3(turn).normalize();
      }
      const c = a.color;
      return { p: P.clone(), n: N.clone(), c: c ? [c.getX(i), c.getY(i), c.getZ(i)] : [base.r, base.g, base.b] };
    };
    const seen = new Map<number, ReturnType<typeof point>>(), get = (i: number) => {
      let v = seen.get(i);
      if (!v) seen.set(i, (v = point(i)));
      return v;
    };
    const tri = (i: number, j: number, k: number) => {
      let [x, y, z] = [get(i), get(j), get(k)];
      const face = y.p.clone().sub(x.p).cross(z.p.clone().sub(x.p));
      if (face.lengthSq() < 1e-14) return;
      if (face.dot(x.n.clone().add(y.n).add(z.n)) < 0) [y, z] = [z, y];
      for (const v of [x, y, z]) {
        pos.push(v.p.x, v.p.y, v.p.z);
        nor.push(v.n.x, v.n.y, v.n.z);
        col.push(...v.c);
      }
    };
    const q = gridOf(geo);
    if (q) for (let r = 0; r < q.row; r += q.rs) for (let c = 0; c < q.col; c += q.cs) {
      const A = q.at(r, c),
        B = q.at(r, c + q.cs),
        C = q.at(r + q.rs, c + q.cs),
        D = q.at(r + q.rs, c);
      tri(A, B, C);
      tri(A, C, D);
    }
    else {
      const n = geo.index?.count ?? a.position.count, at = (i: number) => geo.index?.getX(i) ?? i;
      for (let i = 0; i < n; i += 3) tri(at(i), at(i + 1), at(i + 2));
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

type Rig = { run(to: number, value: number, o: () => { look: number[]; act: number }): void };
const animals = new Map<AgentType, THREE.BufferGeometry>();
const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
/** `keep` tells the map not to throw this away with the rest of a picture. */
const shared = (geo: THREE.BufferGeometry, m: THREE.Material) => {
  const o = new THREE.Mesh(geo, m);
  o.userData.keep = true;
  o.castShadow = true;
  return o;
};

let gun: THREE.BufferGeometry | undefined;
/** Our toy sniper, bigger than life so that it reads from above, held across the body and pointing up a little, so it is seen from every side. */
export function sniper(): THREE.Mesh {
  if (!gun) {
    const g = new THREE.Group();
    GUNS.sniper(g);
    gun = freeze(g);
    gun.scale(0.72, 0.72, 0.72);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
  const o = shared(gun, skin);
  o.position.set(0.1, 0.48, 0.9);
  o.rotation.set(0, -0.35, 0.3);
  return o;
}

/** The animal of an agent type, about as wide as a square of the map, looking along +z. */
export function animal(type: AgentType): THREE.Mesh {
  let geo = animals.get(type);
  if (!geo) {
    const g = new THREE.Group();
    (window.Mochi as unknown as { rig(g: THREE.Group, kind: string): Rig }).rig(g, CREW[type].toLowerCase()).run(
      2.2,
      0,
      () => ({ look: [0, 0], act: -1 })
    );
    geo = freeze(g);
    geo.scale(0.6, 0.6, 0.6);
    animals.set(type, geo);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
  }
  return shared(geo, skin);
}
