import * as THREE from 'three';
import { box, mat, pick, rand } from '../models/common';
import { Person } from '../models/person';
import { makeBike } from '../models/props';
import { Villain, type Ctx, type DeathInfo, type Glare } from './base';
import { EarbudWanderer, RunningCrew } from './pedestrians';
import { Fixie, Peloton, SameWayBike, WrongWay } from './riders';

/** Night villains (ids 201+): only picked while the night event (7) runs. */

/** Repaints every lit mesh of `root` at 35% brightness: dark clothes, dark bike. Cached materials stay untouched. */
function darken(root: THREE.Object3D) {
  const c = new THREE.Color();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshLambertMaterial)) return;
    c.copy(o.material.color).multiplyScalar(0.35);
    o.material = mat(c.getHex());
  });
}

/** Soft round glow, made procedurally (no canvas needed). */
let glowTex: THREE.DataTexture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
      const a = Math.max(0, 1 - d) ** 2;
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
    }
  glowTex = new THREE.DataTexture(data, n, n);
  glowTex.needsUpdate = true;
  return glowTex;
}

/** Lens-flare star: bright core, long cross rays and fainter diagonal ones. */
let flareTex: THREE.DataTexture | null = null;
function flareTexture() {
  if (flareTex) return flareTex;
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  const ray = (along: number, across: number, w: number) => Math.exp(-((across * w) ** 2)) * Math.max(0, 1 - Math.abs(along)) ** 2;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (x - n / 2 + 0.5) / (n / 2);
      const dy = (y - n / 2 + 0.5) / (n / 2);
      const u = (dx + dy) * Math.SQRT1_2;
      const v = (dx - dy) * Math.SQRT1_2;
      const core = Math.max(0, 1 - Math.hypot(dx, dy) / 0.3) ** 2;
      const a = core + ray(dx, dy, 45) + ray(dy, dx, 45) + 0.45 * (ray(u * 1.4, v, 40) + ray(v * 1.4, u, 40));
      data.set([255, 255, 255, Math.round(Math.min(1, a) * 255)], (y * n + x) * 4);
    }
  flareTex = new THREE.DataTexture(data, n, n);
  flareTex.needsUpdate = true;
  return flareTex;
}

/** A flare that marks a blinding light; its own material so it can pulse. */
function makeFlare(color: number): THREE.Sprite {
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flareTexture(),
      color,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
}

function setFlare(f: THREE.Sprite, size: number, opacity: number, spin: number) {
  f.scale.setScalar(size);
  f.material.opacity = Math.min(1, opacity);
  f.material.rotation += spin;
}

/** A bike light: a bright little lens plus a halo that shows from far down the road. */
function makeLamp(color: number, halo: number): THREE.Group {
  const g = new THREE.Group();
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.05), new THREE.MeshBasicMaterial({ color, fog: false }));
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  glow.scale.setScalar(halo);
  g.add(lens, glow);
  return g;
}

// 야간 1. 전조등 없이 달려오는 역주행 자전거 --------------------------------------------
export class DarkWrongWay extends WrongWay {
  readonly id = 201;
  readonly name = '무등화 자전거';

  constructor() {
    super();
    darken(this.group);
  }

  death(): DeathInfo {
    return { emoji: '🌑', title: '무등화 자전거', reason: '라이트도 없이 달려온 역주행 자전거를 보지 못했습니다' };
  }
}

// 야간 2. 초강력 전조등으로 눈을 멀게 하는 자전거 ------------------------------------------
export class GlareRider extends WrongWay {
  readonly id = 202;
  readonly name = '눈뽕 자전거';
  private closing = 20;
  private readonly lamp: THREE.Group;
  private readonly flare = makeFlare(0xffffff);

  constructor() {
    super();
    this.lamp = makeLamp(0xffffff, 1.6);
    this.lamp.position.set(0, 0.92, -0.62); // front of the bars (the model is turned to face the player)
    this.lamp.add(this.flare);
    this.bike.root.add(this.lamp);
  }

  spawn(ctx: Ctx, z: number) {
    super.spawn(ctx, z);
    this.ownSpeed = rand(6, 7.5);
  }

  protected animate(dt: number, ctx: Ctx) {
    super.animate(dt, ctx);
    this.closing = ctx.speed + this.ownSpeed;
    // a pulsing star from far off, swelling as the glare builds
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 7);
    const k = this.glareK();
    setFlare(this.flare, 2.2 + 0.5 * pulse + 3.8 * k, 0.45 + 0.2 * pulse + 0.4 * k, dt * 0.7);
  }

  private glareK() {
    if (!this.active || this.knocked || this.z > 0.5) return 0;
    const t = -this.z / Math.max(1, this.closing); // seconds until it reaches the player
    return Math.min(1, Math.max(0, (1.25 - t) / 0.45));
  }

  /** Blinding from about a second before it passes until it's gone by. */
  glare(): Glare | null {
    const k = this.glareK();
    if (k <= 0) return null;
    this.lamp.updateWorldMatrix(true, false);
    return { color: 'white', k, at: this.lamp.getWorldPosition(new THREE.Vector3()) };
  }

  death(): DeathInfo {
    return { emoji: '🔦', title: '눈뽕 자전거', reason: '초강력 전조등에 눈이 멀어 그대로 충돌했습니다' };
  }
}

