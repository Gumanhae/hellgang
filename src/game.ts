import { audio } from './audio';
import { KMH, MAX_SPEED, PLAYER_HALF_D, PLAYER_HALF_W, SPEED_RAMP, START_SPEED } from './config';
import { Input } from './input';
import { ITEM_LABEL, ItemSpawner, type ItemKind } from './items';
import { Player } from './player';
import { Stage } from './scene';
import { Spawner } from './spawner';
import { UI } from './ui';
import type { Ctx, Glare, Villain } from './villains/base';
import { Wind } from './wind';
import { World } from './world';

const START_LIVES = 2; // bare head + one helmet
const INVULN_SECS = 2;
const BOOST_SECS = 10;
/** TT bars (item 3): +20 km/h on top of whatever speed, even past the usual top speed. */
const TT_BONUS = 20 / KMH;

type State = 'title' | 'playing' | 'dying' | 'over';

export class Game {
  private readonly stage: Stage;
  private readonly world: World;
  private readonly wind: Wind;
  private readonly player: Player;
  private readonly input: Input;
  private readonly spawner: Spawner;
  private readonly ui: UI;
  private state: State = 'title';
  private distance = 0;
  private speed = START_SPEED;
  private time = 0;
  private dyingT = 0;
  private killer: Villain | null = null;
  private last = performance.now();
  private readonly ctx: Ctx;
  private readonly items: ItemSpawner;
  /** Lives: the bare head plus one per helmet worn. */
  private lives = START_LIVES;
  /** Power boost (gel / banana): seconds left, and a 0..1 blend toward max speed that eases out after. */
  private boostT = 0;
  private boostMix = 0;
  /** Wearing TT bars: faster, and they take the next hit instead of a helmet. */
  private tt = false;
  /** 0 = day … 1 = night, easing toward the night event's state over a few seconds. */
  private nightK = 0;
  /** Short banner message (item picked up, helmet lost). */
  private flashText = '';
  private flashT = 0;

  constructor(container: HTMLElement) {
    this.stage = new Stage(container);
    this.world = new World(this.stage.scene);
    this.wind = new Wind(this.stage.scene);
    this.player = new Player(this.stage.scene);
    this.input = new Input(container);
    this.spawner = new Spawner(this.stage.scene);
    this.items = new ItemSpawner(this.stage.scene);
    this.ui = new UI(
      {
        onStart: () => this.start(),
        onMute: () => audio.toggleMute(),
      },
      audio.muted,
    );
    this.ctx = { speed: this.speed, playerX: 0, time: 0, audio };

    this.input.onAction = () => this.action();

    this.spawner.reset();
    requestAnimationFrame((t) => this.frame(t));

    // debug helpers: ?autostart, ?god (no collisions), ?villain=N (only that villain)
    const q = new URLSearchParams(location.search);
    this.god = q.has('god');
    if (q.has('autostart')) this.start();
    // ?warp=S fast-forwards S seconds of simulation (handy for screenshots)
    const warp = Number(q.get('warp') ?? 0);
    for (let i = 0; i < warp * 60; i++) this.step(1 / 60);
  }

  private readonly god: boolean;

  /** Space / tap action: ring the bell (or start a run). */
  private action() {
    if (this.state === 'playing') audio.bell();
    else if (this.state === 'title' || this.state === 'over') this.start();
  }

  private flash(text: string, secs = 1.2) {
    this.flashText = text;
    this.flashT = secs;
  }

  private pickUp(kind: ItemKind) {
    audio.pickup();
    this.flash(ITEM_LABEL[kind]);
    if (kind === 1) {
      this.boostT = BOOST_SECS;
    } else if (kind === 2) {
      this.lives++;
      this.player.setHelmets(this.lives - 1);
    } else {
      this.setTT(true);
    }
  }

  private setTT(on: boolean) {
    this.tt = on;
    this.items.ttEquipped = on;
    this.player.setTT(on);
  }

  /** A hit with TT bars on: they come off, the helmets stay. */
  private loseTT() {
    this.setTT(false);
    this.player.loseTT();
    this.player.invulnT = INVULN_SECS;
    this.stage.addShake(0.5);
    audio.bonk();
    this.flash('🔧 TT바가 떨어졌다!', 1);
  }

  /** A hit while wearing a helmet: it pops off and the rider blinks for a moment. */
  private hurt() {
    this.lives--;
    this.player.loseHelmet();
    this.player.invulnT = INVULN_SECS;
    this.stage.addShake(0.5);
    audio.bonk();
    this.flash('⛑️ 헬멧이 벗겨졌다!', 1);
  }

  private start() {
    if (this.state === 'playing' || this.state === 'dying') return;
    audio.unlock();
    audio.startMusic();
    this.state = 'playing';
    this.distance = 0;
    this.speed = START_SPEED;
    this.killer = null;
    this.player.reset();
    this.lives = START_LIVES;
    this.player.setHelmets(this.lives - 1);
    this.boostT = 0;
    this.boostMix = 0;
    this.flashT = 0;
    this.items.reset();
    this.setTT(false);
    this.nightK = 0;
    this.input.reset();
    this.input.enabled = true;
    this.spawner.reset();
    this.ui.showPlaying();
  }

