import * as THREE from 'three';
import { ROAD_HALF } from './config';
import { ball, box, cone, cyl, mat, pick, rand } from './models/common';

const RECYCLE_Z = 30;
/** Street lamp heads: lit up at night. */
const LAMP_MAT = new THREE.MeshLambertMaterial({ color: 0xfff3c4, emissive: 0xffd98a, emissiveIntensity: 0, flatShading: true });

/** Objects laid out along z that wrap around once they pass behind the camera. */
class Recycler {
  private readonly items: THREE.Object3D[] = [];

  constructor(
    parent: THREE.Object3D,
    count: number,
    private readonly span: number,
    make: (i: number) => THREE.Object3D,
    private readonly place: (o: THREE.Object3D) => void = () => {},
    jitter = 0,
  ) {
    for (let i = 0; i < count; i++) {
      const o = make(i);
      o.position.z = RECYCLE_Z - (span / count) * (i + 0.5) + rand(-jitter, jitter);
      place(o);
      parent.add(o);
      this.items.push(o);
    }
  }

  update(dz: number) {
    for (const o of this.items) {
      o.position.z += dz;
      if (o.position.z > RECYCLE_Z) {
        o.position.z -= this.span;
        this.place(o);
      }
    }
  }
}

export class World {
  readonly root = new THREE.Group();
  private readonly recyclers: Recycler[] = [];
  private readonly water: THREE.Mesh;
  private t = 0;

  /** Street lamps glow as night falls. */
  setNight(k: number) {
    LAMP_MAT.emissiveIntensity = 1.2 * k;
  }

  constructor(scene: THREE.Scene) {
    scene.add(this.root);

    // --- static ground layers (the camera barely moves, so these never need to scroll) ---
    const plane = (w: number, d: number, color: number, x: number, y: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, -150);
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    plane(160, 420, 0x9ed774, 60, 0); // grass, right side
    plane(14, 420, 0x9ed774, -10, 0); // grass strip between road and river
    plane(ROAD_HALF * 2 + 0.5, 420, 0xffffff, 0, 0.005); // road edge lines
    plane(ROAD_HALF * 2, 420, 0xe48b6c, 0, 0.01); // the bike road (classic reddish)
    plane(3.2, 420, 0xefe3c8, 6.4, 0.008); // pedestrian path
    plane(1.2, 420, 0xd9cfb8, -16.6, 0.25); // river embankment
    this.water = plane(420, 420, 0x5fb8e6, -227, -0.15);

    // far bank (beyond the river)
    const far = new THREE.Mesh(new THREE.PlaneGeometry(200, 420), mat(0x8fc27a, { fog: false }));
    far.rotation.x = -Math.PI / 2;
    far.position.set(-235, 0.05, -150);
    this.root.add(far);

    // --- scrolling details ---
    // dashed center line
    this.recyclers.push(
      new Recycler(this.root, 30, 180, () => {
        const d = box(0.12, 0.02, 2.4, 0xffd34e, false);
        d.position.set(0, 0.02, 0);
        d.receiveShadow = true;
        return d;
      }),
    );

    // trees on the right, a few on the river side
    this.recyclers.push(
      new Recycler(
        this.root,
        34,
        200,
        () => makeTree(),
        (o) => {
          const right = Math.random() < 0.8;
          o.position.x = right ? rand(9.5, 30) : rand(-13.5, -5);
          o.scale.setScalar(rand(0.8, 1.35));
          o.rotation.y = rand(0, Math.PI * 2);
        },
        3,
      ),
    );

    // street lamps both sides of the road
    this.recyclers.push(
      new Recycler(this.root, 8, 200, (i) => makeLamp(i % 2 === 0 ? 1 : -1), () => {}),
    );

    // benches & bushes along the pedestrian path
    this.recyclers.push(
      new Recycler(
        this.root,
        12,
        200,
        (i) => (i % 3 === 0 ? makeBench() : makeBush()),
        (o) => {
          o.position.x = o.userData.bench ? 8.6 : Math.random() < 0.5 ? rand(-6.5, -4.2) : rand(8.4, 9.4);
        },
        4,
      ),
    );

    // convenience-store tents & picnic people (Han river vibes)
    this.recyclers.push(
      new Recycler(
        this.root,
        2,
        260,
        () => makeStore(),
        (o) => {
          o.position.x = rand(14, 20);
        },
      ),
    );

    // water sparkles
    this.recyclers.push(
      new Recycler(
        this.root,
        40,
        220,
        () => {
          const s = box(rand(0.6, 1.8), 0.02, 0.12, 0xe8f8ff, false);
          return s;
        },
        (o) => {
          o.position.x = rand(-60, -18);
          o.position.y = -0.1;
        },
        3,
      ),
    );

    // skyline across the river (unfogged, pale)
    this.recyclers.push(
      new Recycler(
        this.root,
        26,
        520,
        () => makeApartment(),
        (o) => {
          o.position.x = rand(-170, -145);
        },
        6,
      ),
    );

    // bridges crossing the river (and the bike road)
    this.recyclers.push(new Recycler(this.root, 2, 640, () => makeBridge()));
  }

