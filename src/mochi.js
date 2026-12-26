// Peekaboo's three mascots, and the four smaller animals for the agent types (bonk, peep, puff, dome). Needs three.js r128.
// All of them are our own designs. They do not copy any VALORANT agent.
// Each body is one soft skin over a spine of bones. Ears, arms, wings and tails are skins over a row of bones too,
// and springs move those bones, so every part starts late and settles softly.
// const m = Mochi(canvas, 'pe' | 'eka' | 'boo'); m.set(value); m.play();
// pe: value = how often a habit repeats (20-95). eka: cards packed (0-3). boo: surprise score (0-5).
window.Mochi = (() => {
  const { sin, cos, abs, min, max, PI, sqrt, floor } = Math,
    V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
    mix = (a, b, u) => a + (b - a) * u;
  const cl = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (x, a, b) => {
    const u = cl((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  };
  const rnd = i => {
    const s = sin(i * 127.1 + 11.7) * 43758.5453;
    return s - floor(s);
  };
  const INK = '#22162b',
    CREAM = '#fff3e0',
    PINK = '#ff9fa8',
    SKIN = {
      pe: '#ff7d6c',
      eka: '#f7b267',
      boo: '#8570b5',
      bonk: '#ef6f93',
      peep: '#8ccf6e',
      puff: '#e6e9ff',
      dome: '#f3df9a'
    },
    GEAR = {
      pe: '#4fa3ff',
      eka: '#ff5c86',
      boo: '#ffd23f',
      bonk: '#ffd23f',
      peep: '#ff7d6c',
      puff: '#4fa3ff',
      dome: '#ff5c86'
    };
  const mat = (h, r = .62) => new THREE.MeshStandardMaterial({
    color: new THREE.Color(h).convertSRGBToLinear(),
    roughness: r
  });
  const soft = (h, r) => {
    const m = mat(h, r);
    m.skinning = true;
    return m;
  };
  const SPH = new THREE.SphereGeometry(1, 48, 32);
  const add = (p, g, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    p.add(o);
    return o;
  };
  const ball = (p, h, c, s, r) => {
    const o = add(p, SPH, mat(h, r), ...c);
    o.scale.set(...s);
    return o;
  };
  const drop = (r, h) => {
    const q = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      q.push(new THREE.Vector2(r * sqrt(1 - u) * (1 - .25 * u), h * u));
    }
    return new THREE.LatheGeometry(q, 28);
  };
  const group = (p, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };
  const bone = (p, x = 0, y = 0, z = 0) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    p.add(b);
    return b;
  };
  const texture = (w, h, paint) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.paint = () => {
      const x = c.getContext('2d');
      x.clearRect(0, 0, w, h);
      paint(x);
      t.needsUpdate = true;
    };
    t.paint();
    return t;
  };
  const pill = (x, a, b, w, h, r) => {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.fill();
  };

  /** A number that chases its goal like something on a spring. z under 1 overshoots. */
  const spring = (k, z, x = 0) => ({
    x,
    v: 0,
    to(goal, dt) {
      this.v += ((goal - this.x) * k - this.v * 2 * z * sqrt(k)) * dt;
      return this.x += this.v * dt;
    }
  });
  /** One skin over a set of bones. weigh(x,y,z) gives one weight per bone; the four largest count. */
  const skin = (p, geo, m, bones, weigh) => {
    const a = geo.attributes.position, si = [], sw = [];
    for (let i = 0; i < a.count; i++) {
      const w = weigh(a.getX(i), a.getY(i), a.getZ(i)).map((v, n) => [v, n]).sort((
        q,
        r
      ) => r[0] - q[0]).slice(0, 4);
      while (w.length < 4) w.push([0, 0]);
      const s = w.reduce((n, q) => n + q[0], 0) || 1;
      w.forEach(([v, n]) => {
        sw.push(v / s);
        si.push(n);
      });
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const o = new THREE.SkinnedMesh(geo, m);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    p.add(o);
    p.updateWorldMatrix(true, true);
    o.bind(new THREE.Skeleton(bones));
    return o;
  };
  const X = V(), Y = V(), Z = V(), M = new THREE.Matrix4();
  /** A bendy part: a round shape along a row of bones that follow a list of points. flat makes it thin. */
  const limb = (p, h, len, radius, { bones: n = 6, flat = 1, rough = .62 } = {}) => {
    const q = [], N = 26;
    for (let i = 0; i <= N; i++) {
      const u = (1 - cos(PI * i / N)) / 2;
      q.push(new THREE.Vector2(max(1e-4, radius(u)), u * len));
    }
    const geo = new THREE.LatheGeometry(q, 24);
    geo.scale(1, 1, flat);
    const bs = [];
    for (let i = 0; i < n; i++) bs.push(bone(p, 0, len * i / (n - 1), 0));
    skin(
      p,
      geo,
      soft(h, rough),
      bs,
      (_, y) => {
        const u = cl(y / len) * (n - 1), i = min(n - 2, floor(u)), w = Array(n).fill(0);
        w[i] = 1 - (u - i);
        w[i + 1] = u - i;
        return w;
      }
    );
    return {
      n, bones: bs, follow(pts, hint, fat = 1) {
        bs.forEach((b, i) => {
          b.position.copy(pts[i]);
          Y.subVectors(pts[min(n - 1, i + 1)], pts[max(0, i - 1)]).normalize();
          const f = typeof hint === 'function' ? hint(Y) : hint;
          Z.copy(f).addScaledVector(Y, -f.dot(Y)).normalize();
          X.crossVectors(Y, Z);
          b.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
          b.scale.set(fat, 1, fat);
        });
      }
    };
  };
  /** Points that hang from a root and trail behind it. goals() gives where they would rest. Tips are looser than roots. */
  const trail = (goals, stiff = 260, loose = .28) => {
    let p = null, v;
    return {
      step(dt) {
        const g = goals();
        if (!p) {
          p = g.map(q => q.clone());
          v = g.map(() => V());
          return p;
        }
        p[0].copy(g[0]);
        for (let i = 1; i < g.length; i++) {
          const k = stiff * (1.6 - 1.1 * i / (g.length - 1)),
            c = 2 * loose * sqrt(k),
            was = p[i].clone(),
            L = g[i].distanceTo(g[i - 1]);
          v[i].addScaledVector(X.subVectors(g[i], p[i]), k * dt).multiplyScalar(max(0, 1 - c * dt));
          p[i].addScaledVector(v[i], dt);
          X.subVectors(p[i], p[i - 1]).setLength(L);
          p[i].copy(p[i - 1]).add(X);
          v[i].subVectors(p[i], was).multiplyScalar(1 / dt).clampLength(0, 14);
        }
        return p;
      }
    };
  };
  /** A soft arm: shoulder and hand are given, the elbow finds its own place. */
  const arm = (p, h, s, len, o = {}) => {
    const l = limb(
      p,
      h,
      len,
      u => (u < .72 ? mix(.13, .1, u / .72) : .1 + .055 * sin(PI * cl((u - .66) / .34) * .62)) * sqrt(cl(1 - ((u - .84)
        / .16) ** 2 * (u > .84 ? 1 : 0))) * sqrt(cl(u / .05)),
      o
    ), hand = [spring(150, .62), spring(150, .62), spring(150, .62)];
    let first = true;
    return {
      step(dt, from, goal) {
        if (first) {
          goal.toArray().forEach((q, i) => hand[i].x = q);
          first = false;
        }
        const to = V(...goal.toArray().map((q, i) => hand[i].to(q, dt))),
          d = from.distanceTo(to),
          bend = sqrt(max(.0025, (len * len - d * d) / 4)),
          mid = from.clone().add(to).multiplyScalar(.5).add(V(s * .75, -.6, .25).normalize().multiplyScalar(bend
            * 1.5));
        l.follow(Array.from(
          { length: l.n },
          (_, i) => {
            const u = i / (l.n - 1), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
            return V(
              from.x * a + mid.x * b + to.x * c,
              from.y * a + mid.y * b + to.y * c,
              from.z * a + mid.z * b + to.z * c
            );
          }
        ), FRONT);
        return to;
      }
    };
  };
  const FRONT = V(0, 0, 1), SIDE = y => V(y.y, -y.x, 0);

  const wide = y => y < 0 ? 1 + .13 * sin(-y * PI * .8) : 1;
  /** Body, face and headset shared by all three. Bones: hip, waist, head, crown, and two cheeks. */
  const base = (g, kind, R) => {
    const root = group(g),
      C = .75,
      hip = bone(root),
      waist = bone(hip, 0, .34),
      head = bone(waist, 0, .26),
      crown = bone(head, 0, .55),
      cheeks = [-1, 1].map(s => bone(head, s * .42, -.06, .16)),
      HEAD = .6,
      CROWN = 1.15,
      keep = [];
    const geo = new THREE.SphereGeometry(1, 72, 56), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i), k = wide(y);
      a.setXYZ(i, a.getX(i) * k * R[0], C + (y < 0 ? y * .8 : y) * R[1], a.getZ(i) * k * R[2]);
    }
    geo.computeVertexNormals();
    const body = skin(
      root,
      geo,
      soft(SKIN[kind]),
      [hip, waist, head, crown, ...cheeks],
      (x, y, z) => {
        const p = smooth(y, .04, .36),
          q = smooth(y, .28, .6),
          r = smooth(y, 1.1, 1.75) * .85,
          ck = [-1, 1].map(s => kind === 'eka' ? .95 * (1 - smooth(
            Math.hypot(x - s * .86, (y - .62) * 1.15, z - .38),
            .06,
            .47
          )) : 0),
          f = 1 - ck[0] - ck[1];
        return [(1 - p) * f, p * (1 - q) * f, q * (1 - r) * f, q * r * f, ...ck];
      }
    );
    const on = (a, b, lift = 0) => {
      const d = V(sin(a) * cos(b), sin(b), cos(a) * cos(b)),
        j = wide(d.y),
        n = V(d.x / R[0], d.y / R[1], d.z / R[2]).normalize(),
        f = group(
          head,
          d.x * R[0] * j + n.x * lift,
          C + d.y * R[1] * (d.y < 0 ? .8 : 1) + n.y * lift - HEAD,
          d.z * R[2] * j + n.z * lift
        );
      f.quaternion.setFromUnitVectors(FRONT, n);
      keep.push(f);
      return f;
    };
    const eyes = [-1, 1].map(s => {
      const e = on(s * .38, .04, .01);
      ball(e, INK, [0, 0, 0], [.105, .135, .06], .12);
      e.shine = [
        ball(e, '#fff', [-.032, .05, .052], [.036, .036, .015], .3),
        ball(e, '#fff', [.032, -.045, .052], [.017, .017, .01], .3)
      ];
      ball(on(s * .66, -.14, .005), PINK, [0, 0, 0], [.125, .075, .025], .8);
      return e;
    });
    const mouth = on(0, -.06, .02), lips = group(mouth);
    for (const s of [-1, 1]) {
      const o = add(
        lips,
        new THREE.TorusGeometry(.058, .016, 10, 20, PI),
        mat(INK, .5),
        s * .058,
        .02,
        .01
      );
      o.rotation.z = PI;
    }
    // Headset, sitting just behind the ears.
    const set = group(head, 0, .98 - HEAD, -.2),
      dark = mat('#33233f', .45),
      band = add(set, new THREE.TorusGeometry(1, .05, 14, 60, PI), dark);
    band.scale.set(R[0] * 1.01, R[1] * .88, 1.5);
    for (const s of [-1, 1]) {
      const c = group(set, s * R[0] * 1.0, -.05, .12);
      c.rotation.z = PI / 2;
      add(c, new THREE.CylinderGeometry(.2, .2, .16, 36), dark);
      add(c, new THREE.CylinderGeometry(.13, .13, .2, 36), mat(GEAR[kind], .35));
    }
    // Moves the spine. Each bone is a little slower than the one under it.
    const sp = {
      sq: spring(210, .3, 1),
      roll: spring(60, .5),
      roll2: spring(38, .42),
      yaw: spring(46, .62),
      pitch: spring(60, .6),
      top: spring(120, .22),
      top2: spring(120, .22)
    };
    let wasRoll = 0, wasPitch = 0;
    const move = (dt, { y = 0, squash = 1, roll = 0, yaw = 0, pitch = 0 }) => {
      const s = cl(sp.sq.to(squash, dt), .8, 1.22), t = 1 / sqrt(s);
      root.position.y = y;
      hip.scale.set(t, s, t);
      keep.forEach(k => k.scale.set(1 / t, 1 / s, 1 / t));
      const r = sp.roll.to(roll, dt),
        r2 = sp.roll2.to(roll * 1.25, dt),
        w = sp.yaw.to(yaw, dt),
        p = sp.pitch.to(pitch, dt);
      hip.rotation.set(0, w * .12, r * .18);
      waist.rotation.set(p * .25, w * .28, r * .4);
      head.rotation.set(p * .75, w * .6, r2 * .62);
      const a = (r2 - wasRoll) / dt, b = (p - wasPitch) / dt;
      wasRoll = r2;
      wasPitch = p;
      crown.rotation.set(sp.top.to(-b * .1, dt), 0, sp.top2.to(-a * .12, dt));
      crown.scale.y = mix(1, s, .5);
      root.updateMatrixWorld(true);
    };
    /** A point given in resting body space, carried along by a bone, in the mascot's own space. */
    const at = (b, x, y, z) => g.worldToLocal(b.localToWorld(V(
      x,
      y - (b === crown ? CROWN : b === head ? HEAD : 0),
      z
    )));
    const dir = (
      b,
      v
    ) => v.clone().transformDirection(b.matrixWorld).transformDirection(M.copy(g.matrixWorld).invert());
    let open = 1, seen = [0, 0];
    const face = (t, look, wide = 1, shut = 0) => {
      const c = (t + rnd(kind.length + kind.charCodeAt(0)) * 3) % 4.3,
        two = c > .24 && c < .4 && floor(t / 4.3) % 3 === 0,
        b = c < .16 ? abs(c - .08) / .08 : two ? abs(c - .32) / .08 : 1;
      open = min(mix(.06, 1, b * b), 1 - shut);
      seen = seen.map((q, i) => q + (look[i] - q) * .2);
      eyes.forEach(e => {
        e.scale.x *= wide * (1 + (1 - open) * .18);
        e.scale.y *= wide * open;
        e.shine[0].position.set(-.032 + seen[0] * .03, .05 - seen[1] * .03, .052);
      });
    };
    return { root, body, hip, waist, head, crown, cheeks, on, eyes, lips, mouth, sp, move, at, dir, face, set };
  };
  /** Ears, crest feathers and other parts that stand on the head and trail behind it. */
  const onHead = (g, b, h, pts, radius, o = {}) => {
    const len = pts.slice(1).reduce((n, q, i) => n + Math.hypot(...q.map((c, k) => c - pts[i][k])), 0),
      l = limb(g, h, len, radius, { bones: pts.length, ...o });
    let swing = 0;
    const tr = trail(
      () => pts.map((q, i) => b.at(b.crown, q[0] + swing * i / (pts.length - 1), q[1], q[2])),
      o.stiff,
      o.loose
    );
    return {
      l, step(dt, s = 0) {
        swing = s;
        const p = tr.step(dt);
        l.follow(p, b.dir(b.crown, FRONT));
        return p;
      }
    };
  };
  const tip = (r, k = .5) => u => r * u ** .0 * (u < .12 ? sqrt(cl(1 - ((.12 - u) / .12) ** 2) * .35 + .65) : 1) * (1
    - u) ** k * (1 + .25 * sin(PI * u));

  /** Crouch, jump, land. Gives height and the squash to aim for. */
  const hop = (a, h, air = .42, wind = .13) => a < 0 || a > wind + air + .1 ? { y: 0, s: 1, up: false } : a < wind
    ? { y: 0, s: 1 - .17 * sin(a / wind * PI / 2), up: false }
    : a < wind + air ? (u => ({ y: 4 * h * u * (1 - u), s: 1.13 - .12 * u, up: true }))((a - wind) / air) : {
      y: 0,
      s: .86,
      up: false
    };
  /** Where the mascot looks when nobody is pointing at it. */
  const glance = t => {
    const i = floor(t / 2.9), r = rnd(i), s = rnd(i + 40);
    return r < .4 ? [0, 0] : [(s - .5) * 1.5, (rnd(i + 80) - .5) * .5];
  };

  /** What the four smaller animals have in common: arms, feet, a hop, and looking around. */
  const pair = f => [-1, 1].map(f), small = (g, b, kind, { ears, pitch, yaw, more, duck }) => {
    const arms = pair(s => arm(g, SKIN[kind], s, .56)), feet = pair(s => {
      const f = group(g, s * .36, .08, .72);
      ball(f, kind === 'puff' ? '#ffb98f' : SKIN[kind], [0, 0, 0], [.22, .1, .26]);
      f.y = spring(260, .5, .08);
      return f;
    });
    let wasUp = false;
    return {
      ...b, start: 0, long: 1.5, step(v, t, dt, { look, act }) {
        const on = act >= 0 && act < 1.2,
          h = hop(duck ? act - .55 : act, .34),
          low = duck && on && act < .55 ? .16 * sin(PI * act / .55) : 0,
          l = look ?? glance(t);
        if (wasUp && !h.up) b.sp.sq.v -= 2;
        wasUp = h.up;
        b.move(
          dt,
          {
            y: h.y,
            squash: h.s - low + sin(t * 2.4) * .013,
            roll: .06 * sin(t * 1.2),
            yaw: l[0] * .7 + (yaw ? yaw(act) : 0),
            pitch: l[1] * .35 + (pitch ? pitch(act) : 0)
          }
        );
        b.face(t, l, 1 + (on ? .08 : 0), low * 4);
        arms.forEach((a, i) => {
          const s = i ? 1 : -1;
          a.step(dt, b.at(b.waist, s * .82, .62 - .34, .2), V(s * (h.up ? 1.3 : 1.06), (h.up ? 1.15 : .4) + h.y, .46));
        });
        ears.forEach(e => e.step(dt));
        feet.forEach(f => {
          f.position.y = f.y.to(.08 + h.y * .9, dt);
          f.rotation.x = h.up ? .45 : 0;
        });
        more && more(t);
      }
    };
  };

  const make = {
    pe(g) {
      const b = base(g, 'pe', [1.02, .94, .92]);
      b.lips.visible = false;
      for (const s of [-1, 1]) ball(b.on(s * .38, .04, -.035), CREAM, [0, 0, 0], [.27, .3, .065], .7);
      const k = b.on(0, -.07, .05), jaw = group(k, 0, -.06, -.04);
      ball(k, '#ffb03a', [0, .03, .02], [.16, .115, .17], .35);
      ball(jaw, '#ef8f1c', [0, -.02, .03], [.115, .06, .13], .4);
      const crest = [-1, 0, 1].map(a => onHead(
        g,
        b,
        '#ffcb3d',
        [0, .33, .66, 1].map((u, i) => [a * (.1 + .2 * u + .08 * u * u), 1.6 + (a ? .36 : .5) * u, -.02 - .14 * u * u]),
        tip(.1, .45),
        { stiff: 640, loose: .22 }
      ));
      const wing = [-1, 1].map(s => {
        const l = limb(
          g,
          '#5b9bea',
          .95,
          u => .3 * sqrt(cl(1 - (2 * u - 1) ** 2)) ** .8 * (1 - .28 * u),
          { flat: .4, bones: 6 }
        );
        let th = .2, curl = 0;
        const lift = spring(150, .42, .2), tr = trail(() => {
          const p = [b.at(b.waist, s * .9, 1.0 - .34, -.02)];
          for (let i = 1; i < 6; i++) {
            const a = th + curl * i, q = V(s * sin(a), -cos(a), -.05).multiplyScalar(.19);
            p.push(p[i - 1].clone().add(q));
          }
          return p;
        }, 620, .34);
        return {
          step(dt, to, c) {
            const was = th;
            th = lift.to(to, dt);
            curl = c - (th - was) / dt * .01;
            l.follow(tr.step(dt), SIDE);
          }
        };
      });
      const tail = [-1, 0, 1].map(a => {
        const l = limb(
            g,
            a ? '#5b9bea' : '#3f7fd6',
            .75,
            u => .13 * sqrt(cl(1 - (2 * u - 1) ** 2)),
            { flat: .45, bones: 5 }
          ),
          tr = trail(() => [0, 1, 2, 3, 4].map(i => b.at(
            b.hip,
            a * (.1 + .09 * i),
            .42 - .02 * i + .012 * i * i,
            -.68 - .17 * i
          )), 120, .2);
        return { step(dt) {l.follow(tr.step(dt), V(0, 1, 0));} };
      });
      const feet = [-1, 1].map(s => {
        const f = group(g, s * .3, .07, .72);
        for (const a of [-1, 0, 1]) ball(f, '#ffb03a', [a * .1, 0, .08 - abs(a) * .03], [.085, .07, .16], .6);
        f.y = spring(260, .5, .07);
        return f;
      });
      let say = 'A Site!';
      const tex = texture(400, 220, x => {
        x.fillStyle = '#fffaf0';
        pill(x, 6, 6, 388, 140, 40);
        x.beginPath();
        x.moveTo(170, 140);
        x.lineTo(230, 140);
        x.lineTo(200, 196);
        x.fill();
        x.fillStyle = '#2a1c33';
        let n = 72;
        do x.font = `${n--}px "Bagel Fat One",sans-serif`; while (n > 24 && x.measureText(say).width > 350);
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(say, 200, 80);
      });
      const talk = [[-.95, 2.62], [1, 2.74], [-.9, 3.32], [.95, 3.44]].map(([x, y], i) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
        s.position.set(x, y, .6);
        s.home = y;
        s.grow = spring(190, .42);
        g.add(s);
        return s;
      });
      let wasUp = false;
      return {
        ...b, texs: [tex], start: 75, long: 1.5, label(t) {
          say = t;
          tex.paint();
        }, step(v, t, dt, { look, act }) {
          const h = act < .62 ? hop(act, .42) : hop(act - .62, .28, .36, .08),
            on = act >= 0 && act < 1.35,
            l = look ?? glance(t);
          if (wasUp && !h.up) b.sp.sq.v -= 2;
          wasUp = h.up;
          b.move(
            dt,
            {
              y: h.y,
              squash: h.s + sin(t * 2.6) * .012,
              roll: .075 * sin(t * 1.25) + (on ? .1 * sin(act * 9) : 0),
              yaw: l[0] * .7,
              pitch: l[1] * .35 - (h.up ? .16 : 0)
            }
          );
          b.face(t, l, 1, on && !h.up && act > .1 ? .25 : 0);
          const chat = on ? max(0, sin(act * 20)) : v > 30 ? max(0, sin(t * 9)) * smooth(sin(t * .8), .2, .7) * .7 : 0;
          jaw.position.y = -.07 - chat * .085;
          jaw.rotation.x = chat * .35;
          wing.forEach((w, i) => w.step(
            dt,
            h.up ? 1.55 + .95 * sin(act * 30) : .2 + .05 * sin(t * 2.6 + i) + (i && !on ? .9 * smooth(
              sin(t * .55 + 1),
              .93,
              .99
            ) * (1 + .25 * sin(t * 14)) : 0),
            h.up ? -.1 : -.035
          ));
          tail.forEach(q => q.step(dt));
          crest.forEach((c, i) => c.step(dt, on ? .06 * (i - 1) : 0));
          feet.forEach((f, i) => {
            f.position.y = f.y.to(.07 + h.y * .92, dt);
            f.rotation.x = h.up ? .55 : 0;
          });
          const n = (v - 15) / 20;
          talk.forEach((s, i) => {
            const u = max(0, s.grow.to(cl(n - i + .5), dt));
            s.visible = u > .05;
            s.position.y = s.home + .045 * sin(t * 1.7 + i * 1.9);
            s.scale.set(1.2 * u, .66 * u, 1);
          });
        }
      };
    },
    eka(g) {
      const b = base(g, 'eka', [1.02, .94, .92]);
      const ears = [-1, 1].map(s => {
        const pts = [0, .33, .66, 1].map(u => [s * (.6 + .2 * u), 1.32 + .4 * u, -.02]),
          e = onHead(
            g,
            b,
            SKIN.eka,
            pts,
            u => .235 * sqrt(cl(1 - (1.75 * u - .75) ** 2)),
            { flat: .55, stiff: 560, loose: .26 }
          ),
          n = limb(g, PINK, .3, u => .15 * sqrt(cl(1 - (2 * u - 1) ** 2)), { flat: .35, bones: 4, rough: .8 });
        return {
          step(dt, w) {
            const p = e.step(dt, w), f = b.dir(b.crown, FRONT);
            n.follow(p.map((q, i) => q.clone().lerp(p[min(3, i + 1)], .1).addScaledVector(f, .1)), f);
          }
        };
      });
      const belly = b.on(0, -.66, -.05);
      ball(belly, CREAM, [0, 0, 0], [.46, .26, .1]);
      const feet = [-1, 1].map(s => {
        const f = group(g, s * .36, .07, .82);
        ball(f, PINK, [0, 0, 0], [.2, .085, .24], .7);
        f.y = spring(260, .5, .07);
        return f;
      });
      const teeth = group(b.mouth, 0, -.065, .02);
      for (const s of [-1, 1]) add(teeth, new THREE.BoxGeometry(.036, .055, .02), mat('#fff', .3), s * .02, 0, 0);
      const yum = ball(b.mouth, '#7a2744', [0, -.05, -.012], [.001, .001, .03], .5);
      let label = 'Plan';
      const tex = texture(256, 300, x => {
        x.fillStyle = '#fff';
        x.fillRect(0, 0, 256, 300);
        x.fillStyle = '#d6336c';
        x.fillRect(0, 0, 256, 96);
        x.fillStyle = '#fff';
        x.font = '800 60px Figtree,sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(label, 128, 51);
        x.fillStyle = '#d3c6d8';
        pill(x, 32, 130, 192, 24, 12);
        pill(x, 32, 186, 192, 24, 12);
        pill(x, 32, 242, 120, 24, 12);
      });
      const m = mat('#fff', .6),
        card = add(
          g,
          new THREE.BoxGeometry(.48, .56, .05),
          [m, m, m, m, new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }), m]
        ),
        place = [spring(130, .6, 0), spring(130, .6, .42), spring(130, .6, 1.12)],
        size = spring(170, .5, 1),
        fat = spring(120, .26, 0),
        arms = [-1, 1].map(s => arm(g, SKIN.eka, s, .62));
      let wasUp = false, gulp = false;
      return {
        ...b, texs: [tex], start: 1, long: 1.6, label(t) {
          label = t;
          tex.paint();
        }, step(v, t, dt, { look, act }) {
          const c = cl(v, 0, 3),
            on = act >= 0 && act < 1.5,
            eat = on ? smooth(act, .12, .4) * (1 - smooth(act, .62, .8)) : 0,
            chew = on && act > .62 && act < 1.5 ? sin((act - .62) * 24) * (1 - smooth(act, 1.1, 1.5)) : 0,
            h = hop(act - .98, .16, .3, .08),
            l = look ?? (sin(t * .45) > .55 ? [0, .3] : glance(t));
          if (wasUp && !h.up) b.sp.sq.v -= 2.4;
          wasUp = h.up;
          if (on && act > .6 && !gulp) {
            gulp = true;
            fat.v += 7;
            b.sp.sq.v -= 1.6;
          }
          if (!on) gulp = false;
          b.move(
            dt,
            {
              y: h.y,
              squash: h.s + sin(t * 2.4) * .013 + chew * .014,
              roll: .06 * sin(t * 1.1 + 1),
              yaw: l[0] * .65 * (1 - eat),
              pitch: l[1] * .4 + eat * .12
            }
          );
          b.face(t, l, 1 + eat * .12, on && act > .62 ? .55 : 0);
          const f = fat.to(c / 3, dt);
          b.cheeks.forEach((o, i) => {
            const s = i ? 1 : -1;
            o.scale.set(1 + f * .34 + chew * .03 * s, 1 + f * .24 - chew * .03 * s, 1 + f * .26);
            o.position.set(s * (.42 + f * .03), -.06, .16);
          });
          const q = b.at(b.head, 0, .64, 1.02),
            r = b.at(b.waist, 0, .31 - .34, 1.14 + f * .06),
            goal = [mix(r.x, q.x, eat), mix(r.y, q.y, eat) + .012 * sin(t * 2.4), mix(r.z, q.z, eat)];
          const p = place.map((s, i) => s.to(goal[i], dt)),
            z = max(.01, size.to(on && act > .5 && act < .95 ? 0 : 1, dt));
          card.position.set(...p);
          card.scale.setScalar(z);
          card.rotation.set(-.12 - eat * .5, b.sp.yaw.x * .4, b.sp.roll.x * .8);
          yum.scale.set(.001 + eat * .12, .001 + eat * .12, .03);
          b.lips.visible = teeth.visible = eat < .3;
          arms.forEach((a, i) => {
            const s = i ? 1 : -1,
              e = mix(.27, .2, eat),
              d = V(s * e, -.06, .05).applyEuler(card.rotation);
            a.step(dt, b.at(b.waist, s * .8, .56 - .34, .42), V(...p).add(d));
          });
          ears.forEach((e, i) => e.step(dt, (i ? 1 : -1) * (.05 * max(0, sin(t * 1.3 + i * 2) - .8) * 5) + chew * .03));
          feet.forEach((o, i) => {
            o.position.y = o.y.to(.07 + h.y * .9, dt);
            o.rotation.x = h.up ? .4 : -.12 * max(0, sin(t * 5 + i * PI)) * smooth(sin(t * .5), .6, .9);
          });
        }
      };
    },
    boo(g) {
      const b = base(g, 'boo', [.92, .86, .82]);
      b.lips.position.y = 0;
      let perk = 0;
      const ears = [-1, 1].map(s => {
        const pts = () => [0, .25, .5, .75, 1].map(u => [
            s * (.5 + (.26 - .2 * perk) * u + .05 * u * u),
            1.26 + (.56 + .1 * perk) * u,
            -.02 + .03 * u * u
          ]),
          mk = (h, r, len, o) => limb(g, h, len, r, { bones: 5, ...o }),
          out = mk(SKIN.boo, tip(.27, .62), .62, { flat: .5 }),
          inn = mk(PINK, tip(.16, .62), .44, { flat: .34, rough: .8 }),
          tr = trail(() => pts().map(q => b.at(b.crown, ...q)), 620, .24);
        return {
          step(dt) {
            const p = tr.step(dt), f = b.dir(b.crown, FRONT);
            out.follow(p, f);
            inn.follow([.12, .3, .48, .66, .82].map(u => {
              const k = u * 4, i = min(3, floor(k));
              return p[i].clone().lerp(p[i + 1], k - i).addScaledVector(f, .13 * (1 - u * .7));
            }), f);
          }
        };
      });
      const gasp = ball(b.mouth, '#7a2744', [0, -.02, 0], [.08, .11, .04], .5);
      const box = group(g), X = 1.12, Z = 1.04, H = .74, c = mat('#e3aa68', .85), flaps = [];
      for (const s of [-1, 1]) {
        add(box, new THREE.BoxGeometry(X * 2 + .08, H, .08), c, 0, H / 2, s * Z);
        add(box, new THREE.BoxGeometry(.08, H, Z * 2), c, s * X, H / 2, 0);
        const f = group(box, s * X, H, 0);
        add(f, new THREE.BoxGeometry(.4, .06, Z * 1.9), mat('#f3c78c', .85), s * .2, 0, 0);
        f.s = s;
        f.a = spring(110, .2, .5);
        flaps.push(f);
      }
      add(box, new THREE.BoxGeometry(.32, H, .02), mat('#fbe0b5', .6), 0, H / 2, Z + .05);
      const thud = spring(240, .24, 1);
      const arms = [-1, 1].map(s => arm(g, SKIN.boo, s, .78));
      const tl = limb(
          g,
          SKIN.boo,
          1.75,
          u => .105 * sqrt(cl(u / .05)) * (1 - .22 * u) * sqrt(cl(1 - ((u - .94) / .06) ** 2 * (u > .94 ? 1 : 0))),
          { bones: 8 }
        ),
        tail = trail(
          () => [
            [.85, .3, -.85],
            [.92, .74, -1],
            [1.02, 1.12, -1.06],
            [1.2, 1.42, -1.06],
            [1.3, 1.72, -1.02],
            [1.26, 2, -.98],
            [1.08, 2.18, -.94],
            [.86, 2.16, -.9]
          ].map((q, i) => V(q[0] + .03 * i * sin(T * 1.9 - i * .55), q[1] + .012 * i * sin(T * 1.3 - i * .4), q[2])),
          150,
          .2
        );
      let T = 0;
      const bang = group(g), top = add(bang, drop(.13, .46), mat('#ff6f61', .4), 0, .62, 0);
      top.rotation.x = PI;
      ball(bang, '#ff6f61', [0, .02, 0], [.095, .095, .095], .4);
      const rise = spring(120, .42, .5), pop = spring(210, .3);
      let was = 0;
      return {
        ...b, box, bang, start: 4.3, long: 1.7, step(v, t, dt, { look, act }) {
          T = t;
          const on = act >= 0 && act < 1.7,
            want = cl(on ? act < .62 ? 0 : 5 : v, 0, 5),
            s = rise.to(want, dt),
            l = look ?? glance(t),
            yell = on && act > .62 ? 1 - smooth(act, 1.25, 1.65) : 0;
          if (want - was > 1.5) {
            thud.v += 2.6;
            flaps.forEach(f => f.a.v -= 9);
            b.sp.sq.v += 1.6;
          }
          was = want;
          const up = -.16 + min(s, 5.5) * .118;
          b.move(
            dt,
            {
              y: up,
              squash: .97 + s * .025 + sin(t * 2.3) * .013,
              roll: .05 * sin(t * 1.15) + (on ? .05 * sin(act * 7) * yell : 0),
              yaw: l[0] * .7 * (s < 1.2 ? .9 : 1),
              pitch: l[1] * .3 - yell * .12
            }
          );
          const o = smooth(s, 2.2, 3.2);
          b.lips.visible = o < .4;
          gasp.visible = o >= .4;
          gasp.scale.set(.05 + max(0, s) * .009 + yell * .03, .05 + max(0, s) * .015 + yell * .05, .04);
          b.face(t, l, .88 + max(0, s) * .07, 0);
          perk = cl(s / 5);
          ears.forEach(e => e.step(dt));
          thud.to(1, dt);
          box.scale.set(2 - thud.x, thud.x, 2 - thud.x);
          flaps.forEach(f => f.rotation.z = -f.s * f.a.to(.5 - .1 * sin(t * 1.1 + f.s), dt));
          arms.forEach((a, i) => {
            const q = i ? 1 : -1,
              rim = V(q * .6, H + .07, Z + .06),
              wave = !on && i === 1 && s > 3 ? smooth(sin(t * .6 + 2), .9, .97) : 0,
              air = V(q * (1.2 + .05 * sin(t * 17 + i)), 1.62 + up, .62);
            if (wave) rim.lerp(V(1.28 + .2 * sin(t * 9), 1.6 + up, .55), wave);
            a.step(dt, b.at(b.waist, q * .72, .6 - .34, .3), rim.lerp(air, yell));
          });
          tl.follow(tail.step(dt), FRONT);
          const z = max(0, pop.to(s > 3.4 ? 1 : 0, dt)), head = b.at(b.crown, 0, 1.61, 0);
          bang.visible = z > .03;
          bang.position.set(head.x * .8, head.y + .32, .2);
          bang.scale.setScalar(max(.01, z));
          bang.rotation.z = sin(t * 3.2) * .1;
        }
      };
    },
