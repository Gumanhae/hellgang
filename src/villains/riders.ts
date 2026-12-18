import * as THREE from 'three';
import { box, cone, cyl, mat, PALETTE, pick, rand } from "../models/common";
import { Person } from "../models/person";
import {
  makeBike,
  makeEMoto,
  makeKickboard,
  makePhone,
  makeSurrey,
  type BikeModel,
  type KickboardModel,
  type SurreyModel,
} from "../models/props";
import { Villain, type Ctx, type DeathInfo } from "./base";

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const side = () => (Math.random() < 0.5 ? -1 : 1);

/** Blinking red strip on the ground marking the lane a fast villain is about to take. */
export interface LaneStrip {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export function makeLaneStrip(width: number): LaneStrip {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff2d2d,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, 1), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return { mesh, mat };
}

/** Stretches the strip over local z ∈ [near, far] and blinks it. */
function setLaneStrip(s: LaneStrip, near: number, far: number, t: number) {
  const len = Math.max(0.01, far - near);
  s.mesh.scale.y = len;
  s.mesh.position.z = near + len / 2;
  s.mat.opacity = 0.25 + 0.25 * (Math.sin(t * 22) > 0 ? 1 : 0);
}

/**
 * Strip for a group overtaking from behind: from 10m ahead of the player (or the leader, once past that)
 * back to the last rider. `z` is the leader's world z, `tail` the local z just behind the last rider.
 */
export function setOvertakeStrip(s: LaneStrip, z: number, tail: number, t: number) {
  setLaneStrip(s, Math.min(0, -10 - z), tail, t);
}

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

  /** Bank the bike into a lateral velocity `vx` (m/s). */
  protected steer(vx: number, k = 0.15) {
    // facing +z, so steering right (+x) means leaning the model left
    this.lean.rotation.z = vx * k;
    this.lean.rotation.y = Math.PI - vx * k;
  }

  protected animate(dt: number, _ctx: Ctx) {
    this.spin(dt);
  }
}

/** A bike + rider pair facing away from the player (-z), riding the same way. */
export class SameWayBike {
  readonly root = new THREE.Group();
  readonly rider: Person;
  readonly bike: BikeModel;
  private pedalT = Math.random() * 6;

  constructor(bike: BikeModel, rider: Person) {
    this.bike = bike;
    this.rider = rider;
    rider.sitOnBike(bike.seatY);
    rider.root.position.z = 0.22;
    this.root.add(bike.root, rider.root);
  }

  /** `ground` is the bike's ground speed (m/s, positive = moving forward). */
  spin(dt: number, ground: number) {
    if (ground > 0.2) {
      this.pedalT += dt * (3 + ground * 0.4);
      this.rider.pedal(this.pedalT);
    }
    for (const w of this.bike.wheels) w.rotation.x += (ground / 0.34) * dt;
  }

  /** Bank toward a lateral velocity `vx`. */
  steer(vx: number, k = 0.12) {
    this.root.rotation.z = -vx * k;
    this.root.rotation.y = -vx * k;
  }
}

// 4. 정면에서 좌우로 움직이며 달려오는 픽시 ----------------------------------------
export class Fixie extends OncomingRider {
  readonly id: number = 4;
  readonly name: string = "지그재그 픽시";
  private baseX = 0;
  private amp = 1.2;
  private freq = 1.2;
  private phase = 0;

  constructor() {
    super(
      makeBike(pick([0xff00aa, 0x00ff99, 0xffea00, 0x00e5ff]), { fixie: true }),
      new Person({
        shirt: 0x111111,
        pants: 0x111111,
        cap: pick([0xff4757, 0xffffff, 0x2f3542]),
      }),
    );
    this.rider.body.rotation.x = -0.75; // aggressive tuck
    this.rider.head.rotation.x = 0.6;
  }

  spawn(_ctx: Ctx, z: number) {
    this.baseX = rand(-1.0, 1.0);
    this.amp = Math.min(rand(1.0, 1.6), 2.4 - Math.abs(this.baseX));
    this.freq = rand(1.0, 1.4);
    this.phase = rand(0, Math.PI * 2);
    this.x = this.baseX + Math.sin(this.phase) * this.amp;
    this.z = z;
    this.ownSpeed = rand(12, 15);
  }

