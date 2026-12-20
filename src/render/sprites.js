import { C } from './palette.js';

// Every character is drawn once into an offscreen canvas and then blitted.
// Art is in world units with the origin at the sprite's feet, centred.

export const TAU = Math.PI * 2;

export function bake(w, h, k, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * k));
  canvas.height = Math.max(1, Math.ceil(h * k));
  const c = canvas.getContext('2d');
  c.scale(k, k);
  c.translate(w / 2, h);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  draw(c);
  return { canvas, w, h };
}

// A white copy for hit flashes.
function whiten(sprite) {
  const canvas = document.createElement('canvas');
  canvas.width = sprite.canvas.width;
  canvas.height = sprite.canvas.height;
  const c = canvas.getContext('2d');
  c.drawImage(sprite.canvas, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(255,255,255,0.86)';
  c.fillRect(0, 0, canvas.width, canvas.height);
  return { ...sprite, canvas };
}

export function ellipse(c, x, y, rx, ry, fill, stroke, lw = 2) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function box(c, x, y, w, h, r, fill, stroke, lw = 2) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function poly(c, pts, fill, stroke, lw = 2) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

const SUITS = {
  cyan: { suit: '#19c8f0', dark: '#0a6fa8', lid: '#62f0ff', band: '#d6fcff' },
  gold: { suit: '#ffc21f', dark: '#b26a00', lid: '#ffe684', band: '#fff6c9' },
  guard: { suit: '#2f6bff', dark: '#173a9e', lid: '#7fa6ff', band: '#dbe6ff' },
  medic: { suit: '#eef4ff', dark: '#8fa3c4', lid: '#ffffff', band: '#3dff8f' },
  sniper: { suit: '#2fa84f', dark: '#14602c', lid: '#57d977', band: '#b9ffca' },
  grenadier: { suit: '#ff8a1f', dark: '#a84a06', lid: '#ffbf6b', band: '#ffe9c9' },
  sax: { suit: '#8a3dff', dark: '#4b1699', lid: '#b98aff', band: '#ffd23f' },
};

// Seen from behind, because they run away from the camera. Each class has its
// own silhouette, so it reads at 20 pixels.
function soldier(c, kind) {
  const t = SUITS[kind];
  const rifle = kind === 'cyan' || kind === 'gold';
  // boots
  box(c, -8, -7, 7, 7, 2.5, '#0b2a4a', C.ink, 1.6);
  box(c, 1, -7, 7, 7, 2.5, '#0b2a4a', C.ink, 1.6);
  if (rifle) {
    // gun, poking up past the right shoulder
    box(c, 8, -33, 4.4, 20, 1.6, '#e9f6ff', C.ink, 1.6);
    box(c, 7, -19, 6.6, 8, 2, '#5a7fa5', C.ink, 1.6);
  } else if (kind === 'sniper') {
    box(c, 9, -49, 3.4, 36, 1.4, '#d9e6ea', C.ink, 1.5);
    box(c, 11.5, -31, 4, 10, 1.6, '#0b2a4a', C.ink, 1.3);
    box(c, 8, -19, 6, 9, 2, '#7a4a22', C.ink, 1.5);
  } else if (kind === 'grenadier') {
    box(c, 7, -36, 9, 17, 3, '#8f9bb0', C.ink, 1.7);
    ellipse(c, 11.5, -36, 4.5, 2.4, C.ink);
    box(c, 8, -20, 6, 8, 2, '#7a4a22', C.ink, 1.5);
  }
  // body
  box(c, -10, -23, 20, 18, 7, t.suit, C.ink, 2);
  if (kind === 'medic') {
    // the vat on their back
    box(c, -6.5, -22, 13, 15, 3.5, '#17c765', C.ink, 1.6);
    box(c, -4.5, -20, 3, 10, 1.5, 'rgba(255,255,255,0.6)');
    ellipse(c, 2.5, -12, 1.7, 1.7, '#d8ffe6');
    ellipse(c, 1, -16.5, 1.2, 1.2, '#d8ffe6');
  } else if (kind === 'grenadier') {
    for (const [x, y] of [[-5, -16], [5, -16], [0, -10.5]]) {
      ellipse(c, x, y, 4, 4, '#2b2140', C.ink, 1.2);
      ellipse(c, x - 1.2, y - 1.4, 1.2, 1, '#ffffff');
    }
  } else if (kind === 'sax') {
    poly(c, [[-9, -9], [0, -14], [9, -9], [7, -1], [0, -6], [-7, -1]], t.dark, C.ink, 1.4);
  } else {
    box(c, -6.5, -20.5, 13, 12.5, 3.5, t.dark, C.ink, 1.6);
    box(c, -4, -17.5, 8, 2.6, 1.2, t.band);
  }
  // head
  if (kind === 'sax') {
    ellipse(c, 0, -27, 9.5, 8, '#7a4a22', C.ink, 1.8);
    ellipse(c, 0, -31, 16, 4.6, t.suit, C.ink, 2);
    box(c, -9.5, -42, 19, 11, 4.5, t.suit, C.ink, 2);
    box(c, -9.5, -34.5, 19, 3.6, 1, t.band, C.ink, 1.2);
    ellipse(c, -4, -39, 3, 1.5, 'rgba(255,255,255,0.6)');
    // the horn
    c.beginPath();
    c.moveTo(10, -25);
    c.quadraticCurveTo(13, -8, 17, -9);
    c.quadraticCurveTo(21, -10, 20, -19);
    for (const [w, col] of [[7.5, C.ink], [4.6, C.gold]]) { c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    ellipse(c, 20, -20, 5, 2.8, '#fff0a8', C.ink, 1.5);
    return;
  }
  const g = c.createLinearGradient(0, -39, 0, -24);
  g.addColorStop(0, t.lid);
  g.addColorStop(1, t.suit);
  if (kind === 'sniper') {
    ellipse(c, 0, -27, 9.5, 8, '#c98a5a', C.ink, 1.8);
    c.beginPath();
    c.moveTo(-12, -29);
    c.bezierCurveTo(-17, -41, 8, -43, 12.5, -30);
    c.closePath();
    c.fillStyle = g; c.fill();
    c.strokeStyle = C.ink; c.lineWidth = 2; c.stroke();
    ellipse(c, -2, -39, 1.8, 1.4, t.band, C.ink, 1);
    return;
  }
  c.beginPath();
  c.moveTo(-11.5, -25);
  c.bezierCurveTo(-12.5, -42, 12.5, -42, 11.5, -25);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = C.ink;
  c.lineWidth = 2;
  c.stroke();
  box(c, -12.5, -27.5, 25, 4.2, 2, t.band, C.ink, 1.5);
  if (kind === 'medic') {
    box(c, -2, -38, 4, 10, 0.8, '#17c765');
    box(c, -5, -35, 10, 4, 0.8, '#17c765');
  } else ellipse(c, -4, -34, 3.2, 2, 'rgba(255,255,255,0.85)');
  if (kind === 'guard') {
    box(c, 7, -34, 14, 31, 4, 'rgba(90,240,255,0.78)', C.ink, 2);
    box(c, 9, -32, 10, 27, 3, null, '#e2fdff', 1.5);
    box(c, 11, -29, 2.6, 20, 1.3, 'rgba(255,255,255,0.85)');
  }
}

function mech(c) {
  const steel = '#7d8aa3';
  for (const s of [-1, 1]) {
    box(c, s * 13 - 5, -24, 10, 18, 3, steel, C.ink, 2);
    box(c, s * 14 - 9, -10, 18, 10, 4, C.gold, C.ink, 2.2);
    // miniguns
    box(c, s * 33 - 8, -60, 16, 25, 5, C.gold, C.ink, 2.2);
    for (const o of [-4.5, 0, 4.5]) box(c, s * 33 + o - 1.7, -80, 3.4, 22, 1.2, '#dfe8f5', C.ink, 1.3);
    box(c, s * 33 - 7.5, -70, 15, 4, 1.5, steel, C.ink, 1.4);
    box(c, s * 22 - 6, -58, 12, 12, 5, steel, C.ink, 2);
  }
  box(c, -14, -30, 28, 10, 4, steel, C.ink, 2);
  box(c, -23, -68, 46, 41, 13, C.gold, C.ink, 2.6);
  box(c, -13, -58, 26, 20, 5, '#b26a00', C.ink, 2);
  for (const y of [-54, -49, -44]) box(c, -9, y, 18, 2.6, 1.2, C.ink);
  // the pilot's bubble
  c.beginPath();
  c.ellipse(0, -67, 14, 13, 0, Math.PI, 0);
  c.closePath();
  c.fillStyle = C.cyan; c.fill();
  c.strokeStyle = C.ink; c.lineWidth = 2.4; c.stroke();
  ellipse(c, -5, -73, 3.4, 2.2, 'rgba(255,255,255,0.9)');
  for (const s of [-1, 1]) box(c, s * 17 - 3, -35, 6, 5, 2, C.cyan, C.ink, 1.4);
}

function grenade(c) {
  ellipse(c, 0, -8, 8, 8, '#2b2140', C.ink, 2);
  box(c, -2.5, -19, 5, 5, 1, '#8f9bb0', C.ink, 1.4);
  ellipse(c, -3, -11, 2.4, 2, '#ffffff');
}

// One monster recipe, many moods. r is the body radius.
function monster(c, r, o) {
  const u = r / 17;
  const ink = C.ink;
  const lw = Math.max(2, 2.1 * Math.sqrt(u));
  const cy = -r * 1.02;
  // feet
  for (const s of [-1, 1]) ellipse(c, s * r * 0.45, -r * 0.1, r * 0.3, r * 0.17, o.dark, ink, lw);
  // horns
  const horns = o.horns ?? 1;
  for (const s of [-1, 1]) {
    poly(c, [[s * r * 0.3, cy - r * 0.78], [s * r * 0.95, cy - r * (1.0 + 0.45 * horns)], [s * r * 0.86, cy - r * 0.42]], o.horn, ink, lw);
  }
  if (o.spikes) {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i + 0.5) * (Math.PI / 7);
      const p = (d, off) => [Math.cos(a + off) * d, cy + Math.sin(a + off) * d];
      poly(c, [p(r * 0.92, -0.16), p(r * 1.28, 0), p(r * 0.92, 0.16)], o.horn, ink, lw);
    }
  }
  // arms
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * r * 0.98, cy + r * 0.2);
    c.rotate(s * -0.5);
    ellipse(c, 0, 0, r * 0.2, r * 0.42, o.body, ink, lw);
    c.restore();
  }
  // body
  c.beginPath();
  c.moveTo(-r, cy + r * 0.2);
  c.bezierCurveTo(-r * 1.08, cy - r * 1.2, r * 1.08, cy - r * 1.2, r, cy + r * 0.2);
  c.bezierCurveTo(r * 1.04, cy + r * 1.12, -r * 1.04, cy + r * 1.12, -r, cy + r * 0.2);
  c.closePath();
  const g = c.createRadialGradient(-r * 0.3, cy - r * 0.45, r * 0.1, 0, cy, r * 1.25);
  g.addColorStop(0, o.light);
  g.addColorStop(0.45, o.body);
  g.addColorStop(1, o.dark);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = lw * 1.15;
  c.stroke();
  ellipse(c, -r * 0.36, cy - r * 0.62, r * 0.22, r * 0.11, 'rgba(255,255,255,0.65)');
  if (o.spots) {
    for (const [sx, sy, sr] of [[0.62, -0.42, 0.11], [0.74, 0.18, 0.09], [-0.76, 0.1, 0.1], [-0.6, 0.5, 0.08]]) {
      ellipse(c, sx * r, cy + sy * r, sr * r, sr * r * 0.8, o.horn);
    }
  }
  // eyes
  const eye = (x, y, er, s) => {
    ellipse(c, x, y, er, er * 1.02, o.eye ?? '#fff7c2', ink, lw * 0.8);
    ellipse(c, x - s * er * 0.22, y + er * 0.18, er * 0.42, er * 0.5, ink);
    // angry lid
    poly(c, [[x - er * 1.35, y - er * (s < 0 ? 1.35 : 0.2)], [x + er * 1.35, y - er * (s < 0 ? 0.2 : 1.35)], [x + er * 1.2, y - er * 1.7], [x - er * 1.2, y - er * 1.7]], o.lid ?? o.body);
    c.beginPath();
    c.moveTo(x - er * 1.2, y - er * (s < 0 ? 1.2 : 0.1));
    c.lineTo(x + er * 1.2, y - er * (s < 0 ? 0.1 : 1.2));
    c.strokeStyle = ink;
    c.lineWidth = lw * 1.3;
    c.stroke();
  };
  if (o.eyes === 1) {
    ellipse(c, 0, cy - r * 0.18, r * 0.38, r * 0.38, '#fff7c2', ink, lw);
    ellipse(c, 0, cy - r * 0.1, r * 0.17, r * 0.2, ink);
    c.beginPath();
    c.moveTo(-r * 0.5, cy - r * 0.58);
    c.lineTo(0, cy - r * 0.38);
    c.lineTo(r * 0.5, cy - r * 0.58);
    c.strokeStyle = ink;
    c.lineWidth = lw * 1.6;
    c.stroke();
  } else {
    eye(-r * 0.38, cy - r * 0.14, r * 0.25, -1);
    eye(r * 0.38, cy - r * 0.14, r * 0.25, 1);
  }
  // mouth with fangs
  const mw = r * (o.mouth ?? 0.5);
  const my = cy + r * 0.34;
  const mh = r * (o.gape ?? 0.22);
  c.beginPath();
  c.moveTo(-mw, my + mh * 0.6);
  c.quadraticCurveTo(0, my - mh * 1.3, mw, my + mh * 0.6);
  c.quadraticCurveTo(0, my + mh * 2.1, -mw, my + mh * 0.6);
  c.closePath();
  c.fillStyle = '#3a0220';
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = lw;
  c.stroke();
  const teeth = o.teeth ?? 2;
  for (let i = 0; i < teeth; i++) {
    const f = teeth === 1 ? 0 : (i / (teeth - 1)) * 2 - 1;
    const tx = f * mw * 0.62;
    const ty = my - mh * 0.28 + Math.abs(f) * mh * 0.45;
    const tw = mw * 0.22;
    poly(c, [[tx - tw, ty], [tx + tw, ty], [tx, ty + mh * 0.95]], '#ffffff');
  }
}

