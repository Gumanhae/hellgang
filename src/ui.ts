import { BEST_KEY } from './config';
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
  private readonly toast = $('toast');
  private readonly muteBtn = $<HTMLButtonElement>('mute');
  private toastTimer: number | undefined;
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
      // game speed is exaggerated; show a bike-plausible number (≈24 → 66 km/h)
      this.hudSpeed.textContent = `${Math.round(speed * 2.2)} km/h`;
    }
  }

  setWarning(on: boolean) {
    this.warning.classList.toggle('hidden', !on);
  }

  showToast(html: string) {
    this.toast.innerHTML = html;
    this.toast.classList.remove('hidden');
    // restart the pop animation
    this.toast.style.animation = 'none';
    void this.toast.offsetWidth;
    this.toast.style.animation = '';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.add('hidden'), 2400);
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
    this.setWarning(false);
    this.toast.classList.add('hidden');
    this.over.classList.remove('hidden');
    return record;
  }
}
