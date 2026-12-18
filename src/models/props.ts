import * as THREE from 'three';
import { ball, box, cyl, mat, pick, rod } from './common';

export interface BikeModel {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  seatY: number;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Bicycle facing -z, wheels on the ground. */
export function makeBike(frame: number, opts: { basket?: boolean; fixie?: boolean } = {}): BikeModel {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const R = 0.34;
  const tireGeo = new THREE.TorusGeometry(R, 0.045, 5, 14);
  for (const z of [-0.56, 0.56]) {
    const w = new THREE.Group();
    w.position.set(0, R, z);
    const tire = new THREE.Mesh(tireGeo, mat(0x222831));
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    w.add(tire);
    // spokes so rotation is visible
    const spokeColor = opts.fixie ? frame : 0xcfd6e0;
    const s1 = box(0.02, R * 2, 0.03, spokeColor, false);
    const s2 = s1.clone();
    s2.rotation.x = Math.PI / 2;
    w.add(s1, s2);
    root.add(w);
    wheels.push(w);
  }
  const r = 0.035;
  const bb = V(0, 0.33, 0.05); // bottom bracket
  const seat = V(0, 0.88, 0.25);
  const head = V(0, 0.85, -0.42);
  root.add(
    rod(bb, seat, r, frame),
    rod(seat, head, r, frame),
    rod(bb, head, r, frame),
    rod(bb, V(0, R, 0.56), r, frame),
    rod(seat, V(0, R, 0.56), r, frame),
    rod(head, V(0, R, -0.56), r, frame),
  );
  const saddle = box(0.14, 0.05, 0.26, 0x2d3436);
  saddle.position.copy(seat).add(V(0, 0.04, 0));
  const bar = rod(V(-0.28, 0.98, -0.45), V(0.28, 0.98, -0.45), 0.025, opts.fixie ? 0xffffff : 0x2d3436);
  const stem = rod(head, V(0, 0.98, -0.45), 0.03, frame);
  root.add(saddle, bar, stem);
  if (opts.basket) {
    const b = box(0.36, 0.22, 0.28, 0xc8a165);
    b.position.set(0, 0.92, -0.68);
    root.add(b);
  }
  return { root, wheels, seatY: seat.y + 0.07 };
}

export interface KickboardModel {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  /** Top of the deck, where riders stand. */
  deckY: number;
}

/** Rental e-kickboard facing -z: long deck, small wheels, tall stem. */
export function makeKickboard(color: number): KickboardModel {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  for (const z of [-0.5, 0.5]) {
    const w = new THREE.Group();
    w.position.set(0, 0.1, z);
    const tire = cyl(0.1, 0.1, 0.07, 0x1e1e1e, 10);
    tire.rotation.z = Math.PI / 2;
    const spoke = box(0.08, 0.16, 0.03, 0x9aa5b1, false);
    w.add(tire, spoke);
    root.add(w);
    wheels.push(w);
  }
  const deck = box(0.2, 0.07, 1.05, color);
  deck.position.y = 0.17;
  const stem = rod(V(0, 0.2, -0.5), V(0, 1.1, -0.42), 0.035, color);
  const bar = rod(V(-0.27, 1.1, -0.42), V(0.27, 1.1, -0.42), 0.025, 0x2d3436);
  const light = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.04), mat(0xfff7c2, { emissive: 0xffee88 }));
  light.position.set(0, 0.95, -0.47);
  root.add(deck, stem, bar, light);
  return { root, wheels, deckY: 0.205 };
}

export interface PigeonModel {
  root: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
}

/** A plump little pigeon facing -z, feet at y=0. */
export function makePigeon(): PigeonModel {
  const root = new THREE.Group();
  const grey = pick([0x8e9aaf, 0x7d8597, 0xa5a9b4, 0x5c677d]);
  const body = ball(0.13, grey, 0);
  body.scale.set(0.9, 0.85, 1.25);
  body.position.y = 0.16;
  const head = ball(0.075, 0x6c7a89, 0);
  head.position.set(0, 0.3, -0.12);
  const neck = box(0.1, 0.06, 0.06, 0x2ecc9a, false); // iridescent collar
  neck.position.set(0, 0.25, -0.1);
  const beak = box(0.03, 0.025, 0.06, 0xf6b93b, false);
  beak.position.set(0, 0.29, -0.2);
  const tail = box(0.12, 0.03, 0.14, 0x4b5563, false);
  tail.position.set(0, 0.17, 0.18);
  root.add(body, head, neck, beak, tail);
  const wing = (s: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.09, 0.2, 0);
    const w = box(0.22, 0.025, 0.2, grey, false);
    w.position.x = s * 0.1;
    pivot.add(w);
    root.add(pivot);
    return pivot;
  };
  return { root, wingL: wing(-1), wingR: wing(1) };
}