  protected animate(dt: number, _ctx: Ctx) {
    this.spin(dt);
    const a = this.t * this.freq + this.phase;
    this.x = this.baseX + Math.sin(a) * this.amp;
    this.steer(Math.cos(a) * this.amp * this.freq, 0.2);
  }

  death(): DeathInfo {
    return {
      emoji: "🚴",
      title: "지그재그 픽시",
      reason: "도로를 통째로 쓰며 춤추듯 달려오는 픽시를 피하지 못했습니다",
    };
  }
}

// 5. 정면에서 오는 역주행 자전거 --------------------------------------------------
export class WrongWay extends OncomingRider {
  readonly id: number = 5;
  readonly name: string = "역주행 자전거";
  private rang = false;

  constructor() {
    super(
      makeBike(pick(PALETTE.bike), { basket: true }),
      new Person({
        cap: pick([0xf1f2f6, 0xffeaa7, 0x81ecec]),
        shirt: pick([0xa29bfe, 0xfab1a0, 0x74b9ff]),
      }),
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
    return {
      emoji: "↩️",
      title: "역주행 자전거",
      reason: '"제가 맞는 방향인데요?" 정면충돌!',
    };
  }
}

// 6. 음주하고 비틀거리며 달려오는 자전거 --------------------------------------------
export class DrunkRider extends OncomingRider {
  readonly id = 6;
  readonly name = "음주 자전거";
  private baseX = 0;
  private p1 = 0;
  private p2 = 0;
  private f1 = 1.5;
  private f2 = 2.7;
  private lurch = 0;
  private lurchTo = 0;
  private lurchT = 0;
  /** Tipsy bursts (rings of short dashes) rising from the head, like the earbud runner's notes. */
  private readonly bursts: THREE.Object3D[] = [];

  constructor() {
    super(makeBike(pick(PALETTE.bike)), new Person({}));
    for (let i = 0; i < 3; i++) {
      const burst = new THREE.Group();
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2;
        const d = cone(0.03, 0.16, 0x9c8f7a, 5, false); // tapered stroke pointing outward
        d.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0);
        d.rotation.z = a - Math.PI / 2;
        burst.add(d);
      }
      this.lean.add(burst); // follows the bike's lean
      this.bursts.push(burst);
    }
    const bottle = new THREE.Group();
    const b = cyl(0.045, 0.05, 0.22, 0x2ecc71, 6);
    const neck = cyl(0.02, 0.03, 0.08, 0x2ecc71, 6);
    neck.position.y = 0.15;
    bottle.add(b, neck);
    bottle.position.y = -0.05;
    this.rider.handL.add(bottle);
    // red cheeks
    const blush = box(0.4, 0.06, 0.02, 0xff6b81, false);
    blush.position.set(0, -0.06, -0.24);
    this.rider.head.add(blush);
    this.rider.head.rotation.x = 0.2;
  }

  spawn(_ctx: Ctx, z: number) {
    this.baseX = rand(-1.0, 1.0);
    this.p1 = rand(0, Math.PI * 2);
    this.p2 = rand(0, Math.PI * 2);
    this.f1 = rand(1.2, 1.7);
    this.f2 = rand(2.4, 3.2);
    this.lurch = 0;
    this.lurchTo = 0;
    this.lurchT = rand(0.6, 1.4);
    this.x = this.wobbleX();
    this.z = z;
    this.ownSpeed = rand(4, 5.5);
  }

  private wobbleX() {
    const w =
      Math.sin(this.t * this.f1 + this.p1) * 0.9 +
      Math.sin(this.t * this.f2 + this.p2) * 0.35;
    return clamp(this.baseX + w + this.lurch, -2.5, 2.5);
  }

  protected animate(dt: number, _ctx: Ctx) {
    this.spin(dt);
    // every so often he lurches hard to one side
    this.lurchT -= dt;
    if (this.lurchT <= 0) {
      this.lurchT = rand(0.8, 1.6);
      this.lurchTo = rand(-1.3, 1.3);
    }
    this.lurch += (this.lurchTo - this.lurch) * Math.min(1, dt * 3);
    const nx = this.wobbleX();
    const vx = dt > 0 ? (nx - this.x) / dt : 0;
    this.x = nx;
    this.steer(vx, 0.17);
    this.rider.head.rotation.z = Math.sin(this.t * 3) * 0.3;
    // bursts float up from the head, drifting, spinning and shrinking as they go
    const n = this.bursts.length;
    this.bursts.forEach((b, i) => {
      const k = (this.t * 0.7 + i / n) % 1;
      b.position.set(Math.sin(k * 6 + i * 2) * 0.3, 1.9 + k * 1.0, -0.1);
      b.scale.setScalar(1 - k * 0.6);
      b.rotation.z = this.t * 1.5 + i;
    });
  }

  death(): DeathInfo {
    return {
      emoji: "🍺",
      title: "음주 자전거",
      reason: "치맥 후 귀가 중인 음주운전 자전거와 충돌했습니다",
    };
  }
}

