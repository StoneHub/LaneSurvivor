import { laneStep, clamp, PLAYER } from '../sim/config.js';

const REPEAT_DELAY = 0.17;
const REPEAT_EVERY = 0.1;
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

// Turns drags, flicks and keys into one number: where the squad should be.
//   drag   1:1 with the thumb, from wherever it lands
//   flick  one lane
//   tap a key: one lane. Hold it: keep sliding.
export function createInput(canvas, { dragToWorld }) {
  let targetX = 0;
  let drag = null;
  const held = [];
  let repeat = 0;

  const set = (x) => { targetX = clamp(x, -PLAYER.edge, PLAYER.edge); };

  canvas.addEventListener('pointerdown', (e) => {
    if (drag) return; // a second finger never steals the squad
    drag = { id: e.pointerId, x: e.clientX, startX: e.clientX, startTarget: targetX, t: e.timeStamp };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    set(targetX + dragToWorld(e.clientX - drag.x) * 1.2);
    drag.x = e.clientX;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.startX;
    if (e.type === 'pointerup' && e.timeStamp - drag.t < 220 && Math.abs(dx) > 18) {
      const dir = Math.sign(dx);
      const lane = laneStep(drag.startTarget, dir);
      if (dir > 0 ? lane > targetX : lane < targetX) set(lane);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    keyDown(code, isRepeat) {
      const dir = KEYS[code];
      if (!dir) return false;
      if (isRepeat || held.includes(code)) return true;
      held.push(code);
      repeat = REPEAT_DELAY;
      set(laneStep(targetX, dir));
      return true;
    },
    keyUp(code) {
      const i = held.indexOf(code);
      if (i >= 0) held.splice(i, 1);
    },
    step(dt) {
      if (held.length) {
        repeat -= dt;
        if (repeat <= 0) {
          repeat = REPEAT_EVERY;
          set(laneStep(targetX, KEYS[held[held.length - 1]]));
        }
      }
      return targetX;
    },
    release() { held.length = 0; drag = null; },
    reset() { targetX = 0; held.length = 0; },
    get targetX() { return targetX; },
  };
}