function crown(c, r, y) {
  const w = r * 0.62;
  poly(c, [[-w, y], [-w * 1.15, y - r * 0.5], [-w * 0.5, y - r * 0.24], [0, y - r * 0.62], [w * 0.5, y - r * 0.24], [w * 1.15, y - r * 0.5], [w, y]], C.gold, C.ink, 4);
  for (const x of [-0.6, 0, 0.6]) ellipse(c, x * w, y - r * 0.09, r * 0.06, r * 0.06, C.pink);
}

function barrel(c) {
  box(c, -18, -46, 36, 46, 9, '#e0203f', C.ink, 2.6);
  box(c, -18, -38, 36, 5, 1, '#ffcc33', C.ink, 1.6);
  box(c, -18, -12, 36, 5, 1, '#ffcc33', C.ink, 1.6);
  ellipse(c, 0, -46, 18, 6, '#ff6a7f', C.ink, 2.4);
  ellipse(c, 0, -46, 6, 2.2, C.ink);
  box(c, -14, -44, 5, 40, 2.5, 'rgba(255,255,255,0.28)');
}

function crate(c) {
  box(c, -23, -44, 46, 44, 7, '#a04bff', C.ink, 2.8);
  box(c, -23, -44, 46, 13, 6, '#c98bff', C.ink, 2.4);
  box(c, -5, -44, 10, 44, 1, C.gold, C.ink, 1.8);
  ellipse(c, -8, -48, 8, 5, C.gold, C.ink, 2);
  ellipse(c, 8, -48, 8, 5, C.gold, C.ink, 2);
  box(c, -19, -28, 4, 24, 2, 'rgba(255,255,255,0.3)');
}