// The four animals for the agent types. They share the mascots' body, face, headset, arms and springs.
// Bonk goes in first: a small rhino that charges with its head down.
    bonk(g) {
      const b = base(g, 'bonk', [1.02, .94, .92]),
        ears = pair(s => onHead(
          g,
          b,
          SKIN.bonk,
          [0, .33, .66, 1].map(u => [s * (.56 + .16 * u), 1.36 + .36 * u, -.02]),
          u => .2 * sqrt(cl(1 - (1.75 * u - .75) ** 2)),
          { flat: .55, stiff: 560, loose: .26 }
        ));
      const nose = b.on(0, -.2, -.02);
      ball(nose, '#ffc4cf', [0, 0, 0], [.36, .24, .17]);
      for (const s of [-1, 1]) ball(nose, INK, [s * .12, .03, .165], [.03, .042, .02], .4);
      b.lips.position.set(0, -.13, .13);
      const horn = add(b.on(0, .12, -.06), drop(.16, .62), mat(CREAM, .5));
      horn.rotation.x = .62;
      const tie = add(horn, new THREE.TorusGeometry(.13, .035, 12, 28), mat(GEAR.bonk, .5), 0, .1, 0);
      tie.rotation.x = PI / 2;
      return small(g, b, 'bonk', { ears, pitch: a => a >= 0 && a < 1 ? .5 * sin(PI * cl(a / .5)) : 0 });
    },
