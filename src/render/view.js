import { ROAD } from '../sim/config.js';

// Pseudo-3D camera. One scale factor per depth drives position and size, so an
// entity is one drawImage call: s = 1 at the squad, shrinking with distance.
// The vanishing point sits above the horizon line, so the road is still wide
// where it disappears and far hordes stay readable.
const FOCAL = 600;

export function createView(width, height) {
  // Portrait uses the full width. Wide screens keep a portrait-shaped playfield
  // in the middle and let the scenery fill the sides.
  const field = Math.min(width, height * 0.6);
  const cx = width / 2;
  const horizon = height * 0.25; // room for the city battle
  const vanish = height * 0.07;
  const ground = height * 0.8;
  const unit = (field * 0.45) / ROAD.half;
  const scale = (z) => FOCAL / Math.max(60, FOCAL + z);
  return {
    width, height, field, cx, horizon, vanish, ground, unit,
    scale,
    x: (x, z) => cx + x * unit * scale(z),
    y: (z) => vanish + (ground - vanish) * scale(z),
    // Screen pixels of drag to world units at the squad's depth.
    dragToWorld: (px) => px / unit,
  };
}