export function makePhone(glow = false): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.15, 0.02),
    glow ? mat(0x9bf6ff, { emissive: 0x4fd1ff }) : mat(0x222222),
  );
  return m;
}

export interface DogModel {
  root: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D;
}

/** A small dog facing -z. Collar point at y≈0.42, z≈-0.2. */
export function makeDog(color: number): DogModel {
  const root = new THREE.Group();
  const body = box(0.28, 0.26, 0.55, color);
  body.position.y = 0.36;
  const head = ball(0.17, color, 1);
  head.position.set(0, 0.56, -0.33);
  const snout = box(0.12, 0.09, 0.12, color);
  snout.position.set(0, 0.52, -0.48);
  const nose = box(0.05, 0.04, 0.03, 0x222222, false);
  nose.position.set(0, 0.55, -0.55);
  const earL = box(0.07, 0.14, 0.05, 0x5d4037);
  earL.position.set(-0.11, 0.66, -0.3);
  const earR = earL.clone();
  earR.position.x = 0.11;
  root.add(body, head, snout, nose, earL, earR);
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [
    [-0.09, -0.2],
    [0.09, -0.2],
    [-0.09, 0.2],
    [0.09, 0.2],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.25, z);
    const l = box(0.07, 0.25, 0.07, color);
    l.position.y = -0.125;
    pivot.add(l);
    root.add(pivot);
    legs.push(pivot);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.45, 0.27);
  const t = box(0.05, 0.05, 0.2, color);
  t.position.z = 0.1;
  t.rotation.x = -0.6;
  tail.add(t);
  root.add(tail);
  return { root, legs, tail };
}

export interface DeerModel {
  root: THREE.Group;
  legs: THREE.Object3D[];
  ears: THREE.Object3D[];
  head: THREE.Object3D;
}

/** A water deer (고라니) facing -z: long legs, big ears, little tusks. About 1.2m tall. */
export function makeDeer(color: number): DeerModel {
  const root = new THREE.Group();
  const body = box(0.3, 0.32, 0.72, color);
  body.position.y = 0.78;
  const belly = box(0.24, 0.08, 0.5, 0xf1e3c8, false);
  belly.position.y = 0.6;
  const neck = box(0.14, 0.34, 0.14, color);
  neck.position.set(0, 0.98, -0.34);
  neck.rotation.x = 0.45;
  const head = new THREE.Group();
  head.position.set(0, 1.14, -0.44);
  const skull = ball(0.14, color, 1);
  const snout = box(0.12, 0.1, 0.16, color);
  snout.position.set(0, -0.04, -0.15);
  const nose = box(0.07, 0.05, 0.03, 0x222222, false);
  nose.position.set(0, -0.02, -0.24);
  const eyeL = box(0.04, 0.04, 0.02, 0x111111, false);
  eyeL.position.set(-0.09, 0.03, -0.1);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  const tuskL = box(0.02, 0.09, 0.02, 0xffffff, false);
  tuskL.position.set(-0.035, -0.13, -0.17);
  const tuskR = tuskL.clone();
  tuskR.position.x = 0.035;
  head.add(skull, snout, nose, eyeL, eyeR, tuskL, tuskR);
  const ears: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.09, 0.1, 0.02);
    const ear = box(0.07, 0.2, 0.05, color);
    ear.position.y = 0.09;
    const inner = box(0.04, 0.14, 0.02, 0xf8c9c0, false);
    inner.position.set(0, 0.09, -0.03);
    pivot.add(ear, inner);
    pivot.rotation.z = s * -0.5;
    head.add(pivot);
    ears.push(pivot);
  }
  const tail = box(0.08, 0.08, 0.06, 0xffffff, false);
  tail.position.set(0, 0.86, 0.38);
  root.add(body, belly, neck, head, tail);
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [
    [-0.1, -0.26],
    [0.1, -0.26],
    [-0.1, 0.26],
    [0.1, 0.26],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.66, z);
    const l = box(0.07, 0.66, 0.07, color);
    l.position.y = -0.33;
    const hoof = box(0.08, 0.06, 0.09, 0x3e2723, false);
    hoof.position.y = -0.63;
    pivot.add(l, hoof);
    root.add(pivot);
    legs.push(pivot);
  }
  return { root, legs, ears, head };
}

