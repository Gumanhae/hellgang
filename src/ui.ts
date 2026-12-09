import { BEST_KEY, KMH } from './config';
import type { DeathInfo } from './villains/base';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class UI {
  private readonly hud = $('hud');
  private readonly hudDist = $('hud-distance');
  private readonly hudSpeed = $('hud-speed');
  private readonly hudBest = $('hud-best');
  private readonly title = $('title');
  private readonly over = $('gameover');
  private readonly warning = $('warning');
  private readonly muteBtn = $<HTMLButtonElement>('mute');
  private readonly hudLives = $('hud-lives');
  private readonly hudBoost = $('hud-boost');
  private lastDist = -1;

  best = Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;

  constructor(handlers: { onStart: () => void; onMute: () => boolean }, muted: boolean) {
    $('start-btn').addEventListener('click', handlers.onStart);
    $('retry-btn').addEventListener('click', handlers.onStart);
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setMuted(handlers.onMute());
      this.muteBtn.blur();
    });
    this.setMuted(muted);
    this.showBest();
  }

  private setMuted(m: boolean) {
    this.muteBtn.textContent = m ? '🔇' : '🔊';
  }

  private showBest() {
    const b = Math.floor(this.best).toLocaleString();
    $('title-best').textContent = b;
    $('go-best').textContent = b;
    this.hudBest.textContent = b;
  }

  showPlaying() {
    this.title.classList.add('hidden');
    this.over.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.lastDist = -1;
  }

  updateHud(distance: number, speed: number) {
    const d = Math.floor(distance);
    if (d !== this.lastDist) {
      this.lastDist = d;
      this.hudDist.textContent = d.toLocaleString();
      this.hudSpeed.textContent = `${Math.round(speed * KMH)} km/h`;
    }
  }

  /** Lives (⛑️ = helmets worn + bare head) and boost seconds. */
  setStatus(lives: number, boost: number) {
    this.hudLives.textContent = `⛑️×${lives}`;
    this.hudBoost.textContent = `⚡${Math.ceil(boost)}초`;
    this.hudBoost.classList.toggle('hidden', boost <= 0);
  }

  /** Shows the blinking warning banner with `text`, or hides it for null. */
  setWarning(text: string | null) {
    if (text !== null && this.warning.textContent !== text) this.warning.textContent = text;
    this.warning.classList.toggle('hidden', text === null);
  }

  /** Returns true if it's a new record. */
  showGameOver(distance: number, info: DeathInfo): boolean {
    const record = distance > this.best;
    if (record) {
      this.best = distance;
      localStorage.setItem(BEST_KEY, String(Math.floor(distance)));
    }
    this.showBest();
    $('go-emoji').textContent = info.emoji;
    $('go-title').textContent = info.title;
    $('go-reason').textContent = info.reason;
    $('go-distance').textContent = Math.floor(distance).toLocaleString();
    $('go-record').classList.toggle('hidden', !record);
    this.setWarning(null);
    this.over.classList.remove('hidden');
    return record;
  }
}
