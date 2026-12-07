import * as THREE from 'three';
import { ball, box, cyl, mat, rod } from './common';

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

export function makeSpeaker(): THREE.Group {
  const g = new THREE.Group();
  const body = box(0.5, 0.26, 0.24, 0x2f3640);
  const c1 = cyl(0.09, 0.09, 0.02, 0x00d2d3, 10, false);
  c1.rotation.x = Math.PI / 2;
  c1.position.set(-0.13, 0, -0.125);
  const c2 = c1.clone();
  c2.position.x = 0.13;
  const handle = box(0.36, 0.04, 0.04, 0x111111);
  handle.position.y = 0.16;
  g.add(body, c1, c2, handle);
  return g;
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