/** A scooter-ish e-bike ("자토바이"): fat tires, battery box, headlight. Faces -z. */
export function makeEMoto(color: number): BikeModel & { light: THREE.Mesh } {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const R = 0.3;
  const tireGeo = new THREE.TorusGeometry(R, 0.1, 6, 14);
  for (const z of [-0.6, 0.6]) {
    const w = new THREE.Group();
    w.position.set(0, R + 0.05, z);
    const tire = new THREE.Mesh(tireGeo, mat(0x1e1e1e));
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const hub = cyl(0.14, 0.14, 0.12, 0x9aa5b1, 8, false);
    hub.rotation.z = Math.PI / 2;
    w.add(tire, hub);
    root.add(w);
    wheels.push(w);
  }
  const battery = box(0.3, 0.32, 0.8, color);
  battery.position.set(0, 0.6, 0);
  const seat = box(0.28, 0.1, 0.55, 0x2d3436);
  seat.position.set(0, 0.82, 0.15);
  const fork = rod(V(0, 0.35, -0.6), V(0, 1.1, -0.5), 0.05, 0x2d3436);
  const bar = rod(V(-0.32, 1.12, -0.5), V(0.32, 1.12, -0.5), 0.03, 0x2d3436);
  const light = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), mat(0xfff7c2, { emissive: 0xffee88 }));
  light.position.set(0, 0.98, -0.6);
  const box2 = box(0.42, 0.36, 0.4, 0x9b59b6); // delivery box
  box2.position.set(0, 1.05, 0.55);
  root.add(battery, seat, fork, bar, light, box2);
  return { root, wheels, seatY: 0.9, light };
}

export interface SurreyModel {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  /** Seat top height; seats are at (±0.36, z) for z in `rows`. */
  seatY: number;
  rows: [number, number];
}

/** Han river rental family bike (2×2 seats under a striped canopy) facing -z. ~1.5m wide, 2.2m long. */
export function makeSurrey(color: number): SurreyModel {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const R = 0.27;
  for (const x of [-0.68, 0.68]) {
    for (const z of [-0.85, 0.85]) {
      const w = new THREE.Group();
      w.position.set(x, R, z);
      const tire = cyl(R, R, 0.09, 0x222831, 12);
      tire.rotation.z = Math.PI / 2;
      const spoke = box(0.1, R * 1.7, 0.04, 0xcfd6e0, false);
      w.add(tire, spoke);
      root.add(w);
      wheels.push(w);
    }
  }
  const chassis = box(1.45, 0.1, 2.1, 0x57606f);
  chassis.position.y = 0.42;
  const footboard = box(1.3, 0.05, 1.7, 0x2f3542);
  footboard.position.y = 0.3;
  const bumper = box(1.5, 0.16, 0.12, color);
  bumper.position.set(0, 0.5, -1.08);
  const bumperB = bumper.clone();
  bumperB.position.z = 1.08;
  root.add(chassis, footboard, bumper, bumperB);
  const rows: [number, number] = [-0.25, 0.55];
  for (const z of rows) {
    for (const x of [-0.36, 0.36]) {
      const seat = box(0.42, 0.08, 0.36, 0x2d3436);
      seat.position.set(x, 0.72, z);
      const back = box(0.42, 0.4, 0.06, color);
      back.position.set(x, 0.95, z + 0.2);
      const post = cyl(0.03, 0.03, 0.3, 0x9aa5b1, 6);
      post.position.set(x, 0.57, z);
      root.add(seat, back, post);
    }
  }
  // front handlebars for both front riders
  const bar = rod(V(-0.6, 0.98, -0.7), V(0.6, 0.98, -0.7), 0.025, 0x2d3436);
  const steer = rod(V(0, 0.47, -0.85), V(0, 0.98, -0.7), 0.03, 0x2d3436);
  root.add(bar, steer);
  // canopy: four poles and a striped roof
  for (const x of [-0.68, 0.68]) {
    for (const z of [-0.95, 0.95]) root.add(rod(V(x, 0.47, z), V(x, 1.95, z), 0.025, 0xdfe4ea));
  }
  const stripes = 5;
  for (let i = 0; i < stripes; i++) {
    const s = box(1.6 / stripes, 0.06, 2.25, i % 2 ? 0xffffff : color);
    s.position.set(-0.8 + (i + 0.5) * (1.6 / stripes), 1.98, 0);
    root.add(s);
  }
  return { root, wheels, seatY: 0.76, rows };
}

