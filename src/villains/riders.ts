import * as THREE from 'three';
import { box, cyl, PALETTE, pick, rand } from '../models/common';
import { Person } from '../models/person';
import { makeBike, makeEMoto, makePhone, type BikeModel } from '../models/props';
import { Villain, type Ctx, type DeathInfo } from './base';

/** A rider + bike coming toward the player (model rotated to face +z). */
abstract class OncomingRider extends Villain {
  protected readonly rider: Person;
  protected readonly bike: BikeModel;
  protected readonly lean = new THREE.Group();
  private pedalT = 0;

  constructor(bike: BikeModel, rider: Person) {
    super();
    this.bike = bike;
    this.rider = rider;
    rider.sitOnBike(bike.seatY);
    rider.root.position.z = 0.22;
    this.lean.add(bike.root, rider.root);
    this.lean.rotation.y = Math.PI;
    this.group.add(this.lean);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.28, hd: 0.8 }];
  }

  protected spin(dt: number) {
    const ground = this.ownSpeed;
    this.pedalT += dt * (3 + ground * 0.4);
    this.rider.pedal(this.pedalT);
    for (const w of this.bike.wheels) w.rotation.x -= (ground / 0.34) * dt;
  }

  protected animate(dt: number, _ctx: Ctx) {
    this.spin(dt);
  }
}

// 4. 앞에서 오는 브레이크 없는 픽시 ------------------------------------------------
export class Fixie extends OncomingRider {
  readonly id = 4;
  readonly name = '브레이크 없는 픽시';

  constructor() {
    super(
      makeBike(pick([0xff00aa, 0x00ff99, 0xffea00, 0x00e5ff]), { fixie: true }),
      new Person({ shirt: 0x111111, pants: 0x111111, cap: pick([0xff4757, 0xffffff, 0x2f3542]) }),
    );
    this.rider.body.rotation.x = -0.75; // aggressive tuck
    this.rider.head.rotation.x = 0.6;
  }

  spawn(_ctx: Ctx, z: number) {
    this.x = rand(-2.4, 2.4);
    this.z = z;
    this.ownSpeed = rand(12, 15);
  }

  death(): DeathInfo {
    return { emoji: '🚴', title: '브레이크 없는 픽시', reason: '픽시는 멈추지 않습니다. 멈출 수가 없습니다' };
  }
}

// 5. 앞에서 오는 역주행 자전거 ----------------------------------------------------
export class WrongWay extends OncomingRider {
  readonly id = 5;
  readonly name = '역주행 자전거';
  private rang = false;

  constructor() {
    super(
      makeBike(pick(PALETTE.bike), { basket: true }),
      new Person({ cap: pick([0xf1f2f6, 0xffeaa7, 0x81ecec]), shirt: pick([0xa29bfe, 0xfab1a0, 0x74b9ff]) }),
    );
  }

  spawn(_ctx: Ctx, z: number) {
    this.x = rand(-2.3, 2.3);
    this.z = z;
    this.ownSpeed = rand(5, 6.5);
    this.rang = false;
  }

  protected animate(dt: number, ctx: Ctx) {
    this.spin(dt);
    if (!this.rang && this.z > -30) {
      this.rang = true;
      ctx.audio.bell(); // rings at YOU, as if you're the problem
    }
  }

  death(): DeathInfo {
    return { emoji: '↩️', title: '역주행 자전거', reason: '"제가 맞는 방향인데요?" 정면충돌!' };
  }
}

// 6. 음주, 휴대폰 보며 오는 자전거 -----------------------------------------------
export class Distracted extends OncomingRider {
  readonly id = 6;
  readonly name = '폰·음주 자전거';
  private readonly phone: THREE.Mesh;
  private readonly bottle: THREE.Object3D;
  private drunk = false;
  private baseX = 0;
  private phase = 0;
  private amp = 1.2;
  private freq = 1.6;