// Peep looks for people: a frog with big goggles.
    peep(g) {
      const b = base(g, 'peep', [1.04, .84, .92]);
      ball(b.on(0, -.78, -.05), CREAM, [0, 0, 0], [.46, .24, .1]);
      b.lips.scale.setScalar(1.7);
      b.lips.position.y = .02;
      b.eyes.forEach((e, i) => {
        const s = i ? 1 : -1, k = group(b.head, s * .44, .98, .3);
        ball(k, SKIN.peep, [0, 0, 0], [.36, .36, .33]);
        ball(k, '#fff', [0, .02, .2], [.27, .27, .15], .3);
        const o = add(k, new THREE.TorusGeometry(.29, .06, 16, 44), mat(GEAR.peep, .4), 0, .02, .24);
        o.scale.z = 1.3;
        const p = group(k, -s * .03, .02, .35);
        e.position.set(0, 0, 0);
        e.quaternion.identity();
        p.add(e);
      });
      b.set.children[0].visible = false;
      return small(g, b, 'peep', { ears: [], yaw: a => a >= 0 && a < 1.1 ? .9 * sin(a / 1.1 * PI * 2) : 0 });
    },
// Puff blocks the view: a sheep made of smoke.
    puff(g) {
      const b = base(g, 'puff', [.98, .9, .88]),
        q = b.body.geometry.attributes.position,
        c = [],
        w = new THREE.Color(SKIN.puff).convertSRGBToLinear(),
        f = new THREE.Color('#ffcfae').convertSRGBToLinear();
      for (let i = 0; i < q.count; i++) {
        const u = q.getZ(i) < 0 ? 0 : 1 - smooth(Math.hypot(
          q.getX(i) / .7,
          (q.getY(i) - .78) / .5
        ), .86, 1), k = w.clone().lerp(f, u);
        c.push(k.r, k.g, k.b);
      }
      b.body.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      b.body.material.color.set('#fff');
      b.body.material.vertexColors = true;
      const wool = [];
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * PI * 2;
        wool.push([sin(a) * .98, .06 + cos(a) * .7, .27]);
      }
      for (let i = 0; i < 9; i++) wool.push(
        [i / 9 * PI * 2, .95, .36],
        [1.35 + i / 8 * 3.6, .35, .36],
        [1.35 + i / 8 * 3.6, -.25, .33]
      );
      wool.push([0, 1.5, .36]);
      for (const [a, h, z] of wool) ball(b.on(a, h, -.1), SKIN.puff, [0, 0, 0], [z, z, z], .85);
      const ears = pair(s => onHead(
        g,
        b,
        '#ffb98f',
        [0, .33, .66, 1].map(u => [s * (.82 + .36 * u), 1.2 - .1 * u - .22 * u * u, .22]),
        u => .15 * sqrt(cl(1 - (2 * u - 1) ** 2)),
        { flat: .6, stiff: 420, loose: .24 }
      ));
      const fog = [0, 1, 2].map(i => ball(g, '#a9d3ff', [0, 0, 0], [.1, .1, .1], .8));
      return small(g, b, 'puff', {
        ears, more(t) {
          fog.forEach((o, i) => {
            const u = (t * .22 + i / 3) % 1;
            o.position.set(1.15 + .12 * sin(t + i * 2), 1.5 + u * .85, .1);
            o.scale.setScalar(.03 + .15 * sin(PI * u));
          });
        }
      });
    },
