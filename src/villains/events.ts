import * as THREE from 'three';
import { box, cyl, pick, PALETTE, rand } from '../models/common';
import { Person } from '../models/person';
import { makeBike, makeCar, makeDog, type CarModel, type DogModel } from '../models/props';
import { Villain, type Box, type Ctx, type DeathInfo } from './base';
import { makeLaneStrip, SameWayBike, setOvertakeStrip } from './riders';

/** Special-event actors (ids 101+). Spawned by the EventDirector, never by the random spawner. */

const PELOTON_KIT = [0x0652dd, 0xee5a24, 0x009432, 0x1e272e, 0xc4e538];
const side = () => (Math.random() < 0.5 ? -1 : 1);

// 이벤트 1. 자전거도로로 잘못 들어와 정면에서 달려오는 승용차 / 봉고트럭 -------------------
export class WrongWayCar extends Villain {
  readonly id = 101;
  readonly name = '역주행 차량';
  private readonly cars: Record<'sedan' | 'truck', CarModel>;
  private kind: 'sedan' | 'truck' = 'sedan';
  private s = 1;
  private honked = false;

  constructor() {
    super();
    const color = () => pick([0xf5f6fa, 0x2d3436, 0x636e72, 0x0984e3, 0xd63031]);
    this.cars = { sedan: makeCar('sedan', color()), truck: makeCar('truck', 0x74b9ff) };
    for (const c of Object.values(this.cars)) {
      c.root.rotation.y = Math.PI; // oncoming: face the player
      this.group.add(c.root);
    }
  }

  spawn(_ctx: Ctx, z: number) {
    this.kind = Math.random() < 0.5 ? 'sedan' : 'truck';
    this.cars.sedan.root.visible = this.kind === 'sedan';
    this.cars.truck.root.visible = this.kind === 'truck';
    // takes well over half the road; the strip between it and its edge is too tight to squeeze through
    this.s = side();
    this.x = this.s * 0.95;
    this.z = z;
    this.ownSpeed = rand(6, 8);
    this.honked = false;
    this.boxes = [
      { dx: 0, dz: 0, hw: 1.2, hd: 2.2 },
      { dx: this.s * 1.6, dz: 0, hw: 0.5, hd: 2.2 },
    ];
  }

  protected animate(dt: number, ctx: Ctx) {
    if (!this.honked) {
      this.honked = true;
      ctx.audio.horn();
    }
    const car = this.cars[this.kind];
    for (const w of car.wheels) w.rotation.x -= (this.ownSpeed / 0.36) * dt;
    // flashing high beams
    car.lights.visible = Math.sin(this.t * 14) > -0.3;
  }

  death(): DeathInfo {
    return this.kind === 'sedan'
      ? { emoji: '🚗', title: '역주행 승용차', reason: '자전거도로로 잘못 들어온 승용차와 정면으로 마주쳤습니다' }
      : { emoji: '🛻', title: '역주행 봉고트럭', reason: '자전거도로를 반이나 차지한 봉고트럭에 막혔습니다' };
  }
}

// 이벤트 2. 마라톤 대회: 같은 방향으로 달리는 참가자들 --------------------------------------
export class MarathonRunner extends Villain {
  readonly id = 102;
  readonly name = '마라톤 참가자';
  private readonly p: Person;
  private phase = 0;

  constructor() {
    super();
    this.p = new Person({ shirt: pick([0xffffff, 0xffd166, 0x54a0ff, 0xff6b6b, 0x95e06c]), pants: 0x222222 });
    // race bib on the back (runners face away from the camera)
    const bib = box(0.3, 0.22, 0.02, 0xffffff, false);
    bib.position.set(0, 0.32, 0.145);
    const num = box(0.18, 0.07, 0.01, pick([0xd63031, 0x0652dd, 0x2d3436]), false);
    num.position.set(0, 0.31, 0.156);
    this.p.body.add(bib, num);
    this.group.add(this.p.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.3, hd: 0.25 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.x = rand(-2.4, 2.4);
    this.z = z;
    this.ownSpeed = -rand(2.5, 4);
    this.phase = rand(0, Math.PI * 2);
  }

  /** Put this runner in a lane (the director picks the lanes). */
  place(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.group.position.x = x;
    this.group.position.z = z;
    this.update(0, { speed: 0, playerX: 0, time: 0 } as Ctx); // sync prevZ with the new z
  }

  protected animate() {
    this.p.stride(this.t * 9 + this.phase, 0.7);
  }

  death(): DeathInfo {
    return { emoji: '🏅', title: '마라톤 참가자', reason: '마라톤 행렬에 휩쓸려 완주 메달 대신 깁스를 받았습니다' };
  }
}

// 이벤트 5. 한강 그란폰도: 같은 방향으로 달리는 동호회 자전거 무리 ----------------------------
export class GranfondoRider extends Villain {
  readonly id = 105;
  readonly name = '그란폰도 참가자';
  private readonly b: SameWayBike;

