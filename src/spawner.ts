import * as THREE from 'three';
import { DESPAWN_Z, SPAWN_Z } from './config';
import type { Ctx, Villain } from './villains/base';
import { VILLAIN_BY_ID, VILLAINS, type VillainDef } from './villains';
import { Jatobai } from './villains/riders';

export class Spawner {
  readonly active: Villain[] = [];
  private readonly pools = new Map<number, Villain[]>();
  private readonly unlocked = new Set<number>();
  private nextAt = 0;
  private readonly forced: number | null;
  onUnlock: (def: VillainDef) => void = () => {};

  constructor(private readonly scene: THREE.Scene) {
    const q = new URLSearchParams(location.search).get('villain');
    const n = q ? Number(q) : NaN;
    this.forced = VILLAIN_BY_ID.has(n) ? n : null;
  }

  reset() {
    for (const v of this.active) {
      v.end();
      this.pools.get(v.id)!.push(v);
    }
    this.active.length = 0;
    this.unlocked.clear();
    for (const d of VILLAINS) if (d.unlock === 0) this.unlocked.add(d.id);
    this.nextAt = 45;
  }

  get jatobaiIncoming(): boolean {
    return this.active.some((v) => v instanceof Jatobai && v.approaching);
  }

  update(dt: number, ctx: Ctx, distance: number) {
    if (this.forced === null) {
      for (const d of VILLAINS) {
        if (!this.unlocked.has(d.id) && distance >= d.unlock) {
          this.unlocked.add(d.id);
          this.onUnlock(d);
          // introduce the newcomer right away
          this.spawn(d.id, ctx);
          this.nextAt = distance + this.gap(distance);
        }
      }
    }

    if (distance >= this.nextAt) {
      const id = this.forced ?? this.choose();
      if (id !== null) this.spawn(id, ctx);
      this.nextAt = distance + this.gap(distance);
    }

    for (let i = this.active.length - 1; i >= 0; i--) {
      const v = this.active[i];
      v.update(dt, ctx);
      if (v.z > DESPAWN_Z) {
        v.end();
        this.pools.get(v.id)!.push(v);
        this.active.splice(i, 1);
      }
    }
  }

  /** Meters of player travel between spawns: shrinks with distance. */
  private gap(distance: number) {
    const d = Math.min(1, distance / 3200);
    return (34 - 18 * d) * (0.85 + Math.random() * 0.4);
  }

  private choose(): number | null {
    const ahead = this.active.filter((v) => v.z < -8);
    const wideAhead = ahead.some((v) => VILLAIN_BY_ID.get(v.id)!.wide);
    const fastAhead = ahead.some((v) => VILLAIN_BY_ID.get(v.id)!.fast);
    // Fairness: never stack a road-blocker with fast oncoming traffic that could close the gap.
    const options = VILLAINS.filter((d) => {
      if (!this.unlocked.has(d.id)) return false;
      if (d.wide && (wideAhead || fastAhead)) return false;
      if (d.fast && wideAhead) return false;
      return true;
    });
    if (options.length === 0) return null;
    const total = options.reduce((s, d) => s + d.weight, 0);
    let r = Math.random() * total;
    for (const d of options) {
      r -= d.weight;
      if (r <= 0) return d.id;
    }
    return options[options.length - 1].id;
  }

  private spawn(id: number, ctx: Ctx) {
    let pool = this.pools.get(id);
    if (!pool) {
      pool = [];
      this.pools.set(id, pool);
    }
    let v = pool.pop();
    if (!v) {
      v = VILLAIN_BY_ID.get(id)!.make();
      this.scene.add(v.group);
    }
    v.begin(ctx, SPAWN_Z);
    this.active.push(v);
  }
}