  constructor() {
    super(makeBike(pick(PALETTE.bike)), new Person({}));
    this.phone = makePhone(true);
    this.phone.rotation.x = Math.PI / 2;
    this.rider.handR.add(this.phone);
    this.bottle = new THREE.Group();
    const b = cyl(0.045, 0.05, 0.22, 0x2ecc71, 6);
    const neck = cyl(0.02, 0.03, 0.08, 0x2ecc71, 6);
    neck.position.y = 0.15;
    this.bottle.add(b, neck);
    this.bottle.position.y = -0.05;
    this.rider.handL.add(this.bottle);
    // red cheeks for the drunk variant
    const blush = box(0.4, 0.06, 0.02, 0xff6b81, false);
    blush.position.set(0, -0.06, -0.24);
    blush.name = 'blush';
    this.rider.head.add(blush);
  }

  spawn(_ctx: Ctx, z: number) {
    this.drunk = Math.random() < 0.5;
    this.phone.visible = !this.drunk;
    this.bottle.visible = this.drunk;
    const blush = this.rider.head.getObjectByName('blush');
    if (blush) blush.visible = this.drunk;
    this.baseX = rand(-1.2, 1.2);
    this.phase = rand(0, Math.PI * 2);
    this.amp = rand(1.0, 1.5);
    this.freq = this.drunk ? rand(1.2, 1.8) : rand(0.7, 1.1);
    this.x = this.baseX + Math.sin(this.phase) * this.amp;
    this.z = z;
    this.ownSpeed = rand(4, 5.5);
    // phone rider stares down at the screen
    this.rider.head.rotation.x = this.drunk ? 0.2 : -0.35;
    this.rider.armR.rotation.x = this.drunk ? 1.05 : 0.6;
  }

  protected animate(dt: number, _ctx: Ctx) {
    this.spin(dt);
    const a = this.t * this.freq + this.phase;
    this.x = this.baseX + Math.sin(a) * this.amp;
    const vx = Math.cos(a) * this.amp * this.freq;
    // facing +z, so steering right (+x) means leaning the model left
    this.lean.rotation.z = vx * 0.15;
    this.lean.rotation.y = Math.PI - vx * 0.15;
    if (this.drunk) this.rider.head.rotation.z = Math.sin(this.t * 3) * 0.3;
  }

  death(): DeathInfo {
    return this.drunk
      ? { emoji: '🍺', title: '음주 자전거', reason: '치맥 후 귀가 중인 갈지자 자전거와 충돌했습니다' }
      : { emoji: '📱', title: '폰 보는 자전거', reason: '그는 끝까지 화면에서 눈을 떼지 않았습니다' };
  }
}

// 10. 역주행 자전거보다 훨씬 빠른 자토바이 ------------------------------------------
export class Jatobai extends Villain {
  readonly id = 10;
  readonly name = '자토바이';
  private readonly moto = makeEMoto(pick([0x2d3436, 0x0984e3, 0xd63031]));
  private readonly rider = new Person({ shirt: 0x2d3436, pants: 0x2d3436 });
  private honked = false;

  constructor() {
    super();
    const helmet = box(0.56, 0.32, 0.6, 0xfdcb6e);
    helmet.position.y = 0.12;
    this.rider.head.add(helmet);
    this.rider.sitOnBike(this.moto.seatY);
    this.rider.body.rotation.x = -0.2;
    this.rider.legL.rotation.x = 1.3;
    this.rider.legR.rotation.x = 1.3;
    this.rider.root.position.z = 0.1;
    const lean = new THREE.Group();
    lean.add(this.moto.root, this.rider.root);
    lean.rotation.y = Math.PI;
    this.group.add(lean);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.34, hd: 0.95 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.x = rand(-2.2, 2.2);
    this.z = z - 70; // spawns further away so the warning has time to show
    this.ownSpeed = rand(24, 28);
    this.honked = false;
  }

  /** Still ahead of the player → warning banner should be on. */
  get approaching() {
    return this.active && this.z < -2;
  }

  protected animate(dt: number, ctx: Ctx) {
    for (const w of this.moto.wheels) w.rotation.x -= (this.ownSpeed / 0.35) * dt;
    if (!this.honked && this.z > -110) {
      this.honked = true;
      ctx.audio.horn();
    }
  }

  death(): DeathInfo {
    return { emoji: '🛵', title: '자토바이', reason: '시속 50km로 역주행하는 자토바이에 치였습니다' };
  }
}
