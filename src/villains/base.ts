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

  /** Called when taken from the pool. Should set x, z and randomize looks. */
  abstract spawn(ctx: Ctx, z: number): void;
  abstract death(): DeathInfo;

  /** Extra per-frame behavior (animations, lateral moves). */
  protected animate(_dt: number, _ctx: Ctx): void {}

  update(dt: number, ctx: Ctx) {
    this.t += dt;
    this.z += (ctx.speed + this.ownSpeed) * dt;
    this.animate(dt, ctx);
    this.group.position.x = this.x;
    this.group.position.z = this.z;
  }

  begin(ctx: Ctx, z: number) {
    this.t = 0;
    this.active = true;
    this.group.visible = true;
    this.group.position.y = 0;
    this.group.rotation.set(0, 0, 0);
    this.spawn(ctx, z);
    this.group.position.x = this.x;
    this.group.position.z = this.z;
  }

  end() {
    this.active = false;
    this.group.visible = false;
  }

  hits(px: number, phw: number, phd: number): boolean {
    for (const b of this.boxes) {
      if (Math.abs(this.x + b.dx - px) < b.hw + phw && Math.abs(this.z + b.dz) < b.hd + phd) return true;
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
