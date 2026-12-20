import { C } from './palette.js';
import { TAU, ellipse, box, poly } from './sprites.js';

// The cast of the battle behind the road. Same trick as sprites.js: everything
// is drawn once. Here each sprite also has its own pivot, for rotating parts.

function art(w, h, ox, oy, k, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * k));
  canvas.height = Math.max(1, Math.ceil(h * k));
  const c = canvas.getContext('2d');
  c.scale(k, k);
  c.translate(ox, oy);
  c.lineJoin = c.lineCap = 'round';
  draw(c);
  return { canvas, w, h, ox, oy };
}

function path(c, fill, lw, trace) {
  c.beginPath();
  trace(c);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = C.ink;
  c.lineWidth = lw;
  c.stroke();
}
function tube(c, w, fill, trace) {
  c.beginPath();
  trace(c);
  c.strokeStyle = C.ink; c.lineWidth = w + 5; c.stroke();
  c.strokeStyle = fill; c.lineWidth = w; c.stroke();
}
// Two eyes that never agree on where to look.
function googly(c, x, y, r, px, py) {
  ellipse(c, x, y, r, r, '#ffffff', C.ink, 2.4);
  ellipse(c, x + px * r, y + py * r, r * 0.4, r * 0.4, C.ink);
}

// ------------------------------------------------------------- the monsters

function kaiju(c, open) {
  const G = '#4fc93f';
  const dark = '#2a8a2c';
  path(c, G, 3, (p) => { p.moveTo(-18, -30); p.quadraticCurveTo(-52, -2, -66, -30); p.quadraticCurveTo(-62, 6, -14, -2); });
  for (const [x, y, r] of [[-33, -34, 8], [-39, -52, 9], [-35, -70, 9], [-27, -87, 9], [-17, -103, 8]]) {
    poly(c, [[x + 6, y - r], [x - r * 1.25, y - r * 0.6], [x + 5, y + r]], '#ffd23f', C.ink, 2.2);
  }
  for (const x of [-15, 16]) ellipse(c, x, -7, 16, 8, dark, C.ink, 3);
  path(c, G, 3.4, (p) => {
    p.moveTo(-33, -14);
    p.bezierCurveTo(-46, -54, -34, -78, -24, -98);
    p.bezierCurveTo(-16, -124, 18, -126, 26, -106);
    if (open) {
      p.bezierCurveTo(44, -116, 60, -106, 56, -94);
      p.lineTo(14, -88);
      p.lineTo(44, -68);
      p.bezierCurveTo(42, -56, 28, -56, 20, -62);
    } else {
      p.bezierCurveTo(44, -108, 58, -98, 54, -84);
      p.bezierCurveTo(50, -72, 32, -70, 20, -72);
    }
    p.bezierCurveTo(42, -50, 46, -18, 33, -8);
    p.bezierCurveTo(10, 0, -18, 0, -33, -14);
  });
  ellipse(c, 12, -32, 21, 24, '#c4f28a');
  for (const y of [-44, -33, -22]) { c.beginPath(); c.moveTo(-4, y); c.quadraticCurveTo(12, y + 5, 28, y); c.strokeStyle = '#86c95a'; c.lineWidth = 2.4; c.stroke(); }
  if (open) {
    path(c, '#7a0b2e', 2.6, (p) => { p.moveTo(55, -93); p.lineTo(13, -90); p.lineTo(43, -68); p.quadraticCurveTo(50, -80, 55, -93); });
    ellipse(c, 36, -76, 10, 5, '#ff7a9a');
    for (const x of [26, 36, 46]) poly(c, [[x - 4, -91], [x + 4, -92], [x, -83]], '#ffffff', C.ink, 1.2);
  } else {
    c.beginPath(); c.moveTo(53, -84); c.quadraticCurveTo(36, -78, 18, -86); c.strokeStyle = C.ink; c.lineWidth = 2.8; c.stroke();
    for (const x of [28, 42]) poly(c, [[x - 4, -82], [x + 4, -82], [x, -74]], '#ffffff', C.ink, 1.2);
  }
  ellipse(c, 47, open ? -105 : -97, 2, 2, C.ink);
  googly(c, 2, -112, 11, 0.35, 0.3);
  googly(c, 22, -114, 9, -0.3, -0.35);
  for (const [x, y, r] of [[-22, -66, 4], [-28, -46, 5], [-14, -84, 3]]) ellipse(c, x, y, r, r * 0.8, dark);
  // pathetic little arms
  tube(c, 7, G, (p) => { p.moveTo(26, -58); p.quadraticCurveTo(36, -52, 42, -58); });
}