  constructor() {
    super();
    const kit = pick(PELOTON_KIT);
    const p = new Person({ shirt: kit, pants: 0x111111, shoes: 0xffffff });
    const helmet = box(0.5, 0.2, 0.62, pick([0xffffff, 0x2d3436, kit]));
    helmet.position.y = 0.17;
    p.head.add(helmet);
    // race number on the back
    const bib = box(0.26, 0.18, 0.02, 0xffffff, false);
    bib.position.set(0, 0.3, 0.145);
    p.body.add(bib);
    this.b = new SameWayBike(makeBike(pick([0xf8f8f8, 0x222222, 0xd63031, 0x0652dd]), { fixie: false }), p);
    p.body.rotation.x = -0.7;
    p.head.rotation.x = 0.55;
    this.group.add(this.b.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.3, hd: 0.8 }];
  }

  spawn(ctx: Ctx, z: number) {
    this.x = rand(-2.4, 2.4);
    this.z = z;
    // always clearly slower than the player, so the pack is overtaken rather than piling up
    this.ownSpeed = -Math.min(rand(6, 10), ctx.speed * 0.55);
  }

  /** Put this rider in a lane (the director picks the lanes). */
  place(x: number, z: number) {
    this.x = x;
    this.z = z;
    this.group.position.x = x;
    this.group.position.z = z;
    this.update(0, { speed: 0, playerX: 0, time: 0 } as Ctx); // sync prevZ with the new z
  }

  protected animate(dt: number) {
    this.b.spin(dt, -this.ownSpeed);
  }

  death(): DeathInfo {
    return { emoji: '🚴', title: '그란폰도 참가자', reason: '한강 그란폰도 대열에 끼어들었다가 함께 넘어졌습니다' };
  }
}

// 이벤트 3. 뒤에서 쫓아오며 3초마다 점프해 덤비는 들개 --------------------------------------
export class StrayDog extends Villain {
  readonly id = 103;
  readonly name = '들개';
  private readonly dog: DogModel;
  private phase: 'chase' | 'crouch' | 'leap' | 'retreat' = 'chase';
  private pt = 0;
  private jumps = 0;
  private nextJump = 2.5;
  /** Lane the leap goes down: locked when the dog crouches, it only ever lunges straight ahead. */
  private lockX = 0;
  private barkT = 0;
  private static readonly HOLD_Z = 3; // trails the player here, between camera and bike
  private static readonly CROUCH = 0.5;
  private static readonly LEAP = 0.6;
  private static readonly DURATION = 10.5;
  private static readonly LEAP_BOX: Box = { dx: 0, dz: 0, hw: 0.3, hd: 0.4 };

  constructor() {
    super();
    this.dog = makeDog(0x8d6e63);
    this.dog.root.scale.setScalar(1.35);
    this.group.add(this.dog.root);
  }

  spawn(ctx: Ctx, _z: number) {
    this.x = ctx.playerX;
    this.z = 12;
    this.ownSpeed = 0;
    this.phase = 'chase';
    this.pt = 0;
    this.jumps = 0;
    this.nextJump = 2.5;
    this.barkT = 0.3;
    this.boxes = [];
    this.dog.root.position.y = 0;
    this.dog.root.rotation.set(0, 0, 0);
  }

  warning(): string | null {
    if (!this.active || this.phase === 'retreat') return null;
    if (this.phase === 'crouch') return '🐕 들개가 덤벼든다! 옆으로 피하세요!';
    return `🐕 들개 추격! ${Math.max(1, Math.ceil(StrayDog.DURATION - this.t))}초`;
  }

