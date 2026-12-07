import { PLAYER_LIMIT } from './config';

/** Merges keyboard, mouse drag and touch drag into a single target x on the road. */
export class Input {
  targetX = 0;
  private left = false;
  private right = false;
  private dragging = false;
  private dragStartClient = 0;
  private dragStartTarget = 0;
  onAction: (() => void) | null = null; // Space / Enter
  enabled = false;

  constructor(surface: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.left = true;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.right = true;
      else if (e.code === 'Space' || e.code === 'Enter') {
        if (!e.repeat) this.onAction?.();
        e.preventDefault();
        return;
      } else return;
      e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.right = false;
    });
    window.addEventListener('blur', () => {
      this.left = this.right = this.dragging = false;
    });

    surface.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragStartClient = e.clientX;
      this.dragStartTarget = this.targetX;
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      if (!this.dragging || !this.enabled) return;
      // dragging across ~55% of the screen width moves across the whole road
      const perPx = (PLAYER_LIMIT * 2) / (window.innerWidth * 0.55);
      this.targetX = this.clamp(this.dragStartTarget + (e.clientX - this.dragStartClient) * perPx);
    });
    const end = (e: PointerEvent) => {
      this.dragging = false;
      if (surface.hasPointerCapture(e.pointerId)) surface.releasePointerCapture(e.pointerId);
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
  }

  private clamp(x: number) {
    return Math.max(-PLAYER_LIMIT, Math.min(PLAYER_LIMIT, x));
  }

  reset() {
    this.targetX = 0;
    this.dragging = false;
  }

  /** Applies held arrow keys. */
  update(dt: number) {
    if (!this.enabled) return;
    const dir = (this.right ? 1 : 0) - (this.left ? 1 : 0);
    if (dir !== 0) {
      this.targetX = this.clamp(this.targetX + dir * 8.5 * dt);
    }
  }
}
