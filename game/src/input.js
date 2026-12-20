// Keyboard and mouse, in one place: held keys become the stick and the throttle, and one-shot keys
// (camera, flaps, drop, pause, restart, sortie select) are queued so a frame never misses a press.

const HELD = {
  pitchDown: ['KeyW', 'ArrowUp'],
  pitchUp: ['KeyS', 'ArrowDown'],
  rollLeft: ['KeyA', 'ArrowLeft'],
  rollRight: ['KeyD', 'ArrowRight'],
  yawLeft: ['KeyZ'],
  yawRight: ['KeyX'],
  throttleUp: ['ShiftLeft', 'ShiftRight', 'KeyQ'],
  throttleDown: ['ControlLeft', 'ControlRight', 'KeyE'],
  brake: ['Space'],
};

const PRESS = {
  camera: ['KeyC'],
  flaps: ['KeyF'],
  drop: ['KeyG'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  start: ['Enter'],
  next: ['KeyN'],
  sortie1: ['Digit1'],
  sortie2: ['Digit2'],
  sortie3: ['Digit3'],
  sortie4: ['Digit4'],
  sortie5: ['Digit5'],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let wheel = 0;

  const onKeyDown = (event) => {
    if (event.repeat) return;
    const code = event.code;
    // Space scrolls the page and the arrows move it: the game owns them.
    if (code === 'Space' || code.startsWith('Arrow') || code === 'Tab') event.preventDefault();
    held.add(code);
    for (const [action, codes] of Object.entries(PRESS)) {
      if (codes.includes(code)) pressed.add(action);
    }
  };
  const onKeyUp = (event) => held.delete(event.code);
  const onBlur = () => held.clear();

  const onMouseDown = (event) => {
    mouseDown = true;
    mouseX = event.clientX;
    mouseY = event.clientY;
  };
  const onMouseUp = () => {
    mouseDown = false;
  };
  const onMouseMove = (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
  };
  const onWheel = (event) => {
    wheel += Math.sign(event.deltaY);
    event.preventDefault();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const isHeld = (codes) => codes.some((code) => held.has(code));

  return {
    get pointer() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
    /** Held-key state and the mouse drag, combined into the frame's controls. */
    read() {
      return {
        pitch: (isHeld(HELD.pitchUp) ? 1 : 0) - (isHeld(HELD.pitchDown) ? 1 : 0),
        roll: (isHeld(HELD.rollRight) ? 1 : 0) - (isHeld(HELD.rollLeft) ? 1 : 0),
        yaw: (isHeld(HELD.yawRight) ? 1 : 0) - (isHeld(HELD.yawLeft) ? 1 : 0),
        throttle: (isHeld(HELD.throttleUp) ? 1 : 0) - (isHeld(HELD.throttleDown) ? 1 : 0),
        brake: isHeld(HELD.brake),
        wheel,
      };
    },
    /** True once per press of a named action. */
    consume(action) {
      if (!pressed.has(action)) return false;
      pressed.delete(action);
      return true;
    },
    clearPresses() {
      pressed.clear();
    },
    endFrame() {
      wheel = 0;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
    },
  };
}