  protected animate(dt: number, ctx: Ctx) {
    // update() cancels the world flow, so z here is relative to the player
    const d = this.dog;
    const gallop = this.t * 16;
    d.legs.forEach((l, i) => (l.rotation.x = Math.sin(gallop + (i < 2 ? 0 : Math.PI)) * 0.8));
    d.tail.rotation.x = Math.sin(this.t * 20) * 0.4;
    this.barkT -= dt;
    if (this.barkT <= 0 && this.phase !== 'retreat') {
      this.barkT = rand(0.9, 1.6);
      ctx.audio.bark();
    }

    if (this.phase === 'chase') {
      this.z += (StrayDog.HOLD_Z - this.z) * Math.min(1, dt * 1.6); // closes in behind the player
      this.x += (ctx.playerX - this.x) * Math.min(1, dt * 1.5);
      d.root.position.y = Math.abs(Math.sin(gallop / 2)) * 0.08;
      if (this.t >= StrayDog.DURATION) {
        this.phase = 'retreat';
      } else if (this.t >= this.nextJump) {
        this.phase = 'crouch';
        this.pt = 0;
        this.lockX = this.x; // lunges straight ahead from here: step aside to dodge
        ctx.audio.bark();
      }
    } else if (this.phase === 'crouch') {
      this.pt += dt;
      this.z = StrayDog.HOLD_Z;
      d.root.position.y = -0.08;
      d.root.rotation.x = -0.25; // haunches down, head up
      d.legs.forEach((l) => (l.rotation.x = 0));
      if (this.pt >= StrayDog.CROUCH) {
        this.phase = 'leap';
        this.pt = 0;
        this.boxes = [StrayDog.LEAP_BOX];
        ctx.audio.whoosh();
      }
    } else if (this.phase === 'leap') {
      this.pt += dt;
      const k = Math.min(1, this.pt / StrayDog.LEAP);
      this.x = this.lockX;
      this.z = StrayDog.HOLD_Z + (-1 - StrayDog.HOLD_Z) * k;
      d.root.position.y = 4 * 1.0 * k * (1 - k);
      d.root.rotation.x = 0.5 - k;
      d.legs.forEach((l, i) => (l.rotation.x = i < 2 ? -1.1 : 1.1)); // stretched out
      if (k >= 1) {
        this.phase = 'chase';
        this.boxes = [];
        this.jumps++;
        this.nextJump = this.t + 2.4; // one leap every ~3 s
        d.root.position.y = 0;
        d.root.rotation.set(0, 0, 0);
      }
    } else {
      // gives up and falls behind
      this.z += 7 * dt;
      d.root.rotation.y = Math.PI * Math.min(1, (this.t - StrayDog.DURATION) * 2);
    }
  }

  update(dt: number, ctx: Ctx) {
    // the dog runs as fast as the player: cancel the world flow, animate() moves it
    this.ownSpeed = -ctx.speed;
    super.update(dt, ctx);
  }

  /** Seconds of chasing left (0 once it gives up). */
  get timeLeft() {
    return this.phase === 'retreat' ? 0 : Math.max(0, StrayDog.DURATION - this.t);
  }

  get jumpCount() {
    return this.jumps;
  }

  death(): DeathInfo {
    return { emoji: '🐕', title: '한강 들개', reason: '끈질기게 쫓아온 들개의 점프 공격을 피하지 못했습니다' };
  }
}

// 이벤트 4. 앞질러 간 펠로톤이 음주 자전거와 부딪혀 길에 자전거가 쏟아짐 ------------------------

interface Pile {
  root: THREE.Group;
  box: Box;
}

export class PelotonCrash extends Villain {
  readonly id = 104;
  readonly name = '펠로톤 사고';
  private readonly bikes: SameWayBike[] = [];
  private readonly drunk = new THREE.Group();
  private readonly drunkBike = makeBike(pick(PALETTE.bike));
  private readonly piles: Pile[] = [];
  /** Red strip along the lane the group will sweep through, like villain #11's. */
  private readonly lane = makeLaneStrip(0.9);
  private phase: 'pass' | 'tumble' | 'down' = 'pass';
  private s = 1;
  private pt = 0;
  private rang = false;
  private static readonly GAP = 1.9;
  private static readonly OVERTAKE = 13;
  private static readonly CRASH_Z = -70;
  /** Fallen bikes lie between local dz 0 and -SPREAD, at least MIN_GAP apart; the group's z is the nearest one. */
  private static readonly SPREAD = 26;
  private static readonly MIN_GAP = 4.5;
  /** Local dz of the farthest pile. */
  private farDz = 0;