// 10. 화면에서 1초 만에 사라질 만큼 빠른 자토바이 ------------------------------------
export class Jatobai extends Villain {
  readonly id = 10;
  readonly name = "자토바이";
  private readonly moto = makeEMoto(pick([0x2d3436, 0x0984e3, 0xd63031]));
  private readonly rider = new Person({ shirt: 0x2d3436, pants: 0x2d3436 });
  /** Red strip on the ground from the bike to the player: the lane it will take. */
  private readonly lane = makeLaneStrip(0.9);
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
    this.group.add(this.lane.mesh);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.34, hd: 0.95 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.x = rand(-2.2, 2.2);
    // spawns far beyond the fog so the warning has ~2.5s before it tears past
    this.z = z - 125;
    this.ownSpeed = rand(70, 80);
    this.honked = false;
    this.updateLane();
  }

  /** Club ride (event 6): a fixed line and a shared speed, so the riders keep their order. */
  line(x: number) {
    this.x = x;
    this.ownSpeed = 75;
    this.group.position.x = x;
    this.updateLane();
  }

  /** Still ahead of the player → warning banner should be on. */
  get approaching() {
    return this.active && this.z < -2;
  }

  warning(): string | null {
    return this.approaching ? "⚠️ 자토바이 접근!" : null;
  }

  private updateLane() {
    const len = Math.max(0, -this.z);
    this.lane.mesh.visible = this.approaching && len > 0.5;
    // the strip spans local z ∈ [0, len], i.e. from the bike to the player
    setLaneStrip(this.lane, 0, len, this.t);
  }

  protected animate(dt: number, ctx: Ctx) {
    for (const w of this.moto.wheels)
      w.rotation.x -= (this.ownSpeed / 0.35) * dt;
    if (!this.honked) {
      this.honked = true;
      ctx.audio.horn();
    }
    this.updateLane();
  }

  death(): DeathInfo {
    return {
      emoji: "🛵",
      title: "자토바이",
      reason: "눈 깜짝할 새 달려온 자토바이에 치였습니다",
    };
  }
}

// 12. 헬멧 없이 둘이 탄 전동킥보드 -----------------------------------------------
export class KickboardDuo extends Villain {
  readonly id = 12;
  readonly name = "2인 탑승 킥보드";
  private readonly board: KickboardModel;
  private readonly front = new Person({ cap: null });
  private readonly back = new Person({ cap: null });
  private readonly lean = new THREE.Group();
  private baseX = 0;
  private phase = 0;
  private beeped = false;

  constructor() {
    super();
    this.board = makeKickboard(pick([0x2ed573, 0x00d2d3, 0xffa502, 0x1e90ff]));
    for (const [p, z] of [
      [this.front, -0.12],
      [this.back, 0.32],
    ] as const) {
      p.root.position.set(0, this.board.deckY, z);
      p.legL.rotation.x = -0.1;
      p.legR.rotation.x = 0.15;
      this.lean.add(p.root);
    }
    // driver holds the bar, passenger hangs on to the driver's shoulders
    this.front.armL.rotation.x = 1.25;
    this.front.armR.rotation.x = 1.25;
    this.back.armL.rotation.set(1.45, 0, 0.25);
    this.back.armR.rotation.set(1.45, 0, -0.25);
    this.lean.add(this.board.root);
    this.lean.rotation.y = Math.PI;
    this.group.add(this.lean);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.36, hd: 0.6 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.baseX = rand(-1.7, 1.7);
    this.phase = rand(0, Math.PI * 2);
    this.x = this.baseX;
    this.z = z;
    this.ownSpeed = rand(8, 10);
    this.beeped = false;
  }