function gem(c, color, light, r) {
  poly(c, [[0, -r * 2.3], [r, -r * 1.35], [0, 0], [-r, -r * 1.35]], color, C.ink, 1.8);
  poly(c, [[0, -r * 2.3], [0, 0], [-r, -r * 1.35]], light);
  poly(c, [[-r * 0.35, -r * 1.75], [0, -r * 2.1], [0, -r * 1.5]], '#ffffff');
}

function pickup(c, kind) {
  const tint = { magnet: C.red, nuke: C.orange, overdrive: C.gold, recruits: C.cyan }[kind];
  const g = c.createRadialGradient(-6, -32, 2, 0, -26, 26);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.35, `${tint}88`);
  g.addColorStop(1, `${tint}dd`);
  ellipse(c, 0, -26, 24, 24, g, '#ffffff', 2.5);
  c.save();
  c.translate(0, -26);
  if (kind === 'magnet') {
    c.beginPath();
    c.arc(0, -1, 9, Math.PI, 0);
    c.lineTo(9, 10);
    c.moveTo(-9, -1);
    c.lineTo(-9, 10);
    c.lineWidth = 10; c.strokeStyle = C.ink; c.lineCap = 'butt'; c.stroke();
    c.lineWidth = 6.5; c.strokeStyle = '#ffffff'; c.stroke();
  } else if (kind === 'nuke') {
    ellipse(c, 0, 2, 10.5, 10.5, C.ink);
    box(c, -3, -12, 6, 6, 1, C.ink);
    ellipse(c, 6, -13, 3.5, 3.5, '#ffffff');
    ellipse(c, -3.5, -1.5, 3, 2.4, '#ffffff');
  } else if (kind === 'overdrive') {
    poly(c, [[3, -15], [-9, 3], [-1, 3], [-4, 15], [9, -4], [1, -4]], '#ffffff', C.ink, 2);
  } else {
    box(c, -4, -12, 8, 24, 2, '#ffffff', C.ink, 1.8);
    box(c, -12, -4, 24, 8, 2, '#ffffff', C.ink, 1.8);
    box(c, -3, -8, 6, 16, 1, '#ffffff');
  }
  c.restore();
}

