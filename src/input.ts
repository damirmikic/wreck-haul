export interface MoveInput {
  x: number;
  y: number;
}

export class InputController {
  private keys = new Set<string>();
  private pointerActive = false;
  private origin = { x: 0, y: 0 };
  private current = { x: 0, y: 0 };
  private readonly maxRadius = 64;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", (e) => this.keys.add(e.code));
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.pointerActive = false;
    });

    canvas.addEventListener("pointerdown", (e) => {
      this.pointerActive = true;
      this.origin = { x: e.clientX, y: e.clientY };
      this.current = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener("pointermove", (e) => {
      if (!this.pointerActive) return;
      this.current = { x: e.clientX, y: e.clientY };
    });

    const endPointer = () => {
      this.pointerActive = false;
    };
    window.addEventListener("pointerup", endPointer);
    window.addEventListener("pointercancel", endPointer);
  }

  getMoveVector(): MoveInput {
    let x = 0;
    let y = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y += 1;

    if (this.pointerActive) {
      const dx = this.current.x - this.origin.x;
      const dy = this.current.y - this.origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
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
    if (!this.pointerActive) return null;
    return { origin: this.origin, current: this.current, maxRadius: this.maxRadius };
  }
}