  protected animate(dt: number, ctx: Ctx) {
    for (const w of this.board.wheels)
      w.rotation.x -= (this.ownSpeed / 0.1) * dt;
    // top-heavy: slow, wide wobble
    const a = this.t * 0.9 + this.phase;
    this.x = this.baseX + Math.sin(a) * 0.7;
    const vx = Math.cos(a) * 0.7 * 0.9;
    this.lean.rotation.z = vx * 0.25 + Math.sin(this.t * 4.3) * 0.04;
    this.back.body.rotation.x = Math.sin(this.t * 5) * 0.08;
    if (!this.beeped && this.z > -35) {
      this.beeped = true;
      ctx.audio.hiyah(); // a whoop of joy from the passenger
    }
  }

  death(): DeathInfo {
    return {
      emoji: "🛴",
      title: "2인 탑승 킥보드",
      reason: "헬멧 없이 둘이 탄 전동킥보드와 정면충돌했습니다",
    };
  }
}

// 13. 노을 찍겠다고 급정거하는 앞 자전거 --------------------------------------------
export class BrakeChecker extends Villain {
  readonly id = 13;
  readonly name = "급정거 자전거";
  private readonly ride: SameWayBike;
  private readonly brakeLight: THREE.Mesh;
  private readonly phone: THREE.Mesh;
  private readonly lightOff = mat(0x5a1010);
  private readonly lightOn = mat(0xff2020, { emissive: 0xff1010 });
  private state: "ride" | "brake" | "stopped" = "ride";
  private cruise = 4;
  private brakeT = 0;

  constructor() {
    super();
    this.ride = new SameWayBike(
      makeBike(pick(PALETTE.bike), { basket: Math.random() < 0.5 }),
      new Person({}),
    );
    this.brakeLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.09, 0.05),
      this.lightOff,
    );
    this.brakeLight.position.set(0, 0.86, 0.5);
    this.ride.bike.root.add(this.brakeLight);
    this.phone = makePhone(true);
    this.phone.rotation.x = Math.PI / 2;
    this.ride.rider.handR.add(this.phone);
    this.group.add(this.ride.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.28, hd: 0.8 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.x = rand(-2.2, 2.2);
    this.z = z;
    this.cruise = rand(4, 5);
    this.ownSpeed = -this.cruise;
    this.state = "ride";
    this.brakeT = 0;
    this.brakeLight.material = this.lightOff;
    this.phone.visible = false;
    const r = this.ride.rider;
    r.sitOnBike(this.ride.bike.seatY);
    r.armR.rotation.z = 0;
    r.head.rotation.y = 0;
    this.ride.root.rotation.x = 0;
  }

  protected animate(dt: number, ctx: Ctx) {
    this.ride.spin(dt, -this.ownSpeed);
    const r = this.ride.rider;
    if (this.state === "ride") {
      if (this.z > -(ctx.speed * 1.6 + 5)) {
        this.state = "brake";
        this.brakeT = 0;
        this.brakeLight.material = this.lightOn;
        ctx.audio.screech();
      }
    } else if (this.state === "brake") {
      this.brakeT += dt;
      const k = Math.min(1, this.brakeT / 0.4);
      this.ownSpeed = -this.cruise * (1 - k);
      this.ride.root.rotation.x = -0.06 * (1 - k); // nose dive
      if (k >= 1) {
        this.state = "stopped";
        this.ride.root.rotation.x = 0;
      }
    } else {
      // foot down, phone up toward the sunset over the river
      r.body.rotation.x = -0.1;
      r.legL.rotation.x = 0.1;
      r.armR.rotation.set(1.5, 0, 0.2);
      r.head.rotation.x = 0;
      r.head.rotation.y = this.x < 0 ? 0.5 : -0.5;
      this.phone.visible = true;
    }
  }

  death(): DeathInfo {
    return {
      emoji: "🛑",
      title: "급정거 자전거",
      reason: "노을 사진 찍겠다고 갑자기 멈춘 자전거에 그대로 박았습니다",
    };
  }
}