  constructor() {
    super();
    const kit = pick(PELOTON_KIT);
    for (let i = 0; i < 4; i++) {
      const p = new Person({ shirt: kit, pants: 0x111111, shoes: 0xffffff });
      const helmet = box(0.5, 0.2, 0.62, pick([0xffffff, 0x2d3436, kit]));
      helmet.position.y = 0.17;
      p.head.add(helmet);
      const b = new SameWayBike(makeBike(pick([0xf8f8f8, 0x222222, 0xd63031]), { fixie: false }), p);
      p.body.rotation.x = -0.8;
      p.head.rotation.x = 0.65;
      this.bikes.push(b);
      this.group.add(b.root);
    }
    this.group.add(this.lane.mesh);
    // the drunk rider coming the other way (same look as villain #6)
    const dp = new Person({});
    dp.sitOnBike(this.drunkBike.seatY);
    dp.root.position.z = 0.22;
    const bottle = cyl(0.045, 0.05, 0.22, 0x2ecc71, 6);
    bottle.position.y = -0.05;
    dp.handL.add(bottle);
    const blush = box(0.4, 0.06, 0.02, 0xff6b81, false);
    blush.position.set(0, -0.06, -0.24);
    dp.head.add(blush);
    this.drunk.add(this.drunkBike.root, dp.root);
    this.group.add(this.drunk);
    // five fallen bikes with their dazed riders sitting next to them
    for (let i = 0; i < 5; i++) {
      const root = new THREE.Group();
      const holder = new THREE.Group();
      const bk = makeBike(i < 4 ? pick([0xf8f8f8, 0x222222, 0xd63031]) : pick(PALETTE.bike), { fixie: false });
      bk.root.rotation.z = Math.PI / 2; // lying on its side
      bk.root.position.y = 0.05;
      holder.add(bk.root);
      root.add(holder);
      const p = new Person(i < 4 ? { shirt: kit, pants: 0x111111, shoes: 0xffffff } : {});
      p.root.position.set(0.3, -0.55, 0.75);
      p.legL.rotation.x = 1.45; // sitting on the asphalt, legs out
      p.legR.rotation.x = 1.3;
      p.armL.rotation.z = -0.4;
      p.armR.rotation.x = 2.6; // rubbing the head
      p.head.rotation.z = 0.3;
      p.root.rotation.y = Math.PI + rand(-0.5, 0.5); // facing the player
      root.add(p.root);
      this.group.add(root);
      this.piles.push({ root, box: { dx: 0, dz: 0, hw: 0.95, hd: 0.75 } });
    }
  }

  spawn(ctx: Ctx, _z: number) {
    this.phase = 'pass';
    this.s = side();
    this.x = this.s * 1.85;
    this.z = 24;
    this.pt = 0;
    this.rang = false;
    this.ownSpeed = -(ctx.speed + PelotonCrash.OVERTAKE);
    this.boxes = [];
    this.bikes.forEach((b, i) => {
      b.root.visible = true;
      b.root.position.set(rand(-0.08, 0.08), 0, i * PelotonCrash.GAP);
      b.root.rotation.set(0, 0, 0);
      this.boxes.push({ dx: b.root.position.x, dz: i * PelotonCrash.GAP, hw: 0.3, hd: 0.8 });
    });
    this.drunk.visible = false;
    this.drunk.rotation.set(0, Math.PI, 0);
    this.drunk.position.set(0, 0, 0);
    for (const p of this.piles) p.root.visible = false;
    this.updateLane();
  }

  /** Only while overtaking: the wreck drifting back later must not light it up again. */
  private updateLane() {
    this.lane.mesh.visible = this.phase === 'pass' && this.passing;
    setOvertakeStrip(this.lane, this.z, 3 * PelotonCrash.GAP + 1, this.t);
  }

