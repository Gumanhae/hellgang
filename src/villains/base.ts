import * as THREE from 'three';
import type { SoundEngine } from '../audio';

export interface Ctx {
  speed: number; // player forward speed (m/s)
  playerX: number;
  time: number;
  audio: SoundEngine;
}

/** Hitbox relative to the villain's (x, z). Half extents. */
export interface Box {
  dx: number;
  dz: number;
  hw: number;
  hd: number;
}

export interface Glare {
  color: 'white' | 'red';
  k: number;
  /** World position of the light, so the screen glare can spread from it. */
  at?: THREE.Vector3;
}

export interface DeathInfo {
  emoji: string;
  title: string;
  reason: string;
}

export abstract class Villain {
  abstract readonly id: number;
  abstract readonly name: string;
  readonly group = new THREE.Group();
  x = 0;
  z = 0;
  /** Speed toward the player along +z, relative to the ground. >0 oncoming, <0 same direction. */
  ownSpeed = 0;
  boxes: Box[] = [{ dx: 0, dz: 0, hw: 0.35, hd: 0.3 }];
  active = false;
  protected t = 0;
  /** z before this frame's move, so very fast villains can't tunnel through the player. */
  private prevZ = 0;
  /** Sent flying by a boosted player: no longer collides, tumbles off the road. */
  knocked = false;
  private kt = 0;
  private kdir = 1;

  /** Called when taken from the pool. Should set x, z and randomize looks. */
  abstract spawn(ctx: Ctx, z: number): void;
  abstract death(): DeathInfo;

  /** Extra per-frame behavior (animations, lateral moves). */
  protected animate(_dt: number, _ctx: Ctx): void {}

  /** Out of play: passed behind the camera, or (overtakers) left far ahead. */
  isGone(despawnZ: number, farZ: number): boolean {
    if (this.knocked) return this.kt > 0.7;
    // only things moving away count: far-spawned oncoming traffic and overtakers from behind are still coming
    if (this.z < farZ) return this.z < this.prevZ;
    return this.z > despawnZ && this.z >= this.prevZ;
  }

  /** Text for the warning banner while this villain is a threat, or null. */
  warning(): string | null {
    return null;
  }

  /** Blinding light this villain throws at the player right now (0..1), or null. */
  glare(): Glare | null {
    return null;
  }

  /** Knock this villain off the road toward `dir` (−1 left, +1 right). */
  knockOut(dir: number) {
    if (this.knocked) return;
    this.knocked = true;
    this.kt = 0;
    this.kdir = dir < 0 ? -1 : 1;
    this.boxes = [];
  }

  update(dt: number, ctx: Ctx) {
    this.t += dt;
    this.prevZ = this.z;
    if (this.knocked) {
      // tumble up and off to the side, drifting back with the road
      this.kt += dt;
      this.z += ctx.speed * dt;
      this.x += this.kdir * 7 * dt;
      this.group.position.set(this.x, Math.max(0, 5 * this.kt - 6 * this.kt * this.kt), this.z);
      this.group.rotation.z -= this.kdir * 9 * dt;
      this.group.rotation.x -= 5 * dt;
      return;
    }
    this.z += (ctx.speed + this.ownSpeed) * dt;
    this.animate(dt, ctx);
    this.group.position.x = this.x;
    this.group.position.z = this.z;
  }

  begin(ctx: Ctx, z: number) {
    this.t = 0;
    this.knocked = false;
    this.kt = 0;
    this.active = true;
    this.group.visible = true;
    this.group.position.y = 0;
    this.group.rotation.set(0, 0, 0);
    this.spawn(ctx, z);
    this.prevZ = this.z;
    this.group.position.x = this.x;
    this.group.position.z = this.z;
  }

  end() {
    this.active = false;
    this.group.visible = false;
  }

  /** Swept test: the box's z range over the last frame (prevZ → z) against the player at z=0. */
  hits(px: number, phw: number, phd: number): boolean {
    const z0 = Math.min(this.prevZ, this.z);
    const z1 = Math.max(this.prevZ, this.z);
    for (const b of this.boxes) {
      if (Math.abs(this.x + b.dx - px) >= b.hw + phw) continue;
      if (z0 + b.dz - b.hd < phd && z1 + b.dz + b.hd > -phd) return true;
    }
    return false;
  }

  /** Lateral extent [minX, maxX] on the road — used by the spawner to keep a gap open. */
  extent(): [number, number] {
    let lo = Infinity;
    let hi = -Infinity;
    for (const b of this.boxes) {
      lo = Math.min(lo, this.x + b.dx - b.hw);
      hi = Math.max(hi, this.x + b.dx + b.hw);
    }
    return [lo, hi];
  }
}
