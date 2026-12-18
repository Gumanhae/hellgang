import { SPAWN_Z } from './config';
import type { Ctx, Villain } from './villains/base';
import type { GranfondoRider, MarathonRunner, PelotonCrash, StrayDog } from './villains/events';
import type { Jatobai } from './villains/riders';
import { VILLAIN_BY_ID } from './villains';

/** How the regular spawner behaves while an event runs. */
export type SpawnMode = 'none' | 'reduce' | 'off';

export interface EventHost {
  readonly active: Villain[];
  spawnExtra(id: number, ctx: Ctx): Villain;
}

export const EVENT_NAMES: Record<number, string> = {
  1: '역주행 차량',
  2: '마라톤 대회',
  3: '들개 추격',
  4: '펠로톤 사고',
  5: '한강 그란폰도',
  6: '자토바이 동호회',
  7: '밤',
};
const EVENT_IDS = [1, 2, 3, 4, 5, 6, 7];
/** Event → its actor villain id. */
const ACTOR: Record<number, number> = { 1: 101, 2: 102, 3: 103, 4: 104, 5: 105 };
const PELOTON = 11;
/** Event 7: night lasts this far, with its banner shown for the first stretch. */
const NIGHT_LEN = 1000;
const NIGHT_BANNER = 150;
const JATOBAI = 10;
/** Event 6: e-motos from one edge to the centre, one by one, then the same from the other edge. */
const CLUB_LINE = [2.2, 1.65, 1.1, 0.55, 0];
const CLUB_EVERY = 0.6; // s between riders
const CLUB_SET_GAP = 1.8; // extra s between the two sets: time to switch sides

const FIRST = 1000; // m of the first event
const EVERY = 1000; // m between events
const COURSE_LEN = 500;
/** Event 1: wrong-way vehicles in a row, each on a random side, this far apart (s) so there's time to switch sides. */
const CARS = 4;
const CAR_EVERY = 2.2; // marathon / granfondo length
const LANES = [-2.4, -1.2, 0, 1.2, 2.4];

/** Mass-participation events: their own traffic only, in waves. */
interface Course {
  actor: number;
  banner: string;
  /** m of player travel between waves. */
  every: [number, number];
  /** Most lanes one wave may take. */
  maxBlocked: number;
}
const COURSES: Record<number, Course> = {
  2: { actor: 102, banner: '🏃 마라톤 대회 진행 중!', every: [8, 12], maxBlocked: 3 },
  5: { actor: 105, banner: '🚴 한강 그란폰도 진행 중!', every: [12, 16], maxBlocked: 2 },
};

/** Opens a special event at 1000m, then every 1000m (never the same one twice in a row). */
export class EventDirector {
  mode: SpawnMode = 'none';
  /** Banner text owned by the event itself (actors' own warnings take priority over it). */
  banner: string | null = null;
  private current = 0;
  /** Event picked for the current mark, kept while it waits for a clear road. */
  private pending = 0;
  private last = 0;
  private nextAt = FIRST;
  private actor: Villain | null = null;
  private carsLeft = 0;
  private nextCarT = 0;
  /** Event 6: [x, launch time] of the riders still to come. */
  private club: [number, number][] = [];
  /** Event 7: m where night started. */
  private nightStart = 0;
  /** Events seen this run: unseen ones come first. */
  private readonly seen = new Set<number>();
  private courseEnd = 0;
  private nextWave = 0;
  private nextOvertake = 0;
  private openPrev = LANES.map(() => true);
  private readonly forced: number | null;

  constructor(
    private readonly host: EventHost,
    private readonly enabled: boolean,
  ) {
    const n = Number(new URLSearchParams(location.search).get('event'));
    this.forced = EVENT_IDS.includes(n) ? n : null;
  }

  get running() {
    return this.current;
  }

  /** Night (event 7): darkness, headlights, and only night villains. */
  get night() {
    return this.current === 7;
  }

