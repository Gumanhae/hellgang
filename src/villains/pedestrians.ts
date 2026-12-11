import * as THREE from 'three';
import { ROAD_HALF } from '../config';
import { box, cyl, mat, pick, rand } from '../models/common';
import { Person } from '../models/person';
import { makeDeer, makeDog, makePhone, makePigeon, type DeerModel, type DogModel, type PigeonModel } from '../models/props';
import { Villain, type Ctx, type DeathInfo } from './base';

const side = () => (Math.random() < 0.5 ? -1 : 1);
const UP = new THREE.Vector3(0, 1, 0);

// 1. 자전거도로에 서서 사진찍는 보행자 -------------------------------------------
export class Photographer extends Villain {
  readonly id = 1;
  readonly name = '인생샷 찍는 보행자';
  private readonly cam = new Person({ cap: Math.random() < 0.4 ? 0xffffff : null });
  private readonly model = new Person({ shirt: pick([0xff9ff3, 0xffffff, 0xfeca57]) });
  private readonly flash: THREE.Mesh;
  private flashT = 0;

  constructor() {
    super();
    this.cam.armL.rotation.x = 1.45;
    this.cam.armR.rotation.x = 1.45;
    this.cam.armL.rotation.z = -0.25;
    this.cam.armR.rotation.z = 0.25;
    const phone = makePhone();
    phone.rotation.x = Math.PI / 2;
    this.cam.handR.add(phone);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), mat(0xffffff, { emissive: 0xffffff }));
    this.flash.position.set(0, -0.05, -0.1);
    this.flash.visible = false;
    this.cam.handR.add(this.flash);
    // posing friend: V sign
    this.model.armR.rotation.z = 2.6;
    this.model.armL.rotation.z = -0.3;
    this.group.add(this.cam.root, this.model.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.32, hd: 0.25 }];
  }

  spawn(_ctx: Ctx, z: number) {
    const s = side();
    this.x = rand(-2.3, 2.3);
    this.z = z;
    this.ownSpeed = 0;
    // friend poses off the road on the opposite side, photographer faces them
    this.model.root.position.set(s * 4.4 - this.x, 0, rand(-1, 1));
    this.model.root.rotation.y = (s * Math.PI) / 2;
    this.cam.root.rotation.y = s * Math.PI / 2 + Math.PI;
    this.flashT = rand(0, 1);
  }

  protected animate(dt: number, ctx: Ctx) {
    this.flashT += dt;
    const cycle = this.flashT % 1.3;
    const on = cycle < 0.08;
    if (on && !this.flash.visible && this.z > -40) ctx.audio.shutter();
    this.flash.visible = on;
  }

  death(): DeathInfo {
    return { emoji: '📸', title: '인생샷 빌런', reason: '자전거도로 한복판에서 찍은 인생샷에 출연했습니다' };
  }
}

// 2. 병렬로 달리는 러닝크루 -------------------------------------------------------
export class RunningCrew extends Villain {
  readonly id = 2;
  readonly name = '병렬 러닝크루';
  private readonly runners: Person[] = [];
  private count = 3;

  constructor() {
    super();
    const uniform = pick([0x1dd1a1, 0xff6b6b, 0x2e86de, 0x222f3e, 0xf368e0]);
    for (let i = 0; i < 4; i++) {
      const p = new Person({ shirt: uniform, pants: 0x222222, shoes: pick([0xff9f43, 0x48dbfb, 0xffffff]) });
      const band = box(0.52, 0.07, 0.52, 0xffffff);
      band.position.y = 0.06;
      p.head.add(band);
      this.runners.push(p);
      this.group.add(p.root);
    }
  }