// 야간 3. 라이트 없이 달리는 러너들 (2번 러닝크루 / 3번 이어폰 러너의 야간판) ----------------
export class DarkRunningCrew extends RunningCrew {
  readonly id = 203;
  readonly name = '야간 러닝크루';

  constructor() {
    super();
    darken(this.group);
  }

  death(): DeathInfo {
    return { emoji: '🌑', title: '야간 러닝크루', reason: '어둠 속 검은 옷의 러닝크루를 보지 못했습니다' };
  }
}

export class DarkEarbud extends EarbudWanderer {
  readonly id = 206;
  readonly name = '야간 이어폰 러너';

  constructor() {
    super();
    darken(this.group);
  }

  death(): DeathInfo {
    return { emoji: '🌑', title: '야간 이어폰 러너', reason: '라이트 없이 갈지자로 달리는 러너를 보지 못했습니다' };
  }
}

// 야간 6. 어두운 옷의 지그재그 픽시 (4번 빌런의 야간판) ------------------------------------
export class DarkFixie extends Fixie {
  readonly id = 207;
  readonly name = '야간 픽시';

  constructor() {
    super();
    darken(this.group);
  }

  death(): DeathInfo {
    return { emoji: '🌑', title: '야간 픽시', reason: '어둠 속에서 좌우로 흔들며 달려오는 픽시를 보지 못했습니다' };
  }
}

// 야간 4. 라이트를 켜고 정상적으로 추월하는 펠로톤 -----------------------------------------
export class LitPeloton extends Peloton {
  readonly id = 204;
  readonly name = '야간 펠로톤';

  constructor() {
    super();
    for (const b of this.bikes) {
      const head = makeLamp(0xfff6d8, 0.7);
      head.position.set(0, 0.92, -0.62);
      const tail = makeLamp(0xff2d2d, 0.6);
      tail.position.set(0, 0.78, 0.62);
      b.bike.root.add(head, tail);
    }
  }
}

// 야간 5. 앞에서 천천히 가며 초강력 후미등으로 눈을 멀게 하는 자전거 ---------------------------
export class TaillightRider extends Villain {
  readonly id = 205;
  readonly name = '후미등 빌런';
  private readonly b: SameWayBike;
  private static readonly PERIOD = 2.6;
  private readonly lamp: THREE.Group;
  private readonly flare = makeFlare(0xff2020);

  constructor() {
    super();
    const p = new Person({ shirt: pick([0x2d3436, 0x353b48, 0x40407a]), pants: 0x111111 });
    const helmet = box(0.5, 0.2, 0.62, 0x2d3436);
    helmet.position.y = 0.17;
    p.head.add(helmet);
    this.b = new SameWayBike(makeBike(0x2d3436), p);
    this.lamp = makeLamp(0xff1e1e, 1.3);
    this.lamp.position.set(0, 0.8, 0.66);
    this.lamp.add(this.flare);
    this.b.bike.root.add(this.lamp);
    this.group.add(this.b.root);
    this.boxes = [{ dx: 0, dz: 0, hw: 0.3, hd: 0.8 }];
  }

  spawn(ctx: Ctx, z: number) {
    this.x = rand(-2.2, 2.2);
    this.z = z;
    this.ownSpeed = -Math.min(rand(5, 7), ctx.speed * 0.5);
  }

  protected animate(dt: number) {
    this.b.spin(dt, -this.ownSpeed);
    // small steady pulse, a big burst with every flash
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 7);
    const f = this.flash();
    setFlare(this.flare, 1.6 + 0.4 * pulse + 3.6 * f, 0.4 + 0.2 * pulse + 0.5 * f, dt * 0.7);
  }

  /** 0..1 on the flash cycle: a one-second flash every few seconds. */
  private flash() {
    const ph = this.t % TaillightRider.PERIOD;
    return ph > 1 ? 0 : Math.sin(ph * Math.PI);
  }

  /** While still ahead: every few seconds a one-second red flash, fading in and out. */
  glare(): Glare | null {
    if (!this.active || this.knocked || this.z > -1 || this.z < -80) return null;
    const k = this.flash();
    if (k <= 0) return null;
    this.lamp.updateWorldMatrix(true, false);
    return { color: 'red', k, at: this.lamp.getWorldPosition(new THREE.Vector3()) };
  }

  death(): DeathInfo {
    return { emoji: '🚨', title: '후미등 빌런', reason: '눈부신 후미등에 앞이 안 보여 그대로 들이받았습니다' };
  }
}
