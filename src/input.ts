export interface InputState {
  moveX: number;
  moveY: number;
  pointerActive: boolean;
  joystickOriginX: number;
  joystickOriginY: number;
  joystickCurrentX: number;
  joystickCurrentY: number;
}

const JOYSTICK_MAX_RADIUS = 56;

export function createInputState(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    pointerActive: false,
    joystickOriginX: 0,
    joystickOriginY: 0,
    joystickCurrentX: 0,
    joystickCurrentY: 0,
  };
}

export function initInput(canvas: HTMLCanvasElement, input: InputState): void {
  const keys = new Set<string>();
  let activePointerId: number | null = null;

  function recomputeKeyboard(): void {
    if (input.pointerActive) return;
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    input.moveX = len > 0 ? x / len : 0;
    input.moveY = len > 0 ? y / len : 0;
  }

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    recomputeKeyboard();
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    recomputeKeyboard();
  });

  window.addEventListener('blur', () => {
    keys.clear();
    input.pointerActive = false;
    activePointerId = null;
    input.moveX = 0;
    input.moveY = 0;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    input.pointerActive = true;
    input.joystickOriginX = e.clientX;
    input.joystickOriginY = e.clientY;
    input.joystickCurrentX = e.clientX;
    input.joystickCurrentY = e.clientY;
    input.moveX = 0;
    input.moveY = 0;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    input.joystickCurrentX = e.clientX;
    input.joystickCurrentY = e.clientY;
    const dx = e.clientX - input.joystickOriginX;
    const dy = e.clientY - input.joystickOriginY;
    const dist = Math.hypot(dx, dy);
    if (dist < 6) {
      input.moveX = 0;
      input.moveY = 0;
      return;
    }
    const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS) / JOYSTICK_MAX_RADIUS;
    input.moveX = (dx / dist) * clamped;
    input.moveY = (dy / dist) * clamped;
  });

  function endPointer(e: PointerEvent): void {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    input.pointerActive = false;
    input.moveX = 0;
    input.moveY = 0;
    recomputeKeyboard();
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
}