  spawn(ctx: Ctx, z: number) {
    this.count = ctx.speed > 17 && Math.random() < 0.6 ? 4 : 3;
    const spacing = this.count === 4 ? 1.0 : 1.15;
    const width = spacing * (this.count - 1);
    // the crew hugs one edge so a single gap stays open on the other side
    const s = side();
    const edge = ROAD_HALF - 0.35;
    const first = s < 0 ? -edge : edge - width;
    this.x = first + width / 2;
    this.z = z;
    this.ownSpeed = -3.2;
    this.boxes = [];
    for (let i = 0; i < 4; i++) {
      const p = this.runners[i];
      p.root.visible = i < this.count;
      if (i >= this.count) continue;
      const dx = first + i * spacing - this.x;
      p.root.position.set(dx, 0, rand(-0.25, 0.25));
      this.boxes.push({ dx, dz: p.root.position.z, hw: 0.3, hd: 0.25 });
    }
  }

  protected animate() {
    this.runners.forEach((p, i) => p.stride(this.t * 9 + i * 1.7, 0.75));
  }

  death(): DeathInfo {
    return { emoji: '🏃', title: '러닝크루 빌런', reason: '도로를 가로막은 러닝크루에 강제로 합류했습니다' };
  }
}

// 3. 블루투스 이어폰 끼고 불규칙하게 움직이는 러너 --------------------------------------
export class EarbudWanderer extends Villain {
  readonly id = 3;
  readonly name = '이어폰 러너';
  private readonly runner = new Person({ cap: pick([null, 0x222222, 0xffffff]) });
  private readonly notes: THREE.Object3D[] = [];
  /** hold: keeps its line · tell: leans for a beat · move: swerves to `target` */
  private state: 'hold' | 'tell' | 'move' = 'hold';
  private timer = 0;
  private target = 0;
  private dir = 0;