// Dome guards a place: a tortoise under its own roof.
    dome(g) {
      const b = base(g, 'dome', [.96, .86, .86]), roof = group(b.head, 0, .2, -.14);
      roof.rotation.x = -.5;
      b.set.children[0].visible = false;
      const cap = add(roof, new THREE.SphereGeometry(1, 56, 30, 0, PI * 2, 0, PI * .5), mat('#3fa89d'));
      cap.scale.set(1.12, 1.0, 1.08);
      const rim = add(roof, new THREE.TorusGeometry(1, .1, 18, 64), mat(CREAM, .6));
      rim.rotation.x = PI / 2;
      rim.scale.set(1.11, 1.07, 1);
      for (const [a, h] of [[0, .62], [1.05, .55], [-1.05, .55], [2.4, .6], [-2.4, .6], [0, 1.45]]) {
        const d = V(sin(a) * cos(h) * 1.12, sin(h), cos(a) * cos(h) * 1.08),
          k = group(roof, d.x * .985, d.y * .985, d.z * .985);
        k.quaternion.setFromUnitVectors(FRONT, V(d.x / 1.25, d.y, d.z / 1.17).normalize());
        ball(k, '#8fe0c8', [0, 0, 0], [.21, .21, .07], .6);
      }
      return small(g, b, 'dome', { ears: [], duck: true });
    }
  };

  /** Runs a mascot at a fixed pace, so the same time always gives the same picture. */
  const rig = (g, kind) => {
    const m = make[kind](g);
    let t = 0;
    return {
      ...m,
      time: () => t,
      run(to, v, o) {
        for (let n = 0; t < to - 1e-6 && n < 4000; n++) {
          const d = min(1 / 120, to - t);
          t += d;
          const p = typeof o === 'function' ? o(t) : o;
          m.step(typeof v === 'function' ? v(t) : v, t, d, { look: p.look ?? null, act: p.act ?? -1 });
        }
      }
    };
  };

  const Mochi = (canvas, kind) => {
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    r.outputEncoding = THREE.sRGBEncoding;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .1, 60);
    cam.position.set(0, 3.4, 12.8);
    cam.lookAt(0, 1.62, 0);
    sc.add(new THREE.HemisphereLight(0xffffff, 0xffd9c4, .62));
    const l = new THREE.DirectionalLight(0xfff4e6, .7);
    l.position.set(-1.8, 9, 5);
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    Object.assign(l.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 1, far: 20 });
    l.shadow.normalBias = .04;
    l.shadow.radius = 7;
    sc.add(l);
    const back = new THREE.DirectionalLight(new THREE.Color(GEAR[kind]), .75);
    back.position.set(4, 4, -5);
    sc.add(back);
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.ShadowMaterial({ opacity: .26 }));
    floorMesh.rotation.x = -PI / 2;
    floorMesh.receiveShadow = true;
    sc.add(floorMesh);
    const g = group(sc), m = rig(g, kind);
    let want = m.start, turn = 0, spin = 0, look = null, act = -1, see = true, last = 0, clock = 1, at = null;
    const draw = () => {
      g.rotation.y = turn;
      r.render(sc, cam);
    }, now = () => {
      m.run(m.time() + 4, want, { look: [0, 0] });
      draw();
    };
    const size = () => {
      const w = canvas.clientWidth || 360, h = canvas.clientHeight || 400;
      r.setPixelRatio(min(devicePixelRatio || 1, 2));
      r.setSize(w, h, false);
      cam.aspect = w / h;
      cam.fov = w / h < .8 ? 2 * Math.atan(Math.tan(10 * PI / 180) * .8 / (w / h)) * 180 / PI : 20;
      cam.updateProjectionMatrix();
      if (still) now(); else if (clock > 1) draw();
    };
    const tick = ms => {
      requestAnimationFrame(tick);
      const t = ms / 1000, dt = min(.05, t - last);
      last = t;
      if (!see || dt <= 0) return;
      clock += dt;
      if (act >= 0) {
        act += dt;
        if (act > m.long) act = -1;
      }
      if (at === null) {
        spin *= .94;
        turn += spin - turn * .02;
      }
      const from = clock, a = act;
      m.run(clock, want, s => ({ look, act: a < 0 ? -1 : max(0, a - (from - s)) }));
      draw();
    };
    canvas.addEventListener('pointerdown', e => {
      at = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => at = null);
    canvas.addEventListener('pointerleave', () => look = null);
    canvas.addEventListener('pointermove', e => {
      const b = canvas.getBoundingClientRect();
      look = [((e.clientX - b.left) / b.width - .5) * 1.4, ((e.clientY - b.top) / b.height - .5) * 1.4];
      if (at !== null) {
        spin = (e.clientX - at) * .012;
        turn += spin;
        at = e.clientX;
      }
      if (still) draw();
    });
    const api = {
      set(n) {
        want = n;
        if (still) now();
      }, play() {if (still) now(); else if (act < 0) act = 0;}, label(t) {
        m.label && m.label(t);
        if (still) now();
      }, repaint() {
        (m.texs || []).forEach(t => t.paint());
        if (still) now();
      }, look(p) {look = p;}
    };
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const io = new IntersectionObserver(e => see = e[e.length - 1].isIntersecting);
    io.observe(canvas);
    m.run(1, want, {});
    size();
    draw();
    if (!still) requestAnimationFrame(tick);
    return api;
  };
  Mochi.rig = rig;
  Mochi.kit = { group, mat, ball, add };
  return Mochi;
})();