  reset() {
    this.current = 0;
    this.carsLeft = 0;
    this.club = [];
    this.seen.clear();
    this.pending = 0;
    this.last = 0;
    this.nextAt = this.forced ? 60 : FIRST;
    this.actor = null;
    this.mode = 'none';
    this.banner = null;
  }

  update(ctx: Ctx, distance: number) {
    if (!this.enabled) return;
    if (this.current === 0) {
      if (distance >= this.nextAt) {
        // pick once per mark; if the road isn't clear for it yet, the same event waits
        if (!this.pending) this.pending = this.forced ?? this.pick();
        if (this.start(this.pending, ctx, distance)) {
          this.pending = 0;
          this.nextAt += EVERY;
        }
      }
      return;
    }
    const course = COURSES[this.current];
    if (course) this.course(course, ctx, distance);
    else if (this.current === 7) {
      this.banner = distance - this.nightStart < NIGHT_BANNER ? '🌙 밤이 되었습니다! 야간 빌런 주의' : null;
      // straight on to the next event at dawn: night ends on the next mark
      if (distance - this.nightStart >= NIGHT_LEN) this.finish(distance, false);
    } else if (this.current === 1 && this.carsLeft > 0) {
      // the next vehicle of the convoy (the latest one becomes the actor the event waits on)
      if (ctx.time >= this.nextCarT) {
        this.actor = this.host.spawnExtra(ACTOR[1], ctx);
        this.carsLeft--;
        this.nextCarT = ctx.time + CAR_EVERY;
      }
    } else if (this.current === 6 && this.club.length > 0) {
      if (ctx.time >= this.club[0][1]) {
        const v = this.host.spawnExtra(JATOBAI, ctx) as Jatobai;
        v.line(this.club.shift()![0]);
        this.actor = v;
      }
    } else if (this.actor && !this.actor.active) this.finish(distance);
    else if (this.mode !== 'none' && this.released()) this.mode = 'none';
  }

  /**
   * The event is winding down: regular villains may resume now. They spawn far up the road, so starting
   * them before the event fully ends makes them arrive right behind its last scene instead of after a lull.
   * (The next event still waits for this one to finish.)
   */
  private released(): boolean {
    const a = this.actor;
    if (!a) return false;
    if (this.current === 1) return this.carsLeft === 0 && a.z > -60; // the last car is well on its way; new traffic spawns far behind it
    if (this.current === 3) return (a as StrayDog).timeLeft <= 3;
    if (this.current === 4) return (a as PelotonCrash).crashed; // the wreck lies ~70m ahead; new traffic comes after it
    return false;
  }

  private pick() {
    // every event once first (in random order), then any — never the same twice in a row
    const fresh = EVENT_IDS.filter((e) => e !== this.last && !this.seen.has(e));
    const options = fresh.length ? fresh : EVENT_IDS.filter((e) => e !== this.last);
    return options[Math.floor(Math.random() * options.length)];
  }

