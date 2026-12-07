import * as THREE from 'three';
import { PLAYER_LIMIT } from './config';
import { box } from './models/common';
import { Person } from './models/person';
import { makeBike, type BikeModel } from './models/props';

export class Player {
  readonly root = new THREE.Group();
  private readonly lean = new THREE.Group();
  private readonly rider: Person;
  private readonly bike: BikeModel;
  x = 0;
  private vx = 0;
  private pedalPhase = 0;
  crashed = false;
  private crashT = 0;
  private crashSide = 1;

  constructor(scene: THREE.Scene) {
    this.bike = makeBike(0x00b4d8);
    this.rider = new Person({ shirt: 0xffd166, pants: 0x1e272e, skin: 0xffd8b5, hair: 0x2b2118, cap: null });
    // helmet!
    const helmet = box(0.5, 0.2, 0.58, 0xff4d6d);
    helmet.position.set(0, 0.2, 0.02);
    this.rider.head.add(helmet);
    this.rider.sitOnBike(this.bike.seatY);
    this.rider.root.position.z = 0.22;
    this.lean.add(this.bike.root, this.rider.root);
    this.root.add(this.lean);
    scene.add(this.root);
  }

  reset() {
    this.x = 0;
    this.vx = 0;
    this.crashed = false;
    this.crashT = 0;
    this.lean.rotation.set(0, 0, 0);
    this.lean.position.set(0, 0, 0);
    this.root.position.set(0, 0, 0);
  }

  update(dt: number, targetX: number, speed: number) {
    if (this.crashed) {
      this.crashT += dt;
      const t = Math.min(1, this.crashT * 2.2);
      this.lean.rotation.z = this.crashSide * t * 1.45;
      this.lean.rotation.x = -t * 0.35;
      this.lean.position.y = Math.sin(t * Math.PI) * 0.6;
      return;
    }
    const clamped = Math.max(-PLAYER_LIMIT, Math.min(PLAYER_LIMIT, targetX));
    const prev = this.x;
    this.x += (clamped - this.x) * Math.min(1, dt * 11);
    this.vx = (this.x - prev) / Math.max(dt, 1e-4);
    this.root.position.x = this.x;

    // lean into the turn & steer a little
    const targetLean = Math.max(-0.45, Math.min(0.45, -this.vx * 0.07));
    this.lean.rotation.z += (targetLean - this.lean.rotation.z) * Math.min(1, dt * 10);
    this.lean.rotation.y = -this.lean.rotation.z * 0.4;

    // pedal & roll wheels
    this.pedalPhase += dt * (4 + speed * 0.35);
    this.rider.pedal(this.pedalPhase);
    for (const w of this.bike.wheels) w.rotation.x -= (speed / 0.34) * dt;
    this.lean.position.y = Math.abs(Math.sin(this.pedalPhase)) * 0.02;
  }

  crash(fromX: number) {
    this.crashed = true;
    this.crashT = 0;
    this.crashSide = fromX > this.x ? 1 : -1;
  }
}
