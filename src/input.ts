export interface MoveInput {
  x: number;
  y: number;
}

/** Keys that would scroll the host page when the game runs inside a portal iframe. */
const SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'PageUp',
  'PageDown',
  'Home',
  'End',
]);

export class InputController {
  private keys = new Set<string>();
  /** Only one finger/mouse drives the joystick; other pointers are ignored. */
  private activePointerId: number | null = null;
  private touchBoostActive = false;
  private origin = { x: 0, y: 0 };
  private current = { x: 0, y: 0 };
  private readonly maxRadius = 64;
  private readonly deadZone = 6;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (SCROLL_KEYS.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());

    // No long-press menu / right-click menu over the game
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => {
      if (this.activePointerId !== null) return; // second finger: ignore
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this.activePointerId = e.pointerId;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Capture can fail if the pointer is already gone; window listeners still cover it
      }
      this.origin = { x: e.clientX, y: e.clientY };
      this.current = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.activePointerId) return;
      this.current = { x: e.clientX, y: e.clientY };
    });

    const endPointer = (e: PointerEvent) => {
      if (e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('lostpointercapture', endPointer);
  }

  /** Clears all held input (tab hidden, window blur, ads). */
  reset(): void {
    this.keys.clear();
    this.activePointerId = null;
    this.touchBoostActive = false;
  }

  setTouchBoost(active: boolean): void {
    this.touchBoostActive = active;
  }

  isBoostPressed(): boolean {
    return (
      this.touchBoostActive ||
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight')
    );
  }

  getMoveVector(): MoveInput {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    if (this.activePointerId !== null) {
      const dx = this.current.x - this.origin.x;
      const dy = this.current.y - this.origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.deadZone) {
        const clamped = Math.min(dist, this.maxRadius) / this.maxRadius;
        x = (dx / dist) * clamped;
        y = (dy / dist) * clamped;
      }
    }

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  getJoystickVisual() {
    if (this.activePointerId === null) return null;
    return { origin: this.origin, current: this.current, maxRadius: this.maxRadius };
  }
}