export interface CarModel {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  lights: THREE.Object3D;
}

/** A sedan or a small cab-over truck ("봉고") facing -z. ~2.3m wide, ~4.3m long. */
export function makeCar(kind: 'sedan' | 'truck', color: number): CarModel {
  const root = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const R = 0.36;
  for (const x of [-0.98, 0.98]) {
    for (const z of [-1.35, 1.4]) {
      const w = new THREE.Group();
      w.position.set(x, R, z);
      const tire = cyl(R, R, 0.26, 0x1e1e1e, 12);
      tire.rotation.z = Math.PI / 2;
      const hub = box(0.28, 0.3, 0.06, 0xb2bec3, false);
      w.add(tire, hub);
      root.add(w);
      wheels.push(w);
    }
  }
  const glass = 0x7ec8e3;
  if (kind === 'sedan') {
    const body = box(2.2, 0.62, 4.3, color);
    body.position.y = 0.72;
    const cabin = box(1.9, 0.58, 2.1, color);
    cabin.position.set(0, 1.3, 0.25);
    const wind = box(1.8, 0.48, 0.05, glass, false);
    wind.position.set(0, 1.3, -0.82);
    wind.rotation.x = -0.35;
    const rear = wind.clone();
    rear.position.z = 1.32;
    rear.rotation.x = 0.35;
    const sideL = box(0.04, 0.42, 1.8, glass, false);
    sideL.position.set(-0.96, 1.32, 0.25);
    const sideR = sideL.clone();
    sideR.position.x = 0.96;
    root.add(body, cabin, wind, rear, sideL, sideR);
  } else {
    // cab-over truck: tall cab at the front, open cargo bed behind
    const cab = box(2.2, 1.55, 1.5, color);
    cab.position.set(0, 1.2, -1.4);
    const wind = box(1.9, 0.62, 0.05, glass, false);
    wind.position.set(0, 1.55, -2.16);
    const bed = box(2.25, 0.18, 2.75, 0x95a5a6);
    bed.position.set(0, 0.75, 0.75);
    const sL = box(0.08, 0.45, 2.75, 0xbdc3c7);
    sL.position.set(-1.1, 1.05, 0.75);
    const sR = sL.clone();
    sR.position.x = 1.1;
    const tail = box(2.25, 0.45, 0.08, 0xbdc3c7);
    tail.position.set(0, 1.05, 2.1);
    const cargo = box(1.3, 0.6, 1.0, 0xc8a165);
    cargo.position.set(0.3, 1.15, 0.9);
    root.add(cab, wind, bed, sL, sR, tail, cargo);
  }
  const front = -2.16;
  const lights = new THREE.Group();
  for (const x of [-0.78, 0.78]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.06), mat(0xfff7c2, { emissive: 0xffee88 }));
    l.position.set(x, kind === 'sedan' ? 0.82 : 0.75, front);
    lights.add(l);
  }
  const plate = box(0.52, 0.14, 0.03, 0xf5f6fa, false);
  plate.position.set(0, 0.5, front - 0.01);
  root.add(lights, plate);
  return { root, wheels, lights };
}

// ---------- items (all centered on their own origin, ~0.4–0.6m tall so they read from afar) ----------

