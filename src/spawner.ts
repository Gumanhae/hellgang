import * as THREE from 'three';
import { DESPAWN_Z, SPAWN_Z } from './config';
import { EventDirector, type SpawnMode } from './events';
import type { Ctx, Villain } from './villains/base';
import { NIGHT_VILLAINS, VILLAIN_BY_ID, VILLAINS, type VillainDef } from './villains';

const WRONG_WAY_CAR = 101;

/** Do two villains' hitboxes touch? */
function overlaps(a: Villain, b: Villain): boolean {
  return a.boxes.some((p) =>
    b.boxes.some(
      (q) => Math.abs(a.x + p.dx - (b.x + q.dx)) < p.hw + q.hw && Math.abs(a.z + p.dz - (b.z + q.dz)) < p.hd + q.hd,
    ),
  );
}

export class Spawner {
  readonly active: Villain[] = [];
  private readonly pools = new Map<number, Villain[]>();
  private readonly unlocked = new Set<number>();
  private nextAt = 0;
  private readonly forced: number | null;
  readonly events: EventDirector;
  private lastMode: SpawnMode = 'none';

  constructor(private readonly scene: THREE.Scene) {
    const q = new URLSearchParams(location.search).get('villain');
    const n = q ? Number(q) : NaN;
    this.forced = VILLAIN_BY_ID.has(n) ? n : null;
    // ?villain=N shows just that villain: no special events either
    this.events = new EventDirector(this, this.forced === null);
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
    this.events.reset();
    this.lastMode = 'none';
  }

  /** First active villain's warning banner text, if any. */
  get warningText(): string | null {
    // villain warnings (e.g. an overtaking peloton) beat the event's progress banner
    for (const v of this.active) {
      if (v.knocked) continue;
      const w = v.warning();
      if (w) return w;
    }
    return this.events.banner;
  }

  update(dt: number, ctx: Ctx, distance: number) {
    this.events.update(ctx, distance);
    const mode = this.events.mode;
    // an event just let go of the road: bring the next villain in right away, not after the stretched gap
    if (mode === 'none' && this.lastMode !== 'none') {
      this.nextAt = Math.min(this.nextAt, distance + 6 + Math.random() * 6);
    }
    this.lastMode = mode;

    if (this.forced === null) {
      for (const d of VILLAINS) {
        if (!this.unlocked.has(d.id) && distance >= d.unlock) {
          this.unlocked.add(d.id);
          // introduce the newcomer right away, unless that would be unfair right now (or it's night)
          if (mode === 'none' && !this.events.night && this.fair()(d)) {
            this.spawn(d.id, ctx);
            this.nextAt = distance + this.gap(distance, d);
          }
        }
      }
    }

    if (mode === 'off') {
      this.nextAt = Math.max(this.nextAt, distance + 20); // resume shortly after the event
    } else if (distance >= this.nextAt) {
      const id = this.forced ?? this.choose(distance);
      if (id !== null) this.spawn(id, ctx);
      this.nextAt = distance + this.gap(distance, id === null ? undefined : VILLAIN_BY_ID.get(id));
    }

    for (let i = this.active.length - 1; i >= 0; i--) {
      const v = this.active[i];
      v.update(dt, ctx);
      // gone behind the camera, or (overtakers) gone far ahead
      if (v.isGone(DESPAWN_Z, SPAWN_Z - 40)) {
        v.end();
        this.pools.get(v.id)!.push(v);
        this.active.splice(i, 1);
      }
    }

    // wrong-way cars (event 1) send any regular villain in their way flying
    for (const car of this.active) {
      if (car.id !== WRONG_WAY_CAR || car.knocked) continue;
      for (const v of this.active) {
        if (v.id >= 100 || v.knocked || !overlaps(car, v)) continue;
        v.knockOut(v.x >= car.x ? 1 : -1);
        ctx.audio.bonk();
      }
    }
  }

  /** Meters of player travel between spawns: shrinks with distance. */
  private gap(distance: number, last?: VillainDef) {
    const d = Math.min(1, distance / 3200);
    let g = (34 - 18 * d) * (0.85 + Math.random() * 0.4);
    // events keep the regular traffic thin
    if (this.events.mode === 'reduce') g *= 2;
    // harmless distractions (pigeons) are followed closely by a real threat
    return last?.followUp ? g * 0.35 : g;
  }

  /** Fairness filter for what may spawn given what's on the road now. */
  private fair(): (d: VillainDef) => boolean {
    const ahead = this.active.filter((v) => v.z < -8);
    const wideAhead = ahead.some((v) => VILLAIN_BY_ID.get(v.id)!.wide);
    const fastAhead = ahead.some((v) => VILLAIN_BY_ID.get(v.id)!.fast);
    // an overtaker only matters until it has passed the player (its warning is on until then)
    const behindNow = this.active.some((v) => VILLAIN_BY_ID.get(v.id)!.behind && v.warning() !== null);
    // Fairness: never stack a road-blocker with fast oncoming traffic that could close the gap,
    // and never let an overtaking peloton close the one gap a road-blocker leaves.
    const reduce = this.events.mode === 'reduce';
    // only one blinding headlight at a time
    const glareOn = this.active.some((v) => v.id === 202);
    return (d) => {
      if (d.id === 202 && glareOn) return false;
      // during an event only the simple stuff keeps coming
      if (reduce && (d.wide || d.fast || d.behind)) return false;
      if (d.wide && (wideAhead || fastAhead || behindNow)) return false;
      if (d.fast && wideAhead) return false;
      if (d.behind && (wideAhead || behindNow)) return false;
      return true;
    };
  }

  /** Weight of  at this distance: the late game leans on the hard-to-dodge villains. */
  private weightAt(d: VillainDef, distance: number) {
    const k = Math.min(1, Math.max(0, (distance - 1000) / 5000));
    if (d.hard) return d.weight * (1 + 1.5 * k);
    if (d.id === 1 || d.id === 5) return d.weight * (1 - 0.6 * k);
    return d.weight;
  }

  private choose(distance: number): number | null {
    const fair = this.fair();
    // at night (event 7) only the night villains come out
    const night = this.events.night;
    const options = night ? NIGHT_VILLAINS.filter(fair) : VILLAINS.filter((d) => this.unlocked.has(d.id) && fair(d));
    if (options.length === 0) return null;
    const w = options.map((d) => (night ? d.weight : this.weightAt(d, distance)));
    const total = w.reduce((s, x) => s + x, 0);
    let r = Math.random() * total;
    for (const [i, d] of options.entries()) {
      r -= w[i];
      if (r <= 0) return d.id;
    }
    return options[options.length - 1].id;
  }

  /** Spawns an event actor (not from the random table). */
  spawnExtra(id: number, ctx: Ctx): Villain {
    return this.spawn(id, ctx);
  }

  private spawn(id: number, ctx: Ctx): Villain {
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
    return v;
  }
}