function rocket(c, party) {
  poly(c, [[-7, -2], [-11, 3], [-4, 0]], party ? C.pink : C.red, C.ink, 1.4);
  poly(c, [[7, -2], [11, 3], [4, 0]], party ? C.pink : C.red, C.ink, 1.4);
  box(c, -5.5, -22, 11, 22, 3, party ? C.gold : '#f4f8ff', C.ink, 1.8);
  poly(c, [[-5.5, -20], [0, -31], [5.5, -20]], party ? C.green : C.red, C.ink, 1.8);
}

function drone(c) {
  for (const s of [-1, 1]) {
    box(c, s * 14 - 8, -27, 16, 3, 1.5, '#d6fcff', C.ink, 1.2);
    box(c, s * 14 - 1.5, -25, 3, 7, 1, '#5a7fa5');
  }
  box(c, -12, -21, 24, 13, 6, C.cyan, C.ink, 2);
  ellipse(c, 0, -14, 4, 4, '#ffffff', C.ink, 1.4);
}

export function glowSprite(color, size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.18, color);
  g.addColorStop(0.5, `${color}55`);
  g.addColorStop(1, `${color}00`);
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return canvas;
}

const MONSTERS = {
  grunt: { body: '#ff2e93', light: '#ff9ccb', dark: '#8f0f5c', horn: '#ffb3d6' },
  runner: { body: '#ff6a2b', light: '#ffc18f', dark: '#a52a0d', horn: '#ffe08a', mouth: 0.42, gape: 0.3, horns: 1.5 },
  splitter: { body: '#a04bff', light: '#dcb8ff', dark: '#4a1699', horn: '#f0d9ff', eyes: 1, spots: true, teeth: 3 },
  brute: { body: '#d4143c', light: '#ff8a76', dark: '#5e0724', horn: '#ffd9a0', mouth: 0.6, gape: 0.26, teeth: 4, spikes: true },
  mini: { body: '#ff2e6a', light: '#ffa0a8', dark: '#7a0b3c', horn: '#ffd9a0', mouth: 0.6, gape: 0.3, teeth: 5, spikes: true, spots: true, eye: '#ffe03b' },
  mega: { body: '#e0182f', light: '#ff8f5a', dark: '#4d0420', horn: '#ffe7b0', mouth: 0.66, gape: 0.34, teeth: 6, spikes: true, spots: true, eye: '#ffe03b' },
};

