import type { Villain } from './base';
import { CutInRunner, EarbudWanderer, FlyingKicker, LeashWalker, Photographer, Pigeons, RunningCrew, WaterDeer } from './pedestrians';
import { GranfondoRider, MarathonRunner, PelotonCrash, StrayDog, WrongWayCar } from './events';
import { DarkEarbud, DarkFixie, DarkRunningCrew, DarkWrongWay, GlareRider, LitPeloton, TaillightRider } from './night';
import { BrakeChecker, DrunkRider, FamilyBike, Fixie, Jatobai, KickboardDuo, LongPeloton, Peloton, WrongWay } from './riders';

export interface VillainDef {
  id: number;
  name: string;
  /** Distance (m) at which this villain starts appearing. */
  unlock: number;
  weight: number;
  /** Blocks most of the road width (crew, leash). */
  wide?: boolean;
  /** Very fast oncoming traffic. */
  fast?: boolean;
  /** Overtakes from behind the player. */
  behind?: boolean;
  /** Harmless distraction: the next spawn follows right after it. */
  followUp?: boolean;
  /** Hard to dodge: shows up more and more often the further the run goes. */
  hard?: boolean;
  make: () => Villain;
}

export const VILLAINS: VillainDef[] = [
  { id: 1, name: '인생샷 찍는 보행자', unlock: 0, weight: 0.5, make: () => new Photographer() },
  { id: 5, name: '역주행 자전거', unlock: 0, weight: 1.1, make: () => new WrongWay() },
  { id: 2, name: '병렬 러닝크루', unlock: 220, weight: 0.9, wide: true, make: () => new RunningCrew() },
  { id: 3, name: '이어폰 빌런', unlock: 450, weight: 1, make: () => new EarbudWanderer() },
  { id: 4, name: '지그재그 픽시', unlock: 700, weight: 1, hard: true, fast: true, make: () => new Fixie() },
  { id: 14, name: '비둘기 떼', unlock: 900, weight: 0.6, followUp: true, make: () => new Pigeons() },
  { id: 6, name: '음주 자전거', unlock: 1000, weight: 1, make: () => new DrunkRider() },
  { id: 13, name: '급정거 자전거', unlock: 1200, weight: 0.9, hard: true, make: () => new BrakeChecker() },
  { id: 7, name: '갑툭튀 러너', unlock: 1350, weight: 0.9, hard: true, make: () => new CutInRunner() },
  { id: 15, name: '4인승 자전거', unlock: 1500, weight: 0.8, wide: true, make: () => new FamilyBike() },
  { id: 8, name: '목줄 빌런', unlock: 1700, weight: 0.8, wide: true, make: () => new LeashWalker() },
  { id: 12, name: '2인 탑승 킥보드', unlock: 1900, weight: 0.9, make: () => new KickboardDuo() },
  { id: 9, name: '날라차기 빌런', unlock: 2100, weight: 0.5, hard: true, make: () => new FlyingKicker() },
  { id: 16, name: '고라니', unlock: 2400, weight: 0.45, hard: true, make: () => new WaterDeer() },
  { id: 10, name: '자토바이', unlock: 2600, weight: 0.7, hard: true, fast: true, make: () => new Jatobai() },
  { id: 11, name: '펠로톤', unlock: 3000, weight: 0.6, hard: true, behind: true, make: () => new Peloton() },
  { id: 17, name: '펠로톤 대열', unlock: 3300, weight: 0.6, wide: true, make: () => new LongPeloton() },
];

/** Special-event actors: never picked at random, the EventDirector spawns them. */
export const EVENT_VILLAINS: VillainDef[] = [
  { id: 101, name: '역주행 차량', unlock: Infinity, weight: 0, wide: true, make: () => new WrongWayCar() },
  { id: 102, name: '마라톤 참가자', unlock: Infinity, weight: 0, make: () => new MarathonRunner() },
  { id: 103, name: '들개', unlock: Infinity, weight: 0, make: () => new StrayDog() },
  { id: 104, name: '펠로톤 사고', unlock: Infinity, weight: 0, behind: true, make: () => new PelotonCrash() },
  { id: 105, name: '그란폰도 참가자', unlock: Infinity, weight: 0, make: () => new GranfondoRider() },
];

/** Night villains: the random table while the night event (7) runs. */
export const NIGHT_VILLAINS: VillainDef[] = [
  { id: 201, name: '무등화 자전거', unlock: 0, weight: 1.1, make: () => new DarkWrongWay() },
  { id: 202, name: '눈뽕 자전거', unlock: 0, weight: 0.8, fast: true, make: () => new GlareRider() },
  { id: 203, name: '야간 러닝크루', unlock: 0, weight: 0.8, wide: true, make: () => new DarkRunningCrew() },
  { id: 206, name: '야간 이어폰 러너', unlock: 0, weight: 0.9, make: () => new DarkEarbud() },
  { id: 204, name: '야간 펠로톤', unlock: 0, weight: 0.6, behind: true, make: () => new LitPeloton() },
  { id: 205, name: '후미등 빌런', unlock: 0, weight: 0.7, make: () => new TaillightRider() },
  { id: 207, name: '야간 픽시', unlock: 0, weight: 0.8, fast: true, make: () => new DarkFixie() },
];

export const VILLAIN_BY_ID = new Map([...VILLAINS, ...EVENT_VILLAINS, ...NIGHT_VILLAINS].map((v) => [v.id, v]));