function octopus(c) {
  const P = '#a35bff';
  const legs = [[-20, -46, -2], [-6, -18, 0], [8, 16, 0], [22, 44, -2]];
  for (const [x, ex, ey] of legs) tube(c, 11, '#8340e0', (p) => { p.moveTo(x * 0.7, -38); p.bezierCurveTo(x, -10, ex - 8, -2, ex, ey - 8); });
  path(c, P, 3.4, (p) => {
    p.moveTo(-26, -38);
    p.bezierCurveTo(-54, -112, 50, -118, 28, -38);
    p.bezierCurveTo(18, -26, -16, -26, -26, -38);
  });
  ellipse(c, -10, -88, 9, 5, 'rgba(255,255,255,0.55)');
  for (const [x, y, r] of [[18, -80, 4], [24, -66, 3], [8, -90, 3]]) ellipse(c, x, y, r, r * 0.8, '#6a2bc4');
  googly(c, -14, -58, 11, -0.4, 0.1);
  googly(c, 12, -58, 11, 0.1, -0.4);
  ellipse(c, -2, -40, 6, 4.5, '#3a0b5c', C.ink, 2.2);
}
// Two arms that wrap around whatever the octopus is hugging.
function octopusArms(c) {
  tube(c, 10, '#a35bff', (p) => { p.moveTo(-22, -44); p.bezierCurveTo(-42, -36, -74, -44, -78, -60); });
  tube(c, 10, '#a35bff', (p) => { p.moveTo(-20, -34); p.bezierCurveTo(-42, -14, -70, -18, -82, -30); });
  for (const [x, y] of [[-46, -43], [-60, -49], [-46, -22], [-60, -22]]) ellipse(c, x, y, 2.6, 2.6, '#e6ccff');
}

function ufo(c) {
  ellipse(c, 0, -22, 18, 19, 'rgba(150,255,220,0.35)', C.ink, 2.4);
  path(c, '#59e06a', 2, (p) => { p.moveTo(-9, -28); p.bezierCurveTo(-11, -42, 11, -42, 9, -28); p.bezierCurveTo(6, -18, -6, -18, -9, -28); });
  for (const s of [-1, 1]) { c.save(); c.translate(s * 4, -28); c.rotate(s * -0.4); ellipse(c, 0, 0, 2.4, 4, C.ink); c.restore(); }
  ellipse(c, -8, -34, 4, 6, 'rgba(255,255,255,0.45)');
  ellipse(c, 0, -11, 42, 11, '#8d8fb8', C.ink, 2.8);
  ellipse(c, 0, -14.5, 32, 5.5, '#c3c6e6');
  for (const [i, x] of [-30, -15, 0, 15, 30].entries()) ellipse(c, x, -8 + (Math.abs(x) < 20 ? 2.4 : 0), 3, 2.6, i % 2 ? '#3dff8f' : '#ff5ad0', C.ink, 1.2);
}

function cow(c) {
  for (const x of [-11, -5, 6, 12]) box(c, x - 2, -8, 4, 9, 1, '#ffffff', C.ink, 1.4);
  box(c, -16, -22, 32, 16, 7, '#ffffff', C.ink, 2);
  ellipse(c, -6, -16, 5, 4, C.ink);
  ellipse(c, 8, -12, 4, 3, C.ink);
  box(c, 12, -29, 14, 14, 5, '#ffffff', C.ink, 2);
  ellipse(c, 23, -18, 5, 4, '#ff9fc0', C.ink, 1.4);
  ellipse(c, 17, -24, 1.8, 1.8, C.ink);
  ellipse(c, 13, -29, 4, 2, C.ink);
}
function taxi(c) {
  path(c, '#ffd23f', 2, (p) => { p.moveTo(-12, -14); p.lineTo(-7, -23); p.lineTo(8, -23); p.lineTo(14, -14); });
  box(c, -21, -15, 42, 11, 4, '#ffd23f', C.ink, 2);
  box(c, -5, -27, 10, 4, 1, '#ffffff', C.ink, 1.2);
  box(c, -6, -21, 6, 6, 1, '#bff3ff');
  box(c, 2, -21, 6, 6, 1, '#bff3ff');
  for (let i = 0; i < 6; i++) box(c, -18 + i * 6, -11, 3, 3, 0, C.ink);
  for (const x of [-12, 12]) ellipse(c, x, -4, 5, 5, '#2b2140', C.ink, 1.6);
}

