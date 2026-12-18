import * as THREE from 'three';
import { DESPAWN_Z, PLAYER_HALF_D, PLAYER_HALF_W, SPAWN_Z } from './config';
import { makeBanana, makeGel, makeHelmet, makeTTBar } from './models/props';
import type { Villain } from './villains/base';

/** 1 power gel / banana, 2 helmet, 3 TT bar. */
export type ItemKind = 1 | 2 | 3;
const KINDS: ItemKind[] = [1, 2, 3];
const COLOR: Record<ItemKind, number> = { 1: 0xffe066, 2: 0xff8fa3, 3: 0xb197fc };

export const ITEM_LABEL: Record<ItemKind, string> = {
  1: '⚡ 파워 부스트! 10초 무적',
  2: '⛑️ 헬멧 추가!',
  3: '🚴 TT바 장착! 속도 +20km/h',
};

const EVERY = 2500; // m between items
const PICK_HW = 0.45; // item half-width for pickup
const ARROW_Y = 1.7; // tip of the marker arrow above the road

/** TT bars shown big and tilted so they read as an item. */
function makeItemTT(): THREE.Group {
  const g = new THREE.Group();
  const bars = makeTTBar();
  bars.scale.setScalar(1.9);
  bars.rotation.x = 0.5;
  bars.position.z = 0.35;
  g.add(bars);
  return g;
}

/** A bright down-pointing arrow with a dark outline, floating above an item. Origin at the tip. */
function makeArrow(color: number): THREE.Group {
  const g = new THREE.Group();
  const fill = new THREE.MeshBasicMaterial({ color });
  const edge = new THREE.MeshBasicMaterial({ color: 0x2b2d42, side: THREE.BackSide });
  const head = new THREE.ConeGeometry(0.32, 0.45, 4);
  const shaft = new THREE.BoxGeometry(0.2, 0.38, 0.2);
  for (const [mat, s] of [[fill, 1], [edge, 1.22]] as const) {
    const h = new THREE.Mesh(head, mat);
    h.rotation.x = Math.PI;
    h.position.y = 0.225;
    h.scale.setScalar(s);
    const b = new THREE.Mesh(shaft, mat);
    b.position.y = 0.62;
    b.scale.setScalar(s);
    g.add(h, b);
  }
  return g;
}

interface Item {
  kind: ItemKind;
  root: THREE.Group;
  model: THREE.Group;
  arrow: THREE.Group;
  x: number;
  z: number;
  prevZ: number;
  active: boolean;
}

/** Drops one helpful item on the road every 2500m. */
export class ItemSpawner {
  private readonly items: Item[] = [];
  private nextAt = EVERY;
  private readonly forced: ItemKind | null;
  private t = 0;
  /** The player already has TT bars: don't offer another set. */
  ttEquipped = false;

  constructor(private readonly scene: THREE.Scene) {
    const n = Number(new URLSearchParams(location.search).get('item'));
    this.forced = KINDS.includes(n as ItemKind) ? (n as ItemKind) : null;
  }

  reset() {
    this.nextAt = this.forced ? 100 : EVERY;
    for (const it of this.items) this.hide(it);
  }

  /** Moves items with the road; returns the kind picked up this frame, if any. */
  update(dt: number, speed: number, distance: number, playerX: number, villains: readonly Villain[]): ItemKind | null {
    this.t += dt;
    if (distance >= this.nextAt) {
      const kinds = KINDS.filter((k) => !(k === 3 && this.ttEquipped));
      const kind = this.forced ?? kinds[Math.floor(Math.random() * kinds.length)];
      if (!(kind === 3 && this.ttEquipped)) this.spawn(kind, villains);
      this.nextAt += this.forced ? 500 : EVERY;
    }
    let picked: ItemKind | null = null;
    for (const it of this.items) {
      if (!it.active) continue;
      it.prevZ = it.z;
      it.z += speed * dt;
      it.root.position.z = it.z;
      it.model.position.y = 0.9 + Math.sin(this.t * 3) * 0.12;
      it.model.rotation.y += dt * 2.2;
      // marker arrow: bounces, spins, and grows with distance so it reads from the horizon
      it.arrow.position.y = ARROW_Y + Math.abs(Math.sin(this.t * 6)) * 0.3;
      it.arrow.rotation.y += dt * 1.5;
      it.arrow.scale.setScalar(1 + Math.max(0, -it.z) / 45);
      // swept pickup test against the player at z = 0
      const z0 = Math.min(it.prevZ, it.z);
      const z1 = Math.max(it.prevZ, it.z);
      const touching = Math.abs(it.x - playerX) < PICK_HW + PLAYER_HALF_W && z0 - 0.3 < PLAYER_HALF_D && z1 + 0.3 > -PLAYER_HALF_D;
      if (touching && picked === null) {
        picked = it.kind;
        this.hide(it);
      } else if (it.z > DESPAWN_Z) {
        this.hide(it);
      }
    }
    return picked;
  }

  private spawn(kind: ItemKind, villains: readonly Villain[]) {
    // a spot on the road that no villain near the spawn line covers
    const free = (x: number) =>
      !villains.some((v) =>
        v.boxes.some((b) => Math.abs(v.z + b.dz - SPAWN_Z) < b.hd + 6 && Math.abs(v.x + b.dx - x) < b.hw + 0.8),
      );
    const spots = [-2.2, -1.65, -1.1, -0.55, 0, 0.55, 1.1, 1.65, 2.2].filter(free);
    const x = spots.length ? spots[Math.floor(Math.random() * spots.length)] : (Math.random() - 0.5) * 4.4;

    let it = this.items.find((i) => !i.active && i.kind === kind);
    if (!it) {
      const root = new THREE.Group();
      const model = kind === 1 ? (Math.random() < 0.5 ? makeGel() : makeBanana()) : kind === 2 ? makeHelmet() : makeItemTT();
      // a glowing disc on the asphalt so the item reads from far away
      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(0.75, 24),
        new THREE.MeshBasicMaterial({ color: COLOR[kind], transparent: true, opacity: 0.55, depthWrite: false }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.03;
      const arrow = makeArrow(COLOR[kind]);
      root.add(glow, model, arrow);
      this.scene.add(root);
      it = { kind, root, model, arrow, x: 0, z: 0, prevZ: 0, active: false };
      this.items.push(it);
    }
    it.active = true;
    it.x = x;
    it.z = it.prevZ = SPAWN_Z;
    it.root.position.set(x, 0, SPAWN_Z);
    it.root.visible = true;
  }

  private hide(it: Item) {
    it.active = false;
    it.root.visible = false;
  }
}