  /** Last rider hasn't passed the player yet. */
  private get passing() {
    return this.z + 3 * PelotonCrash.GAP > -1;
  }

  warning(): string | null {
    if (!this.active) return null;
    if (this.phase === 'pass') {
      return this.passing ? `🚴 뒤에서 펠로톤! 지나갈게요~ (${this.s < 0 ? '왼쪽' : '오른쪽'})` : null;
    }
    // until the last pile has gone past the player
    return this.z + this.farDz < 0 ? '💥 앞에서 대형 사고 발생! 쓰러진 자전거를 피하세요' : null;
  }

  isGone(despawnZ: number, farZ: number): boolean {
    if (this.phase === 'pass') return super.isGone(despawnZ, farZ);
    return this.z + this.farDz > despawnZ;
  }

  get crashed() {
    return this.phase !== 'pass';
  }

  protected animate(dt: number, ctx: Ctx) {
    if (this.phase === 'pass') {
      this.ownSpeed = -(ctx.speed + PelotonCrash.OVERTAKE);
      const ground = ctx.speed + PelotonCrash.OVERTAKE;
      for (const b of this.bikes) b.spin(dt, ground);
      this.updateLane();
      if (!this.rang) {
        this.rang = true;
        ctx.audio.bell();
        ctx.audio.bell();
      }
      // the drunk rider weaves toward the meeting point: world z = -group.z - 140, reaching CRASH_Z together
      if (this.z < 10) {
        this.drunk.visible = true;
        const dz = -2 * this.z + 2 * PelotonCrash.CRASH_Z;
        this.drunk.position.set(Math.sin(this.t * 2.2) * 0.5, 0, dz);
        this.drunk.rotation.z = Math.sin(this.t * 2.2 + 1) * 0.15;
        for (const w of this.drunkBike.wheels) w.rotation.x -= 14 * dt;
      }
      if (this.z <= PelotonCrash.CRASH_Z) this.crash(ctx);
    } else if (this.phase === 'tumble') {
      this.pt += dt;
      const k = Math.min(1, this.pt / 0.45);
      this.bikes.forEach((b, i) => {
        b.root.rotation.z = (i % 2 ? 1 : -1) * k * 1.6;
        b.root.position.y = 1.2 * k * (1 - k) * (1 + i * 0.3);
      });
      this.drunk.rotation.z = k * 1.6;
      this.drunk.position.y = 1.5 * k * (1 - k);
      if (k >= 1) this.layDown();
    }
  }

  private crash(ctx: Ctx) {
    this.phase = 'tumble';
    this.pt = 0;
    this.ownSpeed = 0; // the wreck stays put on the road
    this.boxes = [];
    ctx.audio.crashFar();
  }

  private layDown() {
    this.phase = 'down';
    for (const b of this.bikes) b.root.visible = false;
    this.drunk.visible = false;
    // re-center the group so piles can use road coordinates
    this.x = 0;
    this.group.position.x = 0;
    // scattered at random, but never blocking: each bike (half-width 0.95) keeps x within ±2.1, so one side
    // always has 2m+ of road, and no two share a row (at least MIN_GAP apart along the road)
    const slack = (PelotonCrash.SPREAD - 4 * PelotonCrash.MIN_GAP) / 4;
    let dz = 0;
    this.boxes = this.piles.map((p, i) => {
      if (i > 0) dz -= PelotonCrash.MIN_GAP + rand(0, slack);
      this.farDz = dz;
      const x = rand(-2.1, 2.1);
      p.root.visible = true;
      p.root.position.set(x, 0, dz);
      p.root.children[0].rotation.y = Math.PI / 2 + rand(-0.3, 0.3);
      p.box.dx = x;
      p.box.dz = dz + 0.2;
      return p.box;
    });
  }

  death(): DeathInfo {
    if (this.phase === 'pass') {
      return { emoji: '🚴', title: '펠로톤', reason: '"지나갈게요~"를 무시했다가 로드바이크 동호회에 휩쓸렸습니다' };
    }
    return { emoji: '🍢', title: '아이라잌 떡볶이', reason: '길바닥에 쏟아진 펠로톤 사고 현장에 합류했습니다' };
  }
}
