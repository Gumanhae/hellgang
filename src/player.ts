import * as THREE from 'three';
import { PLAYER_LIMIT } from './config';
import { Person } from './models/person';
import { makeBike, makeHelmet, makeTTBar, TT_TIP, type BikeModel } from './models/props';

const HELMET_COLORS = [0xff4d6d, 0x4dabf7, 0x51cf66, 0xfcc419, 0x9775fa];
const RAINBOW_STEPS = 12;
const BOOST_BLINK = 2; // last seconds of a boost: the rainbow flickers out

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
  /** Stacked helmets on the rider's head (one per spare life). */
  private readonly helmets: THREE.Group[] = [];
  /** A helmet knocked off by a hit, flying away. */
  private readonly flyer = new THREE.Group();
  private flyT = -1;
  /** Clip-on aero bars (item 3), on the handlebar. */
  private readonly tt = makeTTBar();
  /** Headlight: a lamp on the bars and the beam it throws on the road ahead. */
  private readonly lampMat = new THREE.MeshBasicMaterial({ color: 0x555544 });
  private readonly beam = new THREE.SpotLight(0xfff4d6, 0, 38, 0.45, 0.5, 1.2);
  /** Seconds of post-hit invulnerability left (the rider blinks). */
  invulnT = 0;
  /** Seconds of power boost left (set by the game each frame). */
  boostT = 0;
  /** Power boost: the rider shimmers through the rainbow. Materials are shared (cached), so meshes get swapped ones. */
  private readonly rainbowMats: THREE.MeshLambertMaterial[] = [];
  private readonly originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private t = 0;

  constructor(scene: THREE.Scene) {
    this.bike = makeBike(0x00b4d8);
    this.rider = new Person({ shirt: 0xffd166, pants: 0x1e272e, skin: 0xffd8b5, hair: 0x2b2118, cap: null });
    this.flyer.visible = false;
    this.root.add(this.flyer);
    for (let i = 0; i < RAINBOW_STEPS; i++) {
      const c = new THREE.Color().setHSL(i / RAINBOW_STEPS, 1, 0.6);
      this.rainbowMats.push(
        new THREE.MeshLambertMaterial({ color: c, emissive: c.clone().multiplyScalar(0.45), flatShading: true }),
      );
    }
    this.rider.sitOnBike(this.bike.seatY);
    this.rider.root.position.z = 0.22;
    this.tt.position.set(0, 0.99, -0.45);
    this.tt.visible = false;
    this.bike.root.add(this.tt);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.06), this.lampMat);
    lamp.position.set(0, 0.92, -0.5);
    this.bike.root.add(lamp);
    this.beam.position.set(0, 1.0, -0.5);
    this.beam.target.position.set(0, 0, -24);
    this.root.add(this.beam, this.beam.target);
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
    this.lean.visible = true;
    this.invulnT = 0;
    this.flyT = -1;
    this.flyer.visible = false;
    this.setTT(false);
    this.boostT = 0;
    this.restoreColors();
  }

  /** Shows `n` stacked helmets (each one is a spare life). */
  setHelmets(n: number) {
    while (this.helmets.length < n) {
      const i = this.helmets.length;
      const h = makeHelmet(HELMET_COLORS[i % HELMET_COLORS.length]);
      // sized to the head; each extra one sits on top of the last, a touch bigger
      h.scale.setScalar(0.9 * (1 + i * 0.04));
      h.position.set(0, 0.12 + i * 0.13, 0.03);
      // only the bottom helmet's straps reach the chin
      if (i > 0) for (const c of h.children) if (c.name === 'strap') c.visible = false;
      this.rider.head.add(h);
      this.helmets.push(h);
    }
    this.helmets.forEach((h, i) => (h.visible = i < n));
  }

  /** The top helmet pops off and flies away. */
  /** Night level 0..1: the headlight comes on. */
  setNight(k: number) {
    this.beam.intensity = 60 * k;
    this.beam.visible = k > 0.01;
    this.lampMat.color.setRGB(0.33 + 0.67 * k, 0.33 + 0.63 * k, 0.27 + 0.6 * k);
  }

  /** Aero bars on (tucked low over them) or off. */
  setTT(on: boolean) {
    this.tt.visible = on;
    const r = this.rider;
    r.body.rotation.x = on ? -0.85 : -0.45;
    r.head.rotation.x = on ? 0.7 : 0.35;
    if (!on) {
      // back to the hands-on-the-hoods pose of sitOnBike
      r.armL.rotation.set(1.05, 0, 0);
      r.armR.rotation.set(1.05, 0, 0);
      return;
    }
    // stretch each (straight) arm forward along the bars, pointing at its grip end
    const bodyQ = new THREE.Quaternion().setFromEuler(r.body.rotation);
    const toBody = bodyQ.clone().invert();
    const down = new THREE.Vector3(0, -1, 0);
    for (const [arm, s] of [[r.armL, -1], [r.armR, 1]] as const) {
      // both points in the frame of lean (the bike and the rider's root sit directly under it, unrotated)
      const tip = new THREE.Vector3(s * TT_TIP.x, TT_TIP.y, TT_TIP.z).add(this.tt.position);
      const shoulder = arm.position.clone().applyQuaternion(bodyQ).add(r.body.position).add(r.root.position);
      const dir = tip.sub(shoulder).normalize().applyQuaternion(toBody);
      arm.quaternion.setFromUnitVectors(down, dir);
    }
  }

  /** A hit with aero bars on: they snap off and fly away instead of a helmet. */
  loseTT() {
    this.fling(this.tt);
    this.setTT(false);
  }

  loseHelmet() {
    const top = [...this.helmets].reverse().find((h) => h.visible);
    if (!top) return;
    this.fling(top);
    top.visible = false;
  }

  /** Sends a copy of `obj` tumbling off behind the rider. */
  private fling(obj: THREE.Object3D) {
    this.flyer.clear();
    const copy = obj.clone();
    copy.position.set(0, 0, 0);
    copy.visible = true;
    this.flyer.add(copy);
    this.flyer.position.set(0, 2.0, 0.1);
    this.flyer.rotation.set(0, 0, 0);
    this.flyer.visible = true;
    this.flyT = 0;
  }

  /** Rainbow on? Solid through the boost, then flickering faster and faster (3 → 6 per second), ending on off. */
  private get rainbow(): boolean {
    if (this.boostT <= 0) return false;
    const e = BOOST_BLINK - this.boostT;
    return e <= 0 || (3 * e + 0.75 * e * e) % 1 < 0.5;
  }

  private restoreColors() {
    for (const [m, orig] of this.originals) m.material = orig;
    this.originals.clear();
  }

  /** Each mesh of bike and rider takes the next rainbow color, the colors flowing along over time. */
  private shimmer() {
    const step = Math.floor(this.t * 18);
    let i = 0;
    this.lean.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (!this.originals.has(o)) this.originals.set(o, o.material);
      o.material = this.rainbowMats[(i++ + step) % RAINBOW_STEPS];
    });
  }

  update(dt: number, targetX: number, speed: number) {
    this.t += dt;
    if (this.flyT >= 0) {
      this.flyT += dt;
      const k = this.flyT;
      this.flyer.position.set(this.flyer.position.x + 1.2 * dt, 2.0 + 4 * k - 6 * k * k, 0.1 + 6 * k);
      this.flyer.rotation.x += 12 * dt;
      this.flyer.rotation.z += 7 * dt;
      if (k > 0.8) {
        this.flyT = -1;
        this.flyer.visible = false;
      }
    }
    if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);
    // blink while invulnerable (the flying helmet stays visible: it's a sibling, not under lean)
    this.lean.visible = this.invulnT <= 0 || Math.floor(this.invulnT * 12) % 2 === 0;
    if (this.rainbow) this.shimmer();
    else this.restoreColors();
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
