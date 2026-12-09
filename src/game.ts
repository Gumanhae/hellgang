import { audio } from './audio';
import { KMH, MAX_SPEED, PLAYER_HALF_D, PLAYER_HALF_W, SPEED_RAMP, START_SPEED } from './config';
import { Input } from './input';
import { Player } from './player';
import { Stage } from './scene';
import { Spawner } from './spawner';
import { UI } from './ui';
import type { Ctx, Villain } from './villains/base';
import { Wind } from './wind';
import { World } from './world';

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

  constructor(container: HTMLElement) {
    this.stage = new Stage(container);
    this.world = new World(this.stage.scene);
    this.wind = new Wind(this.stage.scene);
    this.player = new Player(this.stage.scene);
    this.input = new Input(container);
    this.spawner = new Spawner(this.stage.scene);
    this.ui = new UI(
      {
        onStart: () => this.start(),
        onMute: () => audio.toggleMute(),
      },
      audio.muted,
    );
    this.ctx = { speed: this.speed, playerX: 0, time: 0, audio };

    this.input.onAction = () => {
      if (this.state === 'playing') audio.bell();
      else if (this.state === 'title' || this.state === 'over') this.start();
    };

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

  private start() {
    if (this.state === 'playing' || this.state === 'dying') return;
    audio.unlock();
    audio.startMusic();
    this.state = 'playing';
    this.distance = 0;
    this.speed = START_SPEED;
    this.killer = null;
    this.player.reset();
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
      this.speed = START_SPEED + (MAX_SPEED - START_SPEED) * Math.sqrt(k);
      this.input.update(dt);
    }

    this.ctx.speed = worldSpeed;
    this.ctx.playerX = this.player.x;
    this.ctx.time = this.time;

    this.world.update(dt, worldSpeed);
    this.player.update(dt, this.input.targetX, worldSpeed);

    if (this.state === 'playing' || this.state === 'dying') {
      this.spawner.update(dt, this.ctx, this.distance);
    }

    if (this.state === 'playing') {
      for (const v of this.spawner.active) {
        if (!this.god && v.hits(this.player.x, PLAYER_HALF_W, PLAYER_HALF_D)) {
          this.die(v);
          break;
        }
      }
      this.ui.setWarning(this.spawner.warningText);
      this.ui.updateHud(this.distance, this.speed);
    }

    const ratio = (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED);
    this.stage.follow(this.player.x, realDt, this.state === 'playing' ? ratio : 0);
    // speed lines past 50 km/h
    this.wind.update(dt, worldSpeed, this.state === 'playing' ? this.speed * KMH : 0, this.stage.camera.position.x);
  }
}