  constructor() {
    super();
    const buds = box(0.56, 0.08, 0.1, 0xffffff, false);
    buds.position.y = -0.02;
    this.runner.head.add(buds);
    this.group.add(this.runner.root);
    for (let i = 0; i < 3; i++) {
      const n = new THREE.Group();
      const head = box(0.1, 0.08, 0.04, 0x6c5ce7, false);
      const stem = box(0.025, 0.22, 0.025, 0x6c5ce7, false);
      stem.position.set(0.045, 0.11, 0);
      n.add(head, stem);
      this.group.add(n);
      this.notes.push(n);
    }
    this.boxes = [{ dx: 0, dz: 0, hw: 0.32, hd: 0.25 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.runner.body.rotation.z = 0;
    this.x = rand(-2.2, 2.2);
    this.z = z;
    this.ownSpeed = -rand(2, 3);
    this.state = 'hold';
    this.timer = rand(0.4, 1.2);
  }

  private lean(v: number) {
    this.runner.body.rotation.z = -v * 0.08;
  }

  protected animate(dt: number, _ctx: Ctx) {
    this.runner.stride(this.t * 9, 0.7);

    this.timer -= dt;
    if (this.state === 'hold') {
      this.lean(0);
      if (this.timer <= 0) {
        // pick a lane at least ~1m away so the swerve is noticeable
        do this.target = rand(-2.3, 2.3);
        while (Math.abs(this.target - this.x) < 1);
        this.dir = Math.sign(this.target - this.x);
        this.state = 'tell';
        this.timer = 0.25;
      }
    } else if (this.state === 'tell') {
      this.lean(this.dir * 1.2); // a little tell before the swerve
      if (this.timer <= 0) this.state = 'move';
    } else {
      const step = 3.2 * dt;
      const d = this.target - this.x;
      this.x += Math.abs(d) <= step ? d : Math.sign(d) * step;
      this.lean(this.dir * 3.2);
      if (Math.abs(this.target - this.x) < 0.01) {
        this.state = 'hold';
        this.timer = rand(0.6, 1.6);
      }
    }

    this.notes.forEach((n, i) => {
      const k = (this.t * 0.7 + i / this.notes.length) % 1;
      n.position.set(Math.sin(k * 6 + i * 2) * 0.35, 2.0 + k * 0.9, 0);
      n.scale.setScalar(1 - k * 0.6);
    });
  }

  death(): DeathInfo {
    return { emoji: '🎧', title: '이어폰 러너', reason: '노캔 이어폰 낀 러너는 당신의 벨 소리를 듣지 못했습니다' };
  }
}

// 7. 자전거 도로로 갑자기 넘어오는 러너 ----------------------------------------------
export class CutInRunner extends Villain {
  readonly id = 7;
  readonly name = '갑툭튀 러너';
  private readonly p = new Person({ cap: pick([0xffffff, 0xff6b6b, null]) });
  private from = 1;
  /** jog: alongside the road · cross: cutting in · pause: hesitating mid-road */
  private phase: 'jog' | 'cross' | 'pause' = 'jog';
  /** Seconds of warning the player gets: triggers at z = -(speed·lead + 3). */
  private lead = 1.45;
  private crossSpeed = 4.6;
  /** x where a hesitating runner stops for a moment (null = no hesitation). */
  private pauseAt: number | null = null;
  private pauseT = 0;

  constructor() {
    super();
    const earbuds = box(0.54, 0.05, 0.08, 0xffffff, false);
    earbuds.position.y = 0;
    this.p.head.add(earbuds);
    this.group.add(this.p.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.3, hd: 0.3 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.from = side();
    this.x = this.from * 4.6;
    this.z = z;
    this.ownSpeed = -2.5;
    this.phase = 'jog';
    this.p.root.rotation.y = 0;
    this.p.body.rotation.z = 0;
    // every runner cuts in differently: when, how fast, and whether they freeze halfway
    this.lead = rand(0.75, 2.0);
    this.crossSpeed = rand(3.5, 6.5);
    this.pauseAt = Math.random() < 0.35 ? side() * rand(0.5, 2.0) : null;
    this.pauseT = rand(0.3, 0.6);
  }

  protected animate(dt: number, ctx: Ctx) {
    const dir = -this.from;
    if (this.phase === 'jog') {
      this.p.stride(this.t * 10, 0.8);
      if (this.z > -(ctx.speed * this.lead + 3)) {
        this.phase = 'cross';
        ctx.audio.whoosh();
      }
    } else if (this.phase === 'cross') {
      this.p.stride(this.t * 12, 0.85);
      this.ownSpeed = -0.8;
      const prev = this.x;
      if (Math.abs(this.x) < 5.5 || Math.sign(this.x) !== dir) this.x += dir * this.crossSpeed * dt;
      // freeze when passing the hesitation point
      if (this.pauseAt !== null && (prev - this.pauseAt) * (this.x - this.pauseAt) <= 0) {
        this.x = this.pauseAt;
        this.pauseAt = null;
        this.phase = 'pause';
      }
    } else {
      // "어? 어?" — stops dead, sways, then carries on
      this.p.stride(0, 0);
      this.p.body.rotation.z = Math.sin(this.t * 14) * 0.15;
      this.pauseT -= dt;
      if (this.pauseT <= 0) {
        this.p.body.rotation.z = 0;
        this.phase = 'cross';
      }
    }
    if (this.phase !== 'jog') {
      // turn to face the direction of travel (diagonal)
      const target = -dir * Math.PI * 0.38;
      this.p.root.rotation.y += (target - this.p.root.rotation.y) * Math.min(1, dt * 10);
    }
  }

  death(): DeathInfo {
    return { emoji: '💨', title: '갑툭튀 러너', reason: '깜빡이 없이 차선 변경하는 러너에게 당했습니다' };
  }
}

// 8. 개 목줄을 자전거 도로에 걸쳐서 걷는 보행자 --------------------------------------
export class LeashWalker extends Villain {
  readonly id = 8;
  readonly name = '목줄 빌런';
  private readonly owner = new Person({ cap: pick([null, 0xdfe6e9]) });
  private readonly dog: DogModel;
  private readonly leash: THREE.Mesh;
  private s = 1;
  private dogX = 0;
  private barked = false;

  constructor() {
    super();
    this.dog = makeDog(pick([0xf5deb3, 0xffffff, 0xc58b4e, 0x5d4037, 0x2d3436]));
    this.owner.armR.rotation.x = 0.5;
    const phone = makePhone(true);
    phone.rotation.x = Math.PI / 2;
    this.owner.handL.add(phone);
    this.owner.armL.rotation.x = 1.2;
    this.leash = cyl(0.025, 0.025, 1, 0xff3f6c, 5, true);
    this.group.add(this.owner.root, this.dog.root, this.leash);
  }

  spawn(_ctx: Ctx, z: number) {
    this.s = side();
    this.x = 0;
    this.z = z;
    this.ownSpeed = -1.2;
    const ownerX = this.s * (ROAD_HALF + 0.8);
    this.dogX = this.s * (ROAD_HALF + 0.8 - rand(3.6, 4.6));
    this.owner.root.position.set(ownerX, 0, 0);
    this.dog.root.position.set(this.dogX, 0, -0.6);
    this.barked = false;
    // leash spans from owner's hand over the road to the dog's collar
    const a = new THREE.Vector3(ownerX - this.s * 0.25, 0.85, -0.2);
    const b = new THREE.Vector3(this.dogX, 0.45, -0.85);
    this.leash.scale.y = a.distanceTo(b);
    this.leash.position.copy(a).add(b).multiplyScalar(0.5);
    this.leash.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    const lo = Math.min(this.dogX, ownerX);
    const hi = Math.max(this.dogX, ownerX);
    this.boxes = [
      { dx: (lo + hi) / 2, dz: -0.5, hw: (hi - lo) / 2, hd: 0.15 }, // leash
      { dx: this.dogX, dz: -0.6, hw: 0.22, hd: 0.35 }, // dog
    ];
  }

  protected animate(_dt: number, ctx: Ctx) {
    this.owner.stride(this.t * 4.5, 0.4);
    this.owner.armR.rotation.x = 0.5;
    this.dog.legs.forEach((l, i) => (l.rotation.x = Math.sin(this.t * 14 + (i % 2) * Math.PI) * 0.6));
    this.dog.tail.rotation.y = Math.sin(this.t * 18) * 0.7;
    if (!this.barked && this.z > -25) {
      this.barked = true;
      ctx.audio.bark();
    }
  }

  death(): DeathInfo {
    return { emoji: '🐕', title: '목줄 빌런', reason: '자전거도로를 가로지른 개 목줄에 걸렸습니다' };
  }
}

// 9. 유저가 지나갈 때 갑자기 날라차기를 하는 보행자 ------------------------------------
export class FlyingKicker extends Villain {
  readonly id = 9;
  readonly name = '날라차기 빌런';
  private readonly p = new Person({ shirt: 0xffffff, pants: 0xffffff, hair: 0x111111 });
  private s = 1;
  private phase: 'idle' | 'fly' | 'land' = 'idle';
  private fx0 = 0;
  private fx1 = 0;
  private ft = 0;
  private fdur = 0.7;

  constructor() {
    super();
    // taekwondo dobok with a black belt
    const belt = box(0.48, 0.07, 0.29, 0x111111);
    belt.position.y = 0.06;
    this.p.body.add(belt);
    this.group.add(this.p.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.4, hd: 0.3 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.s = side();
    this.x = this.s * 4.3;
    this.z = z;
    this.ownSpeed = 0;
    this.phase = 'idle';
    this.p.root.position.y = 0;
    this.p.root.rotation.set(0, this.s * Math.PI / 2, 0);
    this.p.body.rotation.x = 0;
    this.p.legL.rotation.x = 0;
    this.p.legR.rotation.x = 0;
    this.p.armL.rotation.set(0, 0, 0);
    this.p.armR.rotation.set(0, 0, 0);
  }

  protected animate(dt: number, ctx: Ctx) {
    if (this.phase === 'idle') {
      // innocent bouncing in place
      this.p.root.position.y = Math.abs(Math.sin(this.t * 6)) * 0.05;
      const trigger = -(ctx.speed * 0.85 + 4);
      if (this.z > trigger) {
        this.phase = 'fly';
        this.ft = 0;
        this.fx0 = this.x;
        this.fx1 = Math.max(-2.4, Math.min(2.4, ctx.playerX + rand(-0.4, 0.4)));
        this.fdur = 0.55 + Math.abs(this.fx1 - this.fx0) * 0.05;
        ctx.audio.hiyah();
        ctx.audio.whoosh();
      }
    } else if (this.phase === 'fly') {
      this.ft += dt;
      const k = Math.min(1, this.ft / this.fdur);
      const e = 1 - (1 - k) * (1 - k);
      this.x = this.fx0 + (this.fx1 - this.fx0) * e;
      this.p.root.position.y = 4 * 1.1 * k * (1 - k);
      this.p.body.rotation.x = 0.55;
      this.p.legR.rotation.x = 1.55;
      this.p.legL.rotation.x = -0.3;
      this.p.armL.rotation.x = 0.9;
      this.p.armR.rotation.x = -0.6;
      if (k >= 1) this.phase = 'land';
    } else {
      this.p.root.position.y = 0;
      this.p.body.rotation.x = 0;
      this.p.legR.rotation.x = 0;
      this.p.legL.rotation.x = 0;
      this.p.armL.rotation.z = -2.6; // victory pose
      this.p.armR.rotation.z = 2.6;
    }
  }

  death(): DeathInfo {
    return { emoji: '🦶', title: '날라차기 빌런', reason: '난데없는 날라차기에 정통으로 맞았습니다!' };
  }
}

// 14. 다가가면 한꺼번에 날아올라 시야를 가리는 비둘기 떼 ---------------------------------
interface Bird {
  m: PigeonModel;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  peck: number;
}

export class Pigeons extends Villain {
  readonly id = 14;
  readonly name = '비둘기 떼';
  private readonly birds: Bird[] = [];
  private count = 7;
  private flying = false;

  constructor() {
    super();
    for (let i = 0; i < 9; i++) {
      const m = makePigeon();
      this.group.add(m.root);
      this.birds.push({ m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, peck: 0 });
    }
    this.boxes = []; // harmless: they only get in your face
  }

  spawn(_ctx: Ctx, z: number) {
    this.count = 6 + Math.floor(Math.random() * 4);
    this.x = 0;
    this.z = z;
    this.ownSpeed = 0;
    this.flying = false;
    this.birds.forEach((b, i) => {
      b.m.root.visible = i < this.count;
      b.x = rand(-2.5, 2.5);
      b.y = 0;
      b.z = rand(-2.5, 2.5);
      b.peck = rand(0, 10);
      b.m.root.rotation.set(0, rand(-Math.PI, Math.PI), 0);
      b.m.wingL.rotation.z = 0;
      b.m.wingR.rotation.z = 0;
    });
  }

  protected animate(dt: number, ctx: Ctx) {
    if (!this.flying && this.z > -(ctx.speed * 0.7 + 6)) {
      this.flying = true;
      ctx.audio.flutter();
      for (const b of this.birds) {
        // burst up and back toward the camera, scattering sideways
        b.vx = rand(-2.5, 2.5) + Math.sign(b.x) * 0.8;
        b.vy = rand(3, 5.5);
        b.vz = rand(4, 9);
        b.m.root.rotation.set(0, Math.PI + rand(-0.6, 0.6), 0);
      }
    }
    for (let i = 0; i < this.count; i++) {
      const b = this.birds[i];
      if (this.flying) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.vy = Math.max(0.6, b.vy - 2.2 * dt);
        const flap = Math.sin(this.t * 38 + i) * 0.9;
        b.m.wingL.rotation.z = flap;
        b.m.wingR.rotation.z = -flap;
        b.m.root.rotation.x = -0.35;
      } else {
        // bob and peck at crumbs
        b.peck += dt * 6;
        b.m.root.rotation.x = Math.max(0, Math.sin(b.peck)) * 0.45;
      }
      b.m.root.position.set(b.x, b.y, b.z);
    }
  }

  death(): DeathInfo {
    return { emoji: '🕊️', title: '비둘기 떼', reason: '비둘기에 놀라 중심을 잃었습니다' };
  }
}

// 16. 풀숲에서 멈칫하다 유저에게 달려드는 고라니 ------------------------------------
const DEER_RUN = 8; // m/s across the road: the dash starts just in time to meet the player at this pace
const DEER_FREEZE = 0.35;

export class WaterDeer extends Villain {
  readonly id = 16;
  readonly name = '고라니';
  private readonly d: DeerModel = makeDeer(0xb08850);
  private from = 1;
  /** lurk: nibbling in the grass · freeze: ears up, dead still · dash: bounding across at the player */
  private phase: 'lurk' | 'freeze' | 'dash' = 'lurk';
  private pt = 0;
  private vx = 0;

  constructor() {
    super();
    this.group.add(this.d.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.35, hd: 0.35 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.from = side();
    this.x = this.from * 4.3;
    this.z = z;
    this.ownSpeed = 0;
    this.phase = 'lurk';
    this.pt = 0;
    this.vx = 0;
    this.d.root.position.y = 0;
    this.d.root.rotation.y = this.from * Math.PI / 2; // facing the road
    for (const l of this.d.legs) l.rotation.x = 0;
  }

  warning(): string | null {
    return this.z < -1 && !this.knocked ? '🦌 고라니 출몰!' : null;
  }

  protected animate(dt: number, ctx: Ctx) {
    this.pt += dt;
    const d = this.d;
    if (this.phase === 'lurk') {
      // head bobbing down to graze, ears flicking
      d.head.rotation.x = 0.5 + Math.sin(this.t * 3) * 0.35;
      d.ears.forEach((e, i) => (e.rotation.x = Math.sin(this.t * 9 + i * 2) * 0.3));
      const closing = ctx.speed + 4;
      const across = Math.abs(Math.max(-2.4, Math.min(2.4, ctx.playerX)) - this.x);
      const dash = Math.max(0.8, across / DEER_RUN);
      if (this.z > -(closing * dash + ctx.speed * DEER_FREEZE + 1)) {
        this.phase = 'freeze';
        this.pt = 0;
      }
    } else if (this.phase === 'freeze') {
      // "...!" head up, ears straight up, not a muscle moving
      d.head.rotation.x = -0.15;
      d.ears.forEach((e, i) => {
        e.rotation.x = 0;
        e.rotation.z = (i === 0 ? 1 : -1) * 0.05;
      });
      if (this.pt >= DEER_FREEZE) {
        this.phase = 'dash';
        this.pt = 0;
        this.ownSpeed = 4;
        // aim where the player is now, arriving about when it reaches the player's line
        const aim = Math.max(-2.4, Math.min(2.4, ctx.playerX));
        const t = Math.max(0.4, -this.z / (ctx.speed + this.ownSpeed));
        const dir = -this.from;
        this.vx = dir * Math.max(3, Math.min(14, Math.abs(aim - this.x) / t));
        ctx.audio.whoosh();
      }
    } else {
      // bounding gallop: all legs together, body hopping
      const k = this.t * 13;
      d.root.position.y = Math.abs(Math.sin(k)) * 0.35;
      d.legs.forEach((l, i) => (l.rotation.x = (i < 2 ? -1 : 1) * Math.cos(k) * 0.7));
      d.head.rotation.x = -0.1;
      if (Math.abs(this.x) < 6.5) this.x += this.vx * dt;
      else this.ownSpeed = 0;
      d.root.rotation.y = Math.atan2(-this.vx, -this.ownSpeed);
    }
  }

  death(): DeathInfo {
    return { emoji: '🦌', title: '고라니', reason: '풀숲에서 튀어나온 고라니와 정면충돌했습니다' };
  }
}