export function bakeSprites(k, enemyDefs) {
  const S = { soldier: {}, enemy: {}, flash: {}, gem: {}, pickup: {}, glow: {} };
  const kk = Math.min(5, Math.max(1.2, k));
  for (const kind of Object.keys(SUITS)) S.soldier[kind] = bake(52, 54, kk, (c) => { c.translate(0, -1); soldier(c, kind); });
  S.soldier.mech = bake(92, 86, kk, (c) => { c.translate(0, -1.5); mech(c); });
  S.grenade = bake(22, 24, kk, (c) => { c.translate(0, -1); grenade(c); });
  S.soldier.white = whiten(S.soldier.cyan);
  for (const [type, look] of Object.entries(MONSTERS)) {
    const r = enemyDefs[type].radius * (enemyDefs[type].boss ? 1.2 : 1.42); // a little bigger than the hitbox reads fairer
    const size = r * 2.9;
    const spr = bake(size, r * 3.1, r > 50 ? Math.min(kk, 2.6) : kk, (c) => {
      monster(c, r, look);
      if (type === 'mega') crown(c, r, -r * 1.86);
    });
    S.enemy[type] = spr;
    S.flash[type] = whiten(spr);
  }
  S.enemy.tnt = bake(46, 56, kk, barrel);
  S.enemy.crate = bake(56, 58, kk, crate);
  S.flash.tnt = whiten(S.enemy.tnt);
  S.flash.crate = whiten(S.enemy.crate);
  S.gem[1] = bake(18, 24, kk, (c) => { c.translate(0, -1); gem(c, '#14b866', '#3dff8f', 7); });
  S.gem[3] = bake(22, 30, kk, (c) => { c.translate(0, -1); gem(c, '#0f86d8', '#4fe3ff', 9); });
  S.gem[10] = bake(28, 38, kk, (c) => { c.translate(0, -1); gem(c, '#e08a00', '#ffd23f', 12); });
  for (const kind of ['magnet', 'nuke', 'overdrive', 'recruits']) {
    S.pickup[kind] = bake(56, 56, kk, (c) => { c.translate(0, -1); pickup(c, kind); });
  }
  S.rocket = bake(26, 36, kk, (c) => { c.translate(0, -4); rocket(c, false); });
  S.nukelet = bake(26, 36, kk, (c) => { c.translate(0, -4); rocket(c, true); });
  S.drone = bake(46, 34, kk, drone);
  for (const name of ['cyan', 'blue', 'red', 'pink', 'orange', 'purple', 'green', 'gold', 'white']) {
    S.glow[name] = glowSprite(C[name]);
  }
  return S;
}