  update(dt: number, speed: number) {
    const dz = speed * dt;
    for (const r of this.recyclers) r.update(dz);
    this.t += dt;
    this.water.position.y = -0.15 + Math.sin(this.t * 1.3) * 0.03;
  }
}

// ---------------- scenery builders ----------------

function makeTree(): THREE.Object3D {
  const g = new THREE.Group();
  const trunk = cyl(0.14, 0.2, 1.4, 0x8d6e4b, 6);
  trunk.position.y = 0.7;
  g.add(trunk);
  const greens = [0x5cbf5a, 0x4caf50, 0x7ccf5f, 0x3e9f5b];
  if (Math.random() < 0.5) {
    const c1 = cone(1.1, 1.8, pick(greens));
    c1.position.y = 2.1;
    const c2 = cone(0.8, 1.4, pick(greens));
    c2.position.y = 2.9;
    g.add(c1, c2);
  } else {
    const b = ball(1.05, pick(greens), 0);
    b.position.y = 2.2;
    const b2 = ball(0.7, pick(greens), 0);
    b2.position.set(0.5, 2.7, 0.2);
    g.add(b, b2);
  }
  return g;
}

function makeLamp(side: number): THREE.Object3D {
  const g = new THREE.Group();
  g.position.x = side * (ROAD_HALF + 0.9);
  const pole = cyl(0.06, 0.08, 4, 0x4a5568, 6);
  pole.position.y = 2;
  const arm = box(0.9, 0.08, 0.08, 0x4a5568);
  arm.position.set(-side * 0.4, 3.95, 0);
  const lamp = box(0.4, 0.14, 0.24, 0xfff3c4);
  lamp.material = LAMP_MAT;
  lamp.position.set(-side * 0.8, 3.85, 0);
  g.add(pole, arm, lamp);
  return g;
}

function makeBench(): THREE.Object3D {
  const g = new THREE.Group();
  g.userData.bench = true;
  const seat = box(0.5, 0.08, 1.6, 0xb5835a);
  seat.position.y = 0.45;
  const back = box(0.08, 0.4, 1.6, 0xb5835a);
  back.position.set(0.24, 0.72, 0);
  const l1 = box(0.4, 0.45, 0.08, 0x555555);
  l1.position.set(0, 0.22, -0.65);
  const l2 = l1.clone();
  l2.position.z = 0.65;
  g.add(seat, back, l1, l2);
  return g;
}

function makeBush(): THREE.Object3D {
  const b = ball(rand(0.4, 0.7), pick([0x6ccf62, 0x5ab552, 0x8bd86d]), 0);
  b.position.y = 0.3;
  b.scale.y = 0.7;
  return b;
}

function makeStore(): THREE.Object3D {
  const g = new THREE.Group();
  const body = box(4, 2.6, 3, 0xffffff);
  body.position.y = 1.3;
  const stripe = box(4.05, 0.4, 3.05, 0x00a86b);
  stripe.position.y = 2.4;
  const roof = box(4.4, 0.15, 3.4, 0x2d3436);
  roof.position.y = 2.68;
  const door = box(0.05, 1.8, 1.2, 0x9bd5ff, false);
  door.position.set(-2.02, 0.9, 0);
  g.add(body, stripe, roof, door);
  // tables with parasols
  for (const z of [-3.2, 3.2]) {
    const pole = cyl(0.04, 0.04, 2, 0xffffff, 5);
    pole.position.set(-4, 1, z);
    const top = cone(1.2, 0.5, z < 0 ? 0xff6b6b : 0xffd166, 8);
    top.position.set(-4, 2.1, z);
    const table = cyl(0.6, 0.6, 0.06, 0xffffff, 10);
    table.position.set(-4, 0.7, z);
    g.add(pole, top, table);
  }
  return g;
}

function makeApartment(): THREE.Object3D {
  const h = rand(18, 48);
  const w = rand(8, 16);
  const color = pick([0xdbe7f3, 0xe8eef5, 0xcfdceb, 0xf2e9e1]);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, rand(8, 14)), mat(color, { fog: false }));
  m.position.y = h / 2;
  return m;
}

function makeBridge(): THREE.Object3D {
  const g = new THREE.Group();
  const deckColor = 0xd5dbe3;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(260, 1.2, 8), mat(deckColor));
  deck.position.set(-100, 7.5, 0);
  deck.castShadow = true;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(260, 0.6, 0.2), mat(0x3a86ff));
  rail.position.set(-100, 8.4, -3.9);
  const rail2 = rail.clone();
  rail2.position.z = 3.9;
  g.add(deck, rail, rail2);
  for (const x of [-6, 10.5, -40, -80, -120, -160, 24]) {
    const p = box(2, 7.5, 3, 0xc3cad3);
    p.position.set(x, 3.75, 0);
    g.add(p);
  }
  // an arch for a bit of landmark flavor
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI;
    const seg = box(4.2, 0.7, 0.7, 0xff6b4a);
    seg.position.set(-100 + Math.cos(a) * 40, 8 + Math.sin(a) * 14, 0);
    seg.rotation.z = a + Math.PI / 2;
    g.add(seg);
  }
  return g;
}