  /** Starts event `id`, or returns false to retry next frame (road not clear for it yet). */
  private start(id: number, ctx: Ctx, distance: number): boolean {
    const ahead = this.host.active.filter((v) => v.z < -8);
    const wideAhead = ahead.some((v) => VILLAIN_BY_ID.get(v.id)?.wide);
    const fastAhead = ahead.some((v) => VILLAIN_BY_ID.get(v.id)?.fast);
    const behindNow = this.host.active.some((v) => VILLAIN_BY_ID.get(v.id)?.behind && v.warning() !== null);
    if ((id === 1 || id === 6) && (wideAhead || fastAhead)) return false;
    if (id === 4 && (wideAhead || behindNow)) return false;

    this.current = id;
    this.seen.add(id);
    this.banner = null;
    if (id === 7) {
      // the regular rhythm goes on; the spawner just draws from the night table
      this.mode = 'none';
      this.actor = null;
      this.nightStart = distance;
    } else if (id === 6) {
      // regular traffic keeps coming (the spawner's fairness rules keep road-blockers away from the club)
      this.mode = 'none';
      this.banner = '🛵 자토바이 동호회 출현!';
      const s = Math.random() < 0.5 ? -1 : 1;
      const t0 = ctx.time;
      this.club = [
        ...CLUB_LINE.map((x, i): [number, number] => [x * s, t0 + i * CLUB_EVERY]),
        ...CLUB_LINE.map((x, i): [number, number] => [-x * s, t0 + (CLUB_LINE.length + i) * CLUB_EVERY + CLUB_SET_GAP]),
      ];
      this.actor = null;
    } else if (COURSES[id]) {
      // the course takes over the bike road: no regular villains for its whole length
      this.mode = 'off';
      this.courseEnd = distance + COURSE_LEN;
      this.nextWave = distance;
      this.nextOvertake = distance + 150 + Math.random() * 50;
      this.openPrev = LANES.map(() => true);
      this.actor = null;
      ctx.audio.whistle();
    } else {
      this.mode = 'reduce';
      this.actor = this.host.spawnExtra(ACTOR[id], ctx);
      if (id === 1) {
        this.carsLeft = CARS - 1;
        this.nextCarT = ctx.time + CAR_EVERY;
      }
    }
    return true;
  }

  private course(c: Course, ctx: Ctx, distance: number) {
    if (distance < this.courseEnd) {
      this.banner = `${c.banner} 남은 거리 ${Math.ceil(this.courseEnd - distance)}m`;
      if (distance >= this.nextWave) {
        this.wave(c, ctx);
        this.nextWave = distance + c.every[0] + Math.random() * (c.every[1] - c.every[0]);
      }
      // granfondo: now and then a fast group comes through from behind
      if (this.current === 5 && distance >= this.nextOvertake && !this.overtaker()) {
        this.host.spawnExtra(PELOTON, ctx);
        this.nextOvertake = distance + 150 + Math.random() * 50;
      }
      return;
    }
    this.banner = null;
    // course closed: regular villains follow right behind the last wave
    this.mode = 'none';
    // the event itself ends once the last participants (and an overtaker still coming past) have cleared
    if (!this.overtaker() && !this.host.active.some((v) => v.id === c.actor)) this.finish(distance);
  }

  /** The overtaking group while it is still coming past the player. */
  private overtaker(): Villain | undefined {
    return this.host.active.find((v) => v.id === PELOTON && v.warning() !== null);
  }

  /** Up to `maxBlocked` participants in distinct lanes, always keeping a lane open that was open in the last wave too. */
  private wave(c: Course, ctx: Ctx) {
    const all = LANES.map((_, i) => i);
    // stay out of the overtaking group's side while it comes through
    const p = this.overtaker();
    const usable = p ? all.filter((i) => Math.sign(LANES[i]) !== Math.sign(p.x)) : all;
    const keep = all.filter((i) => this.openPrev[i]);
    const safe = keep[Math.floor(Math.random() * keep.length)];
    const candidates = usable.filter((i) => i !== safe);
    const n = Math.min(candidates.length, 1 + Math.floor(Math.random() * c.maxBlocked));
    const blocked = new Set<number>();
    while (blocked.size < n) blocked.add(candidates[Math.floor(Math.random() * candidates.length)]);
    this.openPrev = LANES.map((_, i) => !blocked.has(i));
    for (const i of blocked) {
      const r = this.host.spawnExtra(c.actor, ctx) as MarathonRunner | GranfondoRider;
      r.place(LANES[i] + (Math.random() - 0.5) * 0.3, SPAWN_Z + (Math.random() - 0.5) * 1.5);
    }
  }

  private finish(distance: number, breather = true) {
    this.last = this.current;
    this.current = 0;
    this.actor = null;
    this.mode = 'none';
    this.banner = null;
    // a long event can run past the next mark: leave a breather before the next one
    if (breather && this.nextAt < distance + 300) this.nextAt = distance + 300;
  }
}