// ------------------------------------------------------------- the defence

const ROBOTS = {
  blue: { main: '#19b4ee', light: '#8cecff', trim: '#ffc21f', steel: '#9fb0cc', eye: '#ffffff' },
  gold: { main: '#ffc21f', light: '#fff0a0', trim: '#1fa2ff', steel: '#aeb6cc', eye: '#19e3ff' },
};
function robotLegs(c, t) {
  for (const s of [-1, 1]) {
    box(c, s * 14 - 7, -44, 14, 24, 4, t.steel, C.ink, 2.4);
    box(c, s * 15 - 10, -24, 20, 22, 5, t.main, C.ink, 2.6);
    box(c, s * 15 - 8, -30, 16, 9, 4, t.trim, C.ink, 2.2);
    box(c, s * 16 - 13, -8, 26, 8, 3, t.main, C.ink, 2.4);
  }
  box(c, -17, -52, 34, 13, 5, t.main, C.ink, 2.6);
}
function robotTorso(c, t) {
  box(c, -14, -12, 28, 14, 3, t.steel, C.ink, 2.4);
  path(c, t.main, 3, (p) => { p.moveTo(-31, -42); p.lineTo(31, -42); p.lineTo(22, -8); p.lineTo(-22, -8); });
  path(c, t.light, 0.1, (p) => { p.moveTo(-26, -39); p.lineTo(-8, -39); p.lineTo(-12, -12); p.lineTo(-19, -12); });
  poly(c, [[-11, -35], [11, -35], [0, -18]], t.trim, C.ink, 2.2);
}
function robotHead(c, t) {
  box(c, -12, -26, 24, 25, 6, t.main, C.ink, 2.6);
  box(c, -4, -33, 8, 14, 3, t.trim, C.ink, 2);
  for (const s of [-1, 1]) box(c, s * 14 - 3, -19, 6, 11, 2, t.trim, C.ink, 1.8);
  box(c, -9, -17, 18, 7, 2, C.ink);
  for (const s of [-1, 1]) poly(c, [[s * 2, -13], [s * 8, -16], [s * 8, -12]], t.eye);
  box(c, -6, -8, 12, 6, 1.5, t.steel, C.ink, 1.4);
}
// Pivot at the shoulder, arm hanging down.
function robotArm(c, t) {
  box(c, -6, 4, 12, 18, 3, t.steel, C.ink, 2.2);
  box(c, -9, 17, 18, 20, 5, t.main, C.ink, 2.4);
  box(c, -10, 34, 20, 17, 7, t.trim, C.ink, 2.6);
  ellipse(c, 0, 0, 12, 11, t.trim, C.ink, 2.6);
}
// The same arm, showing off.
function robotFlex(c, t) {
  box(c, 4, -6, 22, 12, 4, t.steel, C.ink, 2.2);
  ellipse(c, 16, -8, 9, 7, t.light, C.ink, 2);
  box(c, 18, -30, 17, 28, 5, t.main, C.ink, 2.4);
  box(c, 14, -45, 20, 17, 7, t.trim, C.ink, 2.6);
  ellipse(c, 0, 0, 12, 11, t.trim, C.ink, 2.6);
}