// 11. 뒤에서 추월해 오는 로드바이크 펠로톤 -------------------------------------------
export class Peloton extends Villain {
  readonly id: number = 11;
  readonly name: string = "펠로톤";
  protected readonly bikes: SameWayBike[] = [];
  protected count = 3;
  private s = 1;
  private overtake = 8;
  private rang = false;
  /** Red strip along the lane the group will sweep through, like the e-moto's. */
  private readonly lane = makeLaneStrip(0.9);
  private static readonly GAP = 1.9;

  constructor() {
    super();
    const kit = pick([0x0652dd, 0xee5a24, 0x009432, 0x1e272e, 0xc4e538]);
    for (let i = 0; i < 4; i++) {
      const p = new Person({ shirt: kit, pants: 0x111111, shoes: 0xffffff });
      const helmet = box(0.5, 0.2, 0.62, pick([0xffffff, 0x2d3436, kit]));
      helmet.position.y = 0.17;
      p.head.add(helmet);
      const b = new SameWayBike(
        makeBike(pick([0xf8f8f8, 0x222222, 0xd63031]), { fixie: false }),
        p,
      );
      p.body.rotation.x = -0.8; // aero tuck
      p.head.rotation.x = 0.65;
      this.bikes.push(b);
      this.group.add(b.root);
    }
    this.group.add(this.lane.mesh);
  }

  spawn(ctx: Ctx, _z: number) {
    this.count = Math.random() < 0.5 ? 4 : 3;
    this.s = side();
    // a single file hugging one edge; the other side stays open
    this.x = this.s * 1.85;
    // start just behind the camera and reel the player in
    this.z = 24;
    this.overtake = rand(8, 9.5);
    this.ownSpeed = -(ctx.speed + this.overtake);
    this.rang = false;
    this.boxes = [];
    this.bikes.forEach((b, i) => {
      b.root.visible = i < this.count;
      b.root.position.set(rand(-0.08, 0.08), 0, i * Peloton.GAP);
      if (i < this.count)
        this.boxes.push({
          dx: b.root.position.x,
          dz: i * Peloton.GAP,
          hw: 0.3,
          hd: 0.8,
        });
    });
    this.updateLane();
  }

  private updateLane() {
    this.lane.mesh.visible = this.passing;
    const tail = (this.count - 1) * Peloton.GAP + 1;
    setOvertakeStrip(this.lane, this.z, tail, this.t);
  }

  /** Last rider hasn't passed the player yet. */
  private get passing() {
    return this.active && this.z + (this.count - 1) * Peloton.GAP > -1;
  }

  warning(): string | null {
    if (!this.passing) return null;
    return `🚴 뒤에서 펠로톤! 지나갈게요~ (${this.s < 0 ? "왼쪽" : "오른쪽"})`;
  }

  protected animate(dt: number, ctx: Ctx) {
    // always faster than the player, whatever speed they've reached
    this.ownSpeed = -(ctx.speed + this.overtake);
    const ground = ctx.speed + this.overtake;
    for (let i = 0; i < this.count; i++) this.bikes[i].spin(dt, ground);
    this.updateLane();
    if (!this.rang) {
      this.rang = true;
      ctx.audio.bell();
      ctx.audio.bell();
    }
  }

  death(): DeathInfo {
    return {
      emoji: "🚴",
      title: "펠로톤",
      reason: '"지나갈게요~"를 무시했다가 로드바이크 동호회에 휩쓸렸습니다',
    };
  }
}

// 15. 같은 방향으로 천천히 움직이는 4인승 자전거 ----------------------------------------
export class FamilyBike extends Villain {
  readonly id = 15;
  readonly name = "4인승 자전거";
  private readonly surrey: SurreyModel;
  private readonly riders: Person[] = [];
  private baseX = 0;
  private pedalT = 0;

  constructor() {
    super();
    this.surrey = makeSurrey(pick([0xff4757, 0x1e90ff, 0x2ed573, 0xffa502]));
    this.group.add(this.surrey.root);
    for (const z of this.surrey.rows) {
      for (const x of [-0.36, 0.36]) {
        const p = new Person({});
        p.sitOnBike(this.surrey.seatY);
        p.root.position.x = x;
        p.root.position.z = z;
        this.riders.push(p);
        this.surrey.root.add(p.root);
      }
    }
    // the back row isn't holding the handlebars: arms relaxed, chatting
    for (const p of this.riders.slice(2)) {
      p.armL.rotation.x = 0.3;
      p.armR.rotation.x = 0.3;
      p.body.rotation.x = -0.1;
    }
    this.boxes = [{ dx: 0, dz: 0, hw: 0.78, hd: 1.15 }];
  }