  private die(v: Villain) {
    this.state = 'dying';
    this.dyingT = 0;
    this.killer = v;
    this.input.enabled = false;
    this.player.crash(v.x);
    this.stage.addShake(0.9);
    audio.stopMusic();
    audio.crash();
    this.ui.setWarning(null);
    this.boostT = 0;
    this.items.ttEquipped = false;
  }

  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const realDt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(realDt);
    this.stage.render();
  }

  private step(realDt: number) {
    // slow-motion while crashing
    let dt = realDt;
    if (this.state === 'dying') {
      this.dyingT += realDt;
      dt = realDt * (this.dyingT < 0.9 ? 0.2 : 0.05);
      if (this.dyingT > 1.3) {
        this.state = 'over';
        this.ui.showGameOver(this.distance, this.killer!.death());
        audio.gameOverJingle();
      }
    }

    // the title screen idles along slowly behind the card
    const worldSpeed = this.state === 'playing' || this.state === 'dying' ? this.speed : this.state === 'title' ? 7 : 0;
    this.time += dt;

    if (this.state === 'playing') {
      this.distance += this.speed * dt;
      const k = Math.min(1, this.distance / SPEED_RAMP);
      const ramp = START_SPEED + (MAX_SPEED - START_SPEED) * Math.sqrt(k);
      // power boost: flat out while it lasts, then ease back to the ramp over a second
      if (this.boostT > 0) {
        this.boostT = Math.max(0, this.boostT - dt);
        this.boostMix = 1;
      } else this.boostMix = Math.max(0, this.boostMix - dt);
      this.speed = ramp + (MAX_SPEED - ramp) * this.boostMix + (this.tt ? TT_BONUS : 0);
      this.input.update(dt);
    }

    this.ctx.speed = worldSpeed;
    this.ctx.playerX = this.player.x;
    this.ctx.time = this.time;

    this.world.update(dt, worldSpeed);
    // dusk / dawn
    const nightTarget = this.state !== 'title' && this.spawner.events.night ? 1 : 0;
    this.nightK += Math.max(-dt / 3, Math.min(dt / 3, nightTarget - this.nightK));
    this.stage.setNight(this.nightK);
    this.world.setNight(this.nightK);
    this.player.setNight(this.nightK);
    this.player.boostT = this.boostT;
    this.player.update(dt, this.input.targetX, worldSpeed);

    if (this.state === 'playing' || this.state === 'dying') {
      this.spawner.update(dt, this.ctx, this.distance);
    }

    if (this.state === 'playing') {
      const picked = this.items.update(dt, worldSpeed, this.distance, this.player.x, this.spawner.active);
      if (picked) this.pickUp(picked);
      for (const v of this.spawner.active) {
        if (this.god || v.knocked || !v.hits(this.player.x, PLAYER_HALF_W, PLAYER_HALF_D)) continue;
        if (this.boostT > 0) {
          // boosted: regular villains go flying, event obstacles are simply ridden through
          if (v.id < 100) {
            v.knockOut(v.x >= this.player.x ? 1 : -1);
            audio.bonk();
          }
          continue;
        }
        if (this.player.invulnT > 0) continue;
        if (this.tt) {
          this.loseTT();
          continue;
        }
        if (this.lives > 1) {
          this.hurt();
          continue;
        }
        this.die(v);
        break;
      }
      this.flashT = Math.max(0, this.flashT - dt);
      // hazard warnings first; item / helmet messages fill in otherwise
      this.ui.setWarning(this.spawner.warningText ?? (this.flashT > 0 ? this.flashText : null));
      this.ui.updateHud(this.distance, this.speed);
    }

    // blinding lights from night villains (the strongest one wins)
    let glare: Glare | null = null;
    if (this.state === 'playing') {
      for (const v of this.spawner.active) {
        const g = v.glare();
        if (g && (!glare || g.k > glare.k)) glare = g;
      }
    }
    // spread the glare from where the light is on screen
    let gx = 50;
    let gy = 50;
    if (glare?.at) {
      const p = glare.at.clone().project(this.stage.camera);
      if (p.z < 1) {
        gx = Math.min(95, Math.max(5, (p.x + 1) * 50));
        gy = Math.min(95, Math.max(5, (1 - p.y) * 50));
      }
    }
    this.ui.setGlare(glare?.color ?? 'white', glare?.k ?? 0, gx, gy);

    const ratio = Math.min(1.2, (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED));
    this.stage.follow(this.player.x, realDt, this.state === 'playing' ? ratio : 0);
    // speed lines past 50 km/h
    this.wind.update(dt, worldSpeed, this.state === 'playing' ? this.speed * KMH : 0, this.stage.camera.position.x);
  }
}