function crane(c) {
  c.strokeStyle = C.ink; c.lineWidth = 5.5;
  const lattice = () => {
    c.beginPath();
    c.moveTo(-5, 0); c.lineTo(-5, -84); c.moveTo(5, 0); c.lineTo(5, -84);
    for (let y = 0; y > -80; y -= 10) { c.moveTo(-5, y); c.lineTo(5, y - 10); }
    c.moveTo(-26, -84); c.lineTo(62, -84); c.lineTo(0, -100); c.lineTo(-26, -84);
    for (let x = 8; x < 58; x += 10) { c.moveTo(x, -84); c.lineTo(x + 5, -97 + (x + 5) * 0.2); }
    c.stroke();
  };
  lattice();
  c.strokeStyle = '#ffb31f'; c.lineWidth = 2.4;
  lattice();
  box(c, -28, -84, 13, 12, 2, '#8d8fb8', C.ink, 2);
  box(c, -8, -92, 14, 12, 2, '#ffd23f', C.ink, 2);
}
function girder(c) {
  c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -12); c.lineTo(-12, -2); c.moveTo(0, -12); c.lineTo(12, -2);
  c.strokeStyle = C.ink; c.lineWidth = 1.8; c.stroke();
  box(c, -19, -3, 38, 7, 1, '#8fa3c4', C.ink, 2);
}

function turretBase(c) {
  path(c, '#6f7fa3', 2.2, (p) => { p.moveTo(-11, 0); p.lineTo(-6, -9); p.lineTo(6, -9); p.lineTo(11, 0); });
  ellipse(c, 0, -10, 7, 6, C.cyan, C.ink, 2.2);
}
// Pointing right, pivot at the mount.
function turretBarrel(c) {
  box(c, -5, -4, 17, 8, 3, '#c3d2ee', C.ink, 2);
  box(c, 10, -2.5, 15, 5, 1.5, '#8fa3c4', C.ink, 1.8);
  box(c, 22, -4, 5, 8, 1.5, C.cyan, C.ink, 1.6);
}

function pow(c) {
  const star = (r0, r1, n, fill) => poly(c, Array.from({ length: n * 2 }, (_, i) => {
    const a = (i * Math.PI) / n;
    const r = i % 2 ? r0 : r1 * (i % 4 ? 0.82 : 1);
    return [Math.cos(a) * r, Math.sin(a) * r];
  }), fill);
  star(22, 46, 9, '#ff8a1f');
  star(16, 34, 9, C.gold);
  star(9, 20, 9, '#ffffff');
}

function blimp(c) {
  for (const s of [-1, 1]) path(c, '#ff4fa8', 2.4, (p) => { p.moveTo(-46, s * 4 - 26); p.lineTo(-70, s * 20 - 26); p.lineTo(-64, -26); });
  box(c, -13, -8, 28, 9, 3, '#c3c6e6', C.ink, 2.2);
  for (const x of [-7, 0, 7]) box(c, x - 2, -5, 5, 3.4, 1, '#ffd23f');
  const g = c.createLinearGradient(0, -48, 0, -6);
  g.addColorStop(0, '#9a7bff');
  g.addColorStop(1, '#4b2bb0');
  c.beginPath();
  c.ellipse(0, -27, 62, 20, 0, 0, TAU);
  c.fillStyle = g; c.fill();
  c.strokeStyle = C.ink; c.lineWidth = 2.8; c.stroke();
}

// The building that gets hugged, shaken and eaten. `bites` rows are gone.
function tower(c, bites) {
  const top = -96 + bites * 26;
  c.beginPath();
  c.moveTo(-15, 0); c.lineTo(-15, top);
  if (bites) for (const [x, y] of [[-9, 8], [-4, 0], [2, 10], [8, 2], [15, 7]]) c.lineTo(x, top + y);
  else { c.lineTo(-9, top); c.lineTo(-9, top - 9); c.lineTo(-2, top - 9); c.lineTo(0, top - 26); c.lineTo(2, top - 9); c.lineTo(9, top - 9); c.lineTo(9, top); c.lineTo(15, top); }
  c.lineTo(15, 0);
  c.closePath();
  c.fillStyle = '#4b4a86'; c.fill();
  c.strokeStyle = C.ink; c.lineWidth = 3; c.stroke();
  for (let y = top + 15; y < -6; y += 9) for (const x of [-10, -3, 4]) box(c, x, y, 5, 5, 0.5, (x * 7 + y * 3) % 4 ? '#ffd98a' : '#2b2a5c');
}

