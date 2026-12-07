import * as THREE from 'three';
import { ROAD_HALF } from '../config';
import { box, cyl, mat, pick, rand } from '../models/common';
import { Person } from '../models/person';
import { makeDog, makePhone, makeSpeaker, type DogModel } from '../models/props';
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

// 3. 블루투스 스피커 / 상의 탈의 ---------------------------------------------------
export class SpeakerGuy extends Villain {
  readonly id = 3;
  readonly name = '스피커·웃통 빌런';
  private readonly clothed = new Person({ shirt: 0xff9f43, cap: 0x222222 });
  private readonly naked = new Person({ shirtless: true, pants: 0x3b4b6b });
  private readonly speakers: THREE.Group[] = [];
  private readonly notes: THREE.Object3D[] = [];
  private variant = 0; // 0 speaker, 1 shirtless, 2 shirtless + speaker
  private baseX = 0;
  private beatT = 0;

  constructor() {
    super();
    for (const p of [this.clothed, this.naked]) {
      const sp = makeSpeaker();
      sp.position.set(0.05, 0.3, -0.05);
      sp.rotation.set(0, 0, 0.2);
      p.armR.rotation.z = 2.7; // speaker hoisted on the shoulder
      p.handR.add(sp);
      this.speakers.push(sp);
      this.group.add(p.root);
    }
    for (let i = 0; i < 4; i++) {
      const n = new THREE.Group();
      const head = box(0.14, 0.11, 0.05, 0x2d3436, false);
      const stem = box(0.03, 0.3, 0.03, 0x2d3436, false);
      stem.position.set(0.06, 0.15, 0);
      n.add(head, stem);
      this.group.add(n);
      this.notes.push(n);
    }
    this.boxes = [{ dx: 0, dz: 0, hw: 0.38, hd: 0.25 }];
  }

  spawn(_ctx: Ctx, z: number) {
    this.variant = Math.floor(Math.random() * 3);
    this.clothed.root.visible = this.variant === 0;
    this.naked.root.visible = this.variant !== 0;
    this.speakers[1].visible = this.variant === 2;
    this.naked.armR.rotation.z = this.variant === 2 ? 2.7 : 0;
    this.baseX = rand(-1.8, 1.8);
    this.x = this.baseX;
    this.z = z;
    this.ownSpeed = -1.4;
    this.beatT = 0;
  }

  private get loud() {
    return this.variant !== 1;
  }

  protected animate(dt: number, ctx: Ctx) {
    this.x = this.baseX + Math.sin(this.t * 1.1) * 0.75;
    const p = this.variant === 0 ? this.clothed : this.naked;
    p.stride(this.t * 5, 0.5);
    if (this.variant === 0) p.armR.rotation.x = 0;
    if (this.variant === 1) {
      // proud arm swinging
      p.armL.rotation.z = -0.5 - Math.sin(this.t * 5) * 0.2;
      p.armR.rotation.z = 0.5 + Math.sin(this.t * 5) * 0.2;
    }
    this.notes.forEach((n, i) => {
      n.visible = this.loud;
      const k = (this.t * 0.8 + i / this.notes.length) % 1;
      n.position.set(Math.sin(k * 6 + i) * 0.6, 1.9 + k * 1.6, 0);
      n.scale.setScalar(1 - k * 0.5);
    });
    if (this.loud && this.z > -50 && this.z < 5) {
      this.beatT -= dt;
      if (this.beatT <= 0) {
        this.beatT = 0.45;
        ctx.audio.thump(0.15 + 0.35 * (1 - Math.min(1, Math.abs(this.z) / 50)));
      }
    }
  }

  death(): DeathInfo {
    if (this.variant === 1)
      return { emoji: '💪', title: '상의 탈의 빌런', reason: '눈부신 등근육에 시야를 잃었습니다' };
    return { emoji: '🔊', title: '블루투스 스피커 빌런', reason: '풀볼륨 트로트 메들리에 정신을 잃었습니다' };
  }
}

// 7. 자전거 도로로 갑자기 넘어오는 러너 ----------------------------------------------
export class CutInRunner extends Villain {
  readonly id = 7;
  readonly name = '갑툭튀 러너';
  private readonly p = new Person({ cap: pick([0xffffff, 0xff6b6b, null]) });
  private from = 1;
  private crossing = false;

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
    this.crossing = false;
    this.p.root.rotation.y = 0;
  }

  protected animate(dt: number, ctx: Ctx) {
    this.p.stride(this.t * 10, 0.8);
    const trigger = -(ctx.speed * 1.45 + 3);
    if (!this.crossing && this.z > trigger) {
      this.crossing = true;
      ctx.audio.whoosh();
    }
    if (this.crossing) {
      this.ownSpeed = -0.8;
      const dir = -this.from;
      if (Math.abs(this.x) < 5.5 || Math.sign(this.x) !== dir) this.x += dir * 4.6 * dt;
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