  spawn(_ctx: Ctx, z: number) {
    // hugs one side; the other ~3m stays open for overtaking
    this.baseX = side() * rand(0.9, 1.3);
    this.x = this.baseX;
    this.z = z;
    this.ownSpeed = -rand(2, 3.5);
  }

  protected animate(dt: number, _ctx: Ctx) {
    const ground = -this.ownSpeed;
    this.pedalT += dt * (3 + ground * 0.4);
    this.riders.forEach((p, i) => p.pedal(this.pedalT + i * 0.8));
    for (const w of this.surrey.wheels) w.rotation.x += (ground / 0.27) * dt;
    // leisurely drift; the back row turns to chat
    this.x = this.baseX + Math.sin(this.t * 0.7) * 0.15;
    this.surrey.root.rotation.y = Math.sin(this.t * 0.7) * 0.04;
    this.riders[2].head.rotation.y = 0.5 + Math.sin(this.t * 2) * 0.2;
    this.riders[3].head.rotation.y = -0.5 - Math.sin(this.t * 2.3) * 0.2;
  }

  death(): DeathInfo {
    return {
      emoji: "🚲",
      title: "4인승 자전거",
      reason: "도로를 꽉 채운 가족 자전거의 뒤 범퍼에 박았습니다",
    };
  }
}

// 17. 같은 방향으로 1열 종대로 길게 달리는 펠로톤 대열 ----------------------------------
export class LongPeloton extends Villain {
  readonly id = 17;
  readonly name = "펠로톤 대열";
  private readonly bikes: SameWayBike[] = [];
  private count = 12;
  private sway: number[] = [];
  private static readonly MAX = 15;
  private static readonly GAP = 1.9;

  constructor() {
    super();
    const kit = pick([0x0652dd, 0xee5a24, 0x009432, 0x1e272e, 0xc4e538, 0x8e44ad]);
    for (let i = 0; i < LongPeloton.MAX; i++) {
      const p = new Person({ shirt: kit, pants: 0x111111, shoes: 0xffffff });
      const helmet = box(0.5, 0.2, 0.62, pick([0xffffff, 0x2d3436, kit]));
      helmet.position.y = 0.17;
      p.head.add(helmet);
      const b = new SameWayBike(
        makeBike(pick([0xf8f8f8, 0x222222, 0xd63031]), { fixie: false }),
        p,
      );
      p.body.rotation.x = -0.75;
      p.head.rotation.x = 0.6;
      this.bikes.push(b);
      this.group.add(b.root);
    }
  }

  spawn(ctx: Ctx, z: number) {
    this.count = 10 + Math.floor(Math.random() * 6);
    // one long single file; at least one side keeps 2m+ of road
    this.x = rand(-1.9, 1.9);
    this.z = z;
    this.ownSpeed = -Math.min(rand(6, 9), ctx.speed * 0.5);
    this.sway = this.bikes.map(() => Math.random() * Math.PI * 2);
    this.boxes = [];
    this.bikes.forEach((b, i) => {
      b.root.visible = i < this.count;
      b.root.position.set(0, 0, i * LongPeloton.GAP);
      if (i < this.count)
        this.boxes.push({ dx: 0, dz: i * LongPeloton.GAP, hw: 0.3, hd: 0.8 });
    });
  }

  protected animate(dt: number) {
    for (let i = 0; i < this.count; i++) {
      const b = this.bikes[i];
      b.spin(dt, -this.ownSpeed);
      // a little wobble down the line
      const dx = Math.sin(this.t * 1.3 + this.sway[i]) * 0.08;
      b.steer((dx - b.root.position.x) / Math.max(dt, 1e-4), 0.02);
      b.root.position.x = dx;
      this.boxes[i].dx = dx;
    }
  }

  death(): DeathInfo {
    return {
      emoji: "🚴",
      title: "펠로톤 대열",
      reason: "끝없이 이어지는 펠로톤 대열에 끼어들었습니다",
    };
  }
}