function dome(c, w, h) {
  const R = w / 2;
  c.save();
  c.beginPath();
  c.ellipse(0, 0, R - 4, h - 4, 0, Math.PI, 0);
  c.closePath();
  c.clip();
  c.fillStyle = 'rgba(25,227,255,0.07)';
  c.fillRect(-R, -h, w, h);
  // hexes, stretched with the dome so they follow its curve
  c.strokeStyle = 'rgba(150,240,255,0.45)';
  c.lineWidth = 1.6;
  const r = 26;
  c.beginPath();
  for (let row = 0; row * r * 1.5 < h + r; row++) {
    for (let x = -R - r; x < R + r; x += r * 1.732) {
      const cx = x + (row % 2) * r * 0.866;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = cx + Math.cos(a) * r;
        const py = -row * r * 1.5 + Math.sin(a) * r;
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
    }
  }
  c.stroke();
  c.restore();
  // thin in the middle, bright at the rim, like a bubble
  c.globalCompositeOperation = 'destination-in';
  c.save();
  c.scale(R, h);
  const fade = c.createRadialGradient(0, 0, 0.5, 0, 0, 1);
  fade.addColorStop(0, 'rgba(0,0,0,0.18)');
  fade.addColorStop(0.75, 'rgba(0,0,0,0.5)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = fade;
  c.fillRect(-1, -1, 2, 1);
  c.restore();
  c.globalCompositeOperation = 'source-over';
  for (const [lw, col] of [[8, 'rgba(25,227,255,0.3)'], [2.6, '#b8f6ff']]) {
    c.beginPath();
    c.ellipse(0, 0, R - 5, h - 5, 0, Math.PI, 0);
    c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  }
}

function beam(c, h) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(150,255,215,0.75)');
  g.addColorStop(1, 'rgba(60,255,170,0.12)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-13, 0); c.lineTo(13, 0); c.lineTo(32, h); c.lineTo(-32, h);
  c.fill();
}

function puff(color) {
  return art(48, 48, 24, 24, 1, (c) => {
    const g = c.createRadialGradient(0, 0, 4, 0, 0, 24);
    g.addColorStop(0, `${color}ee`);
    g.addColorStop(0.6, `${color}88`);
    g.addColorStop(1, `${color}00`);
    c.fillStyle = g;
    c.fillRect(-24, -24, 48, 48);
  });
}

export function bakeCity(k) {
  const bot = (t) => ({
    legs: art(66, 58, 33, 56, k, (c) => robotLegs(c, t)),
    torso: art(70, 52, 35, 47, k, (c) => robotTorso(c, t)),
    head: art(40, 40, 20, 37, k, (c) => robotHead(c, t)),
    arm: art(30, 68, 15, 14, k, (c) => robotArm(c, t)),
    flex: art(54, 64, 15, 49, k, (c) => robotFlex(c, t)),
  });
  return {
    kaiju: art(146, 134, 74, 131, k, (c) => kaiju(c, false)),
    kaijuOpen: art(146, 134, 74, 131, k, (c) => kaiju(c, true)),
    octopus: art(112, 112, 56, 108, k, octopus),
    octopusArms: art(90, 70, 88, 68, k, octopusArms),
    ufo: art(92, 50, 46, 45, k, ufo),
    cow: art(50, 38, 20, 34, k, cow),
    taxi: art(48, 34, 24, 31, k, taxi),
    robots: { blue: bot(ROBOTS.blue), gold: bot(ROBOTS.gold) },
    crane: art(100, 108, 32, 105, k, crane),
    girder: art(46, 40, 23, 32, k, girder),
    turretBase: art(28, 22, 14, 19, k, turretBase),
    turretBarrel: art(38, 14, 8, 7, k, turretBarrel),
    pow: art(100, 100, 50, 50, k, pow),
    blimp: art(140, 60, 74, 52, k, blimp),
    towers: [0, 1, 2, 3].map((n) => art(38, 128, 19, 125, k, (c) => tower(c, n))),
    dome: art(720, 250, 360, 250, Math.min(2, k), (c) => dome(c, 720, 250)),
    beam: art(70, 100, 35, 0, 1, (c) => beam(c, 100)),
    smoke: puff('#2a2038'),
    dust: puff('#a89bc4'),
  };
}