/** Generic energy-gel pouch: foil body, colored band, twist-off spout. No brand markings. */
export function makeGel(): THREE.Group {
  const root = new THREE.Group();
  // silver pouch with a bright brand band and a lightning mark
  const pouch = box(0.42, 0.58, 0.08, 0xdfe6e9);
  const band = box(0.43, 0.22, 0.085, 0xff6b35, false);
  band.position.y = 0.03;
  const boltA = box(0.05, 0.13, 0.09, 0xffffff, false);
  boltA.position.set(0.02, 0.07, 0);
  boltA.rotation.z = -0.45;
  const boltB = box(0.05, 0.13, 0.09, 0xffffff, false);
  boltB.position.set(-0.02, -0.01, 0);
  boltB.rotation.z = -0.45;
  const seal = box(0.43, 0.06, 0.09, 0xb2bec3, false);
  seal.position.y = -0.27;
  // slanted tear-off tab on top
  const neck = box(0.16, 0.1, 0.06, 0xdfe6e9);
  neck.position.set(0.08, 0.33, 0);
  const tab = box(0.12, 0.08, 0.065, 0xff6b35, false);
  tab.position.set(0.12, 0.41, 0);
  tab.rotation.z = -0.5;
  root.add(pouch, band, boltA, boltB, seal, neck, tab);
  return root;
}

/** A single curved banana. */
export function makeBanana(): THREE.Group {
  const root = new THREE.Group();
  const R = 0.42;
  const A = 0.8;
  const at = (k: number) => new THREE.Vector3(Math.sin(k) * R, -Math.cos(k) * R + R, 0);
  const pts = [-A, -A / 2, 0, A / 2, A].map(at);
  const body = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.075, 8, false),
    mat(0xffd43b),
  );
  body.castShadow = true;
  // rounded ends, a stalk on one end and a dark tip on the other
  const endA = ball(0.075, 0xffd43b, 1);
  endA.position.copy(at(-A));
  const endB = ball(0.075, 0xffd43b, 1);
  endB.position.copy(at(A));
  const stalk = cyl(0.03, 0.04, 0.12, 0x8d6e3f, 6);
  stalk.position.copy(at(A + 0.15));
  stalk.rotation.z = A + 0.15;
  const tip = ball(0.035, 0x4e342e, 0);
  tip.position.copy(at(-A - 0.08));
  root.add(body, endA, endB, stalk, tip);
  root.position.y = -0.1;
  return root;
}

/** Right-hand TT bar grip end, relative to the bars' origin (mirror x for the left one). */
export const TT_TIP = new THREE.Vector3(0.07, 0.095, -0.4);

/** Clip-on aero (TT) bars: two forward extensions with arm pads. Origin at the handlebar's centre, pointing -z. */
export function makeTTBar(): THREE.Group {
  const root = new THREE.Group();
  const clamp = box(0.26, 0.05, 0.08, 0x2d3436);
  root.add(clamp);
  for (const s of [-1, 1]) {
    const ext = rod(V(s * 0.07, 0.02, 0), V(s * 0.07, 0.09, -0.38), 0.018, 0x111111);
    const tip = cyl(0.022, 0.022, 0.06, 0xd63031, 6);
    tip.rotation.x = Math.PI / 2 - 0.18;
    tip.position.set(s * TT_TIP.x, TT_TIP.y, TT_TIP.z);
    const pad = box(0.09, 0.035, 0.15, 0xd63031);
    pad.position.set(s * 0.1, 0.07, 0.01);
    root.add(ext, tip, pad);
  }
  return root;
}

/** A bike helmet: rounded shell, vent ridge and chin straps (the item and the ones the player wears). */
export function makeHelmet(color = 0xff4d6d): THREE.Group {
  const root = new THREE.Group();
  const shell = ball(0.3, color, 1);
  shell.scale.set(1, 0.7, 1.2);
  const vent = box(0.08, 0.05, 0.5, 0x2d3436, false);
  vent.position.y = 0.2;
  const strapL = box(0.03, 0.22, 0.03, 0x2d3436, false);
  strapL.position.set(-0.24, -0.12, 0);
  const strapR = strapL.clone();
  strapR.position.x = 0.24;
  strapL.name = strapR.name = 'strap';
  root.add(shell, vent, strapL, strapR);
  return root;
}
