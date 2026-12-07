import type { Villain } from './base';
import { CutInRunner, FlyingKicker, LeashWalker, Photographer, RunningCrew, SpeakerGuy } from './pedestrians';
import { Distracted, Fixie, Jatobai, WrongWay } from './riders';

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
  make: () => Villain;
}

export const VILLAINS: VillainDef[] = [
  { id: 1, name: '인생샷 찍는 보행자', unlock: 0, weight: 1.1, make: () => new Photographer() },
  { id: 5, name: '역주행 자전거', unlock: 0, weight: 1.1, make: () => new WrongWay() },
  { id: 2, name: '병렬 러닝크루', unlock: 220, weight: 0.9, wide: true, make: () => new RunningCrew() },
  { id: 3, name: '스피커·웃통 빌런', unlock: 450, weight: 1, make: () => new SpeakerGuy() },
  { id: 4, name: '브레이크 없는 픽시', unlock: 700, weight: 1, fast: true, make: () => new Fixie() },
  { id: 6, name: '폰·음주 자전거', unlock: 1000, weight: 1, make: () => new Distracted() },
  { id: 7, name: '갑툭튀 러너', unlock: 1350, weight: 0.9, make: () => new CutInRunner() },
  { id: 8, name: '목줄 빌런', unlock: 1700, weight: 0.8, wide: true, make: () => new LeashWalker() },
  { id: 9, name: '날라차기 빌런', unlock: 2100, weight: 0.8, make: () => new FlyingKicker() },
  { id: 10, name: '자토바이', unlock: 2600, weight: 0.7, fast: true, make: () => new Jatobai() },
];

export const VILLAIN_BY_ID = new Map(VILLAINS.map((v) => [v.id, v]));
