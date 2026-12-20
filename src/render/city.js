import { themeFor, C } from './palette.js';
import { createRng } from '../sim/rng.js';
import { drawSkyline, MARGIN } from './background.js';
import { bakeCity } from './city-sprites.js';

// The war behind the road. w.tide says who is winning, from -1 (monsters) to 1
// (people); every act below turns up at its own point on that scale. Nothing
// here feeds back into the game.
//
//   -1    kaiju and octopus eat the skyline, UFOs steal cows, then they dance
//    0    one nosy UFO against two rooftop turrets
//   +1    cranes rebuild, turrets drop UFOs, a dome, and two giant robots

const TAU = Math.PI * 2;
const LINES = [
  [-0.6, ["IT'S SO OVER", 'SEND HELP', 'MOON STILL FREE?', 'SKIP AD IN 5']],
  [-0.2, ['THIS IS FINE', 'RENT JUST DROPPED', 'PLEASE STOP EATING US', 'NOT ACTUAL GAMEPLAY']],
  [0.2, ['HONK IF HUMAN', 'GATES: RED BAD', 'NICE WEATHER', 'AS SEEN IN THE ADS', 'YOUR AD HERE']],
  [0.5, ["WE'RE SO BACK", 'ROBOT ALMOST DONE', 'BLOBS IN SHAMBLES', 'ACTUAL GAMEPLAY']],
  [9, ['HUGE ROBOT. HUGE.', 'FREE PARKING AGAIN', 'GET WRECKED, LIZARD', 'LVL 99 ROBOT']],
];

// Each act appears past `on` and leaves past `off`, so it never flickers.
const ACTS = {
  kaiju: { on: -0.2, off: -0.05, time: 1.4 },
  octopus: { on: -0.42, off: -0.28, time: 1.4 },
  ufoA: { on: 0.1, off: 0.2, time: 1.2 },
  ufoB: { on: -0.3, off: -0.15, time: 1.2 },
  party: { on: -0.85, off: -0.7, time: 0.8 },
  crane: { on: 0.05, off: -0.1, time: 1.2, up: true },
  turrets: { on: -0.15, off: -0.3, time: 0.8, up: true },
  legs: { on: 0.15, off: 0.05, time: 0.7, up: true },
  torso: { on: 0.27, off: 0.15, time: 0.7, up: true },
  head: { on: 0.38, off: 0.26, time: 0.7, up: true },
  dome: { on: 0.48, off: 0.34, time: 1.1, up: true },
  second: { on: 0.6, off: 0.45, time: 1.0, up: true },
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => 1 - (1 - t) ** 3;
const bounce = (t) => (t < 0.7 ? (t / 0.7) ** 2 : 1 - 0.16 * Math.sin(((t - 0.7) / 0.3) * Math.PI));
const rand = (a, b) => a + Math.random() * (b - a);

export function createCity() {
  let S = null;
  let strip = null;
  let stripKey = '';
  let lots = [];
  let k = 1; // screen pixels per art pixel
  let t = 0;
  const on = {};
  const at = {};
  const puffs = [];
  const bolts = [];
  const targets = []; // UFOs that fly in only to be shot down
  let targetT = 2;
  let eat = 0;
  let chomp = 0;
  let fight = 0;
  let landed = false;
  let domeHit = 1;
  let sign = { text: '', x: -400, band: -1, n: 0 };
  let cheer = 0;

  // Starts over with the stage already set for this tide.
  function reset(tide = 0) {
    for (const [id, act] of Object.entries(ACTS)) {
      on[id] = act.up ? tide > act.on : tide < act.on;
      at[id] = on[id] ? 1 : 0;
    }
    for (const lot of lots) lot.down = tide < lot.breaks ? 1 : 0;
    puffs.length = bolts.length = targets.length = 0;
    eat = fight = cheer = 0;
    sign = { text: '', x: 20, band: -1, n: Math.floor(Math.random() * 60) };
  }
  reset();

  function bakeSpritesFor(view, dpr) {
    k = (view.horizon * 0.56) / 120;
    S = bakeCity(k * dpr * 1.15);
    stripKey = '';
  }

  // The near skyline, one wave theme at a time, plus a smashed copy of it.
  function buildStrip(view, dpr, theme) {
    const { width: W, horizon } = view;
    const h = Math.ceil(horizon * 0.5);
    const make = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil((W + MARGIN * 2) * dpr);
      canvas.height = Math.ceil(h * dpr);
      const c = canvas.getContext('2d');
      c.scale(dpr, dpr);
      c.translate(MARGIN, 0);
      return { canvas, c };
    };
    const whole = make();
    const old = lots;
    lots = drawSkyline(whole.c, {
      x0: -MARGIN, x1: W + MARGIN, horizon: h, cx: view.cx, field: view.field, height: 0.36,
      color: '#0b0520', lit: 0.28, glow: theme.glow, rng: createRng(11),
    });
    const broken = make();
    const rng = createRng(5);
    const c = broken.c;
    lots.forEach((lot, i) => {
      const rh = Math.max(7, lot.h * 0.42);
      c.fillStyle = '#0b0520';
      c.beginPath();
      c.moveTo(lot.x, h);
      const steps = 5;
      for (let j = 0; j <= steps; j++) c.lineTo(lot.x + ((lot.w - 1) * j) / steps, h - rh * (j % 2 ? rng.range(0.3, 0.6) : rng.range(0.7, 1)));
      c.lineTo(lot.x + lot.w - 1, h);
      c.fill();
      c.fillStyle = '#ff8a1f';
      for (let j = 0; j < 3; j++) c.fillRect(lot.x + rng.range(3, lot.w - 6), h - rng.range(3, rh * 0.5), 3, 2);
      const away = Math.abs(lot.x + lot.w / 2 - view.cx) / (view.field * 0.5);
      Object.assign(lot, {
        rh, down: old[i]?.down ?? 0,
        // the battered order: a different building goes at each step of the tide
        breaks: -0.12 - 0.72 * rng.next(),
        turret: false, aim: -Math.PI / 2, shotT: rng.range(0, 1), flicker: rng.range(0, 6), away,
      });
    });
    // turrets go on the taller roofs, spread across both sides
    for (const side of [-1, 1]) {
      const roofs = lots.filter((l) => Math.sign(l.x + l.w / 2 - view.cx) === side && l.x > 4 && l.x + l.w < W - 4 && l.away > 0.35);
      const n = Math.min(roofs.length, W > 700 ? 3 : 2);
      for (let i = 0; i < n; i++) {
        const group = roofs.slice(Math.floor((i * roofs.length) / n), Math.floor(((i + 1) * roofs.length) / n));
        const lot = group.sort((a, b) => b.h - a.h)[0];
        lot.turret = true;
        lot.breaks = Math.min(lot.breaks, -0.45);
      }
    }
    strip = { whole: whole.canvas, broken: broken.canvas, h, dpr };
  }

  function puff(kind, x, y, o = {}) {
    if (puffs.length > 90) puffs.shift();
    const life = o.life ?? rand(0.7, 1.4);
    puffs.push({ kind, x, y, vx: o.vx ?? rand(-14, 14), vy: o.vy ?? rand(-34, -14), g: o.g ?? 0, life, max: life, size: (o.size ?? rand(10, 20)) * k, grow: o.grow ?? 1.2 });
  }
  function blast(x, y, n = 6, size = 26) {
    for (let i = 0; i < n; i++) {
      puff(i % 2 ? 'orange' : 'gold', x, y, { vx: rand(-70, 70) * k, vy: rand(-80, 20) * k, life: rand(0.3, 0.55), size: rand(size * 0.6, size) });
      puff('smoke', x, y, { vx: rand(-30, 30) * k, vy: rand(-50, -10) * k, life: rand(0.8, 1.4), size: rand(size * 0.5, size) });
    }
  }
  const bolt = (x0, y0, x1, y1, color) => { if (bolts.length < 16) bolts.push({ x0, y0, x1, y1, color, life: 0.14 }); };

  // What the scoreboard of the war just heard about.
  function handle(e, view) {
    if (!view) return;
    if (e.type === 'bossDie' || e.type === 'evolve') {
      cheer = 3;
      for (let i = 0; i < 5; i++) targetT = Math.min(targetT, 0.2);
    } else if (e.type === 'nuke') {
      for (const u of targets) u.hit ||= true;
      blast(view.cx, view.horizon * 0.7, 9, 60);
    } else if (e.type === 'hurt' && e.lost >= 6) {
      const open = lots.filter((l) => l.down < 0.2 && l.x > 0 && l.x < view.width);
      const lot = open[Math.floor(Math.random() * open.length)];
      if (lot) { blast(lot.x + lot.w / 2, view.horizon - lot.h, 4, 24); lot.breaks = Math.max(lot.breaks, -0.3); }
    } else if (e.type === 'recruit' && e.troop === 'mech') cheer = 2;
  }

  // ------------------------------------------------------------- drawing

  let ctx = null;
  function blit(s, x, y, scale = 1, rot = 0, sx = 1, sy = 1) {
    const q = k * scale;
    if (!rot) {
      const w = s.w * q * sx;
      ctx.drawImage(s.canvas, x - s.ox * q * sx, y - s.oy * q * sy, w, s.h * q * sy);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(q * sx, q * sy);
    ctx.drawImage(s.canvas, -s.ox, -s.oy, s.w, s.h);
    ctx.restore();
  }
  function flipped(s, x, y, scale, rot, sx, sy) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    blit(s, 0, y, scale, rot, sx, sy);
    ctx.restore();
  }
  function glow(sprites, color, x, y, w, h = w) {
    ctx.drawImage(sprites.glow[color], x - w / 2, y - h / 2, w, h);
  }

  function drawSign(view, text, dt, tide) {
    const band = LINES.findIndex(([max]) => tide < max);
    if (sign.band < 0 || Math.abs(sign.band - band) > 1) {
      // Big news travels fast: the slogan can change even mid-flight.
      sign.band = band;
      sign.text = LINES[band][1][sign.n++ % LINES[band][1].length];
    }
    sign.x += (12 * k + view.width * 0.022) * dt;
    if (sign.x > view.width + 90 * k || sign.x < -90 * k) {
      sign.x = -89 * k;
      sign.band = -1;
    }
    const y = view.horizon * 0.5 + Math.sin(t * 0.9) * 3 * k;
    blit(S.blimp, sign.x, y);
    text.draw(ctx, sign.text, sign.x, y - 27 * k, 17 * k, '#ffffff', 104 * k);
  }

  function drawUfo(view, sprites, id, x0, y0, cargo, beat, tide) {
    const p = at[id];
    if (p <= 0) return;
    const from = id === 'ufoA' ? -80 * k : view.width + 80 * k;
    const x = from + (x0 - from) * ease(p) + Math.sin(t * 0.8 + x0) * 10 * k;
    const y = y0 + Math.sin(t * 2.1 + x0) * 4 * k;
    const tilt = at.party > 0.5 ? Math.sin(beat * Math.PI) * 0.22 : Math.sin(t * 1.4 + x0) * 0.08;
    const steal = tide < -0.12 && p > 0.95;
    if (steal) {
      const loop = ((t + x0 * 0.013) % 4.6) / 4.6;
      const drop = view.horizon - y;
      if (loop < 0.75) {
        ctx.globalAlpha = clamp01(loop * 12) * clamp01((0.75 - loop) * 12) * (0.75 + 0.2 * Math.sin(t * 22));
        const q = drop / 100;
        ctx.drawImage(S.beam.canvas, x - 35 * k, y - 4 * k, 70 * k, 100 * q);
        ctx.globalAlpha = 1;
        const lift = ease(clamp01(loop / 0.7));
        const size = 0.95 * (1 - 0.75 * clamp01((loop - 0.55) / 0.15));
        blit(S[cargo], x, view.horizon + 8 * k - (drop + 2 * k) * lift, size, Math.sin(t * 3) * 0.5 + lift * 2.4);
      }
      // a gulp once the cow is aboard
      const gulp = loop > 0.7 && loop < 0.85 ? Math.sin(((loop - 0.7) / 0.15) * Math.PI) * 0.18 : 0;
      blit(S.ufo, x, y, 1, tilt, 1 + gulp, 1 - gulp);
    } else {
      blit(S.ufo, x, y, 1, tilt);
      if (p > 0.95 && Math.random() < 0.012) zap(view, x, y);
    }
    if (p > 0.9 && tide >= -0.3 && at.turrets > 0.9) aimAt.push({ x, y: y - 10 * k, hp: null });
  }
  function zap(view, x, y) {
    const lot = lots[Math.floor(Math.random() * lots.length)];
    if (Math.abs(lot.x - x) > 160 * k) return;
    const ty = view.horizon - lot.h * 0.8;
    bolt(x, y, lot.x + lot.w / 2, ty, '#ff5ad0');
    blast(lot.x + lot.w / 2, ty, 2, 16);
  }
  let aimAt = [];

  // While the turrets are winning, fresh UFOs keep volunteering.
  function drawTargets(view, sprites, dt, tide) {
    targetT -= dt;
    if (tide > 0.16 && targetT <= 0 && targets.length < (view.width > 700 ? 3 : 2)) {
      const side = Math.random() < 0.5 ? -1 : 1;
      targets.push({ x: side < 0 ? -50 * k : view.width + 50 * k, y: view.horizon * rand(0.42, 0.58), vx: -side * rand(46, 70) * k, vy: 0, hp: rand(4, 8), spin: 0, hit: false });
      targetT = rand(1.4, 3) - cheer * 0.3;
    }
    for (const u of targets) {
      u.x += u.vx * dt;
      if (u.hit) {
        u.vy += 130 * k * dt;
        u.y += u.vy * dt;
        u.spin += Math.sign(u.vx) * 7 * dt;
        if (Math.random() < dt * 26) puff('smoke', u.x, u.y - 12 * k, { size: rand(12, 22) });
        if (Math.random() < dt * 20) puff('orange', u.x, u.y - 12 * k, { size: rand(8, 16), life: 0.3 });
        if (u.y > view.horizon) { u.dead = true; blast(u.x, view.horizon - 4, 6, 34); }
      } else {
        u.y += Math.sin(t * 3 + u.vx) * 10 * dt * k;
        if (u.x > 20 * k && u.x < view.width - 20 * k) aimAt.push({ x: u.x, y: u.y - 10 * k, hp: u });
        if (u.x < -60 * k || u.x > view.width + 60 * k) u.dead = true;
        if (u.hp <= 0) { u.hit = true; blast(u.x, u.y - 10 * k, 4, 26); }
      }
      blit(S.ufo, u.x, u.y, 0.72, u.hit ? u.spin : Math.sin(t * 5) * 0.1);
    }
    for (let i = targets.length - 1; i >= 0; i--) if (targets[i].dead) targets.splice(i, 1);
  }

  function drawKaiju(view, x, beat, dt) {
    const p = at.kaiju;
    if (p <= 0) return;
    const y = view.horizon + (1 - ease(p)) * 135 * k;
    if (at.party > 0.5) {
      const hop = Math.abs(Math.sin(beat * Math.PI));
      const lean = Math.floor(beat) % 2 ? 1 : -1;
      (lean > 0 ? blit : flipped)(hop > 0.5 ? S.kaijuOpen : S.kaiju, x, y - hop * 12 * k, 1, lean * 0.1, 1 + 0.08 * (1 - hop), 0.94 + 0.1 * hop);
      return;
    }
    // Lunch: one tower, three bites, a burp, next tower.
    eat += dt * p;
    const cycle = eat % 6.4;
    const step = cycle < 4.8 ? cycle / 1.2 : 4;
    const bites = Math.min(3, Math.floor(step + 0.35));
    const chew = step < 4 ? step % 1 : 0;
    const open = step < 4 ? chew > 0.28 && chew < 0.62 : cycle > 5.3 && cycle < 5.8;
    const lunge = step < 4 ? Math.sin(clamp01((chew - 0.25) / 0.45) * Math.PI) : 0;
    if (bites !== chomp) {
      chomp = bites;
      if (bites) for (let i = 0; i < 7; i++) puff('dust', x + 44 * k, y - 78 * k, { vx: rand(-40, 60) * k, vy: rand(-60, 10) * k, g: 160, life: rand(0.4, 0.8), size: rand(6, 12) });
    }
    const stomp = Math.abs(Math.sin(t * 2.6));
    if (step < 4 && bites < 3) blit(S.towers[bites], x + (48 - 6 * lunge) * k, y - (22 + stomp * 2) * k, 0.72, 0.12 - 0.2 * lunge);
    blit(open ? S.kaijuOpen : S.kaiju, x, y, 1, lunge * 0.1 + Math.sin(t * 2.6) * 0.03, 1 + 0.03 * stomp, 1 - 0.03 * stomp);
    if (open && step >= 4 && Math.random() < dt * 24) puff('dust', x + 52 * k, y - 88 * k, { vx: rand(20, 50) * k, vy: rand(-16, 4) * k, size: rand(10, 18) });
  }

  function drawOctopus(view, x, beat) {
    const p = at.octopus;
    if (p <= 0) return;
    const y = view.horizon + (1 - ease(p)) * 120 * k;
    const party = at.party > 0.5;
    const shake = party ? Math.sin(beat * Math.PI) * 0.16 : Math.sin(t * 17) * 0.05 * (Math.sin(t * 1.7) > -0.2 ? 1 : 0);
    blit(S.octopus, x, y, 1, party ? -shake : shake * 0.6, 1 + Math.sin(t * 5) * 0.03, 1 - Math.sin(t * 5) * 0.03);
    blit(S.towers[0], x - 58 * k, y, 0.95, shake - 0.05);
    blit(S.octopusArms, x, y, 1, shake * 0.5);
    if (Math.abs(shake) > 0.04 && Math.random() < 0.06) puff('dust', x - 58 * k, y - 80 * k, { g: 200, vy: 0, size: rand(5, 9) });
  }

  // Parts drop in from above and fall away again if the tide turns.
  function part(s, x, y, p, up, flip, rot = 0, sx = 1, sy = 1) {
    if (p <= 0) return;
    const off = up ? (bounce(p) - 1) * 95 * k : (1 - p) ** 2 * 120 * k;
    ctx.globalAlpha = clamp01(p * 4);
    (flip ? flipped : blit)(s, x, y + off, 1, up ? rot : rot + (1 - p) * (flip ? -0.8 : 0.8), sx, sy);
    ctx.globalAlpha = 1;
  }
  function drawRobot(view, x, look, pose, beat, stages) {
    const [legs, torso, head] = stages;
    if (legs.p <= 0) return;
    const alive = head.p >= 1;
    const jig = alive ? Math.abs(Math.sin(beat * Math.PI)) * (pose === 'flex' ? 5 : 2) : 0;
    const lean = pose === 'punch' ? 0.1 : alive ? Math.sin(beat * Math.PI * 0.5) * 0.03 : 0;
    const y = view.horizon;
    const R = S.robots[look];
    const ty = y - (46 + jig * 0.4) * k;
    part(R.legs, x, y, legs.p, legs.up, false, 0, 1, 1 + jig * 0.008);
    if (torso.p <= 0) return;
    const sy = ty - 35 * k;
    const arms = torso.p;
    const swing = alive ? Math.sin(beat * Math.PI) * 0.16 : 0;
    const L = x - 35 * k;
    const Rr = x + (35 + lean * 40) * k;
    if (pose === 'flex') part(R.flex, L, sy - jig * k, arms, torso.up, true, 0);
    else part(R.arm, L, sy, arms, torso.up, false, 0.18 + swing);
    part(R.torso, x + lean * 20 * k, ty, torso.p, torso.up, false, lean);
    part(R.head, x + lean * 40 * k, ty - (42 + jig * 0.5) * k, head.p, head.up, false, lean);
    if (pose === 'flex') part(R.flex, Rr, sy - jig * k, arms, torso.up, false, 0);
    else if (pose === 'punch') part(R.arm, Rr, sy, arms, torso.up, false, -1.9, 1.1, 1.35);
    else if (pose === 'wind') part(R.arm, Rr, sy, arms, torso.up, false, 0.9);
    else part(R.arm, Rr, sy, arms, torso.up, false, -0.18 - swing);
  }

  // The lizard always comes back for more. [seconds] 0 rises, 1.5 gets hit.
  function drawFight(view, sprites, x, dt) {
    if (at.head < 1 || at.kaiju > 0) { fight = 0; landed = false; return 'idle'; }
    fight += dt;
    const cycle = fight % 7.5;
    if (cycle < 0.1) landed = false;
    const kx = x + 104 * k;
    if (cycle < 1.5) {
      const y = view.horizon + (1 - ease(clamp01(cycle / 0.6))) * 120 * k;
      flipped(Math.sin(t * 12) > 0 ? S.kaijuOpen : S.kaiju, kx, y, 0.82, Math.sin(t * 9) * 0.06);
      return cycle > 1.05 ? 'wind' : 'idle';
    }
    if (cycle < 3.4) {
      if (!landed) {
        landed = true;
        for (let i = 0; i < 8; i++) puff(i % 2 ? 'gold' : 'white', kx - 20 * k, view.horizon - 92 * k, { vx: rand(-130, 160) * k, vy: rand(-130, 60) * k, life: rand(0.25, 0.5), size: rand(10, 22) });
      }
      const f = (cycle - 1.5) / 1.9;
      const fx = kx + f * Math.min(view.width * 0.5, 330 * k);
      const fy = view.horizon - 50 * k - Math.sin(Math.min(1, f * 1.15) * Math.PI * 0.5) * view.horizon * 0.42;
      if (f < 0.94) flipped(S.kaijuOpen, fx, fy, 0.82 * (1 - f * 0.86), -f * 13);
      else {
        // and that was the last anyone saw of him. Until next time.
        ctx.globalCompositeOperation = 'lighter';
        const s = Math.sin(((f - 0.94) / 0.06) * Math.PI) * 60 * k;
        glow(sprites, 'white', fx, fy, s * 1.6, s * 0.28);
        glow(sprites, 'white', fx, fy, s * 0.28, s * 1.6);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (cycle < 1.78) blit(S.pow, kx - 18 * k, view.horizon - 88 * k, 0.6 + (cycle - 1.5) * 2.4, t * 0.6);
      return cycle < 2 ? 'punch' : 'flex';
    }
    return cycle < 5.6 || cheer > 0 ? 'flex' : 'idle';
  }

  function drawLots(view, sprites, dt, tide) {
    const { horizon } = view;
    const top = horizon - strip.h;
    let fires = 0;
    for (const lot of lots) {
      const want = tide < lot.breaks || (lot.down > 0 && tide < lot.breaks + 0.14) ? 1 : 0;
      const before = lot.down;
      lot.down = clamp01(lot.down + Math.sign(want - lot.down) * dt * (want ? 1.5 : 0.7));
      const moving = lot.down !== before;
      const cx = lot.x + lot.w / 2;
      if (want && before < 0.35 && lot.down >= 0.35) blast(cx, horizon - lot.h * 0.5, 3, 24);
      if (moving && Math.random() < dt * 16) puff('dust', cx + rand(-0.5, 0.5) * lot.w, horizon - 3, { size: rand(10, 18) });
      const sxp = (lot.x + MARGIN) * strip.dpr;
      const wp = Math.ceil(lot.w * strip.dpr);
      const jitter = moving && want ? rand(-1.5, 1.5) : 0;
      if (lot.down > 0.4) ctx.drawImage(strip.broken, sxp, 0, wp, strip.h * strip.dpr, lot.x, top, lot.w, strip.h);
      if (lot.down < 1) {
        const sink = lot.down * (lot.h + 14);
        ctx.drawImage(strip.whole, sxp, 0, wp, strip.h * strip.dpr, lot.x + jitter, top + sink, lot.w, strip.h);
      }
      if (lot.down >= 1 && fires < 7 && cx > 0 && cx < view.width && lot.flicker > 2.4) {
        fires++;
        lot.fire = true;
        if (Math.random() < dt * 1.6) puff('smoke', cx, horizon - lot.rh, { size: rand(12, 22), life: rand(1.4, 2.4), vy: rand(-34, -20) * k });
      } else lot.fire = false;
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const lot of lots) {
      if (!lot.fire) continue;
      const cx = lot.x + lot.w / 2;
      const f = 0.8 + 0.2 * Math.sin(t * 13 + lot.flicker) + 0.12 * Math.sin(t * 29 + lot.flicker * 2);
      glow(sprites, 'orange', cx, horizon - lot.rh * 0.8, lot.w * 1.1, 44 * k * f);
      glow(sprites, 'gold', cx + Math.sin(t * 9 + lot.flicker) * 2, horizon - lot.rh * 0.7, lot.w * 0.45, 26 * k * f);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawTurrets(view, dt) {
    const rise = ease(at.turrets);
    if (rise <= 0) return;
    for (const lot of lots) {
      if (!lot.turret || lot.down > 0.05) continue;
      const x = lot.x + lot.w / 2;
      const y = view.horizon - lot.h + (1 - rise) * 24 * k;
      let best = null;
      for (const g of aimAt) if (!best || Math.abs(g.x - x) < Math.abs(best.x - x)) best = g;
      const want = best ? Math.atan2(best.y - (y - 10 * k), best.x - x) : -Math.PI / 2 + Math.sin(t + x) * 0.5;
      lot.aim += (want - lot.aim) * Math.min(1, dt * 9);
      lot.shotT -= dt;
      const kick = clamp01((lot.shotT - 0.4) * 6) * 5 * k;
      blit(S.turretBarrel, x - Math.cos(lot.aim) * kick, y - 10 * k - Math.sin(lot.aim) * kick, 1, lot.aim);
      blit(S.turretBase, x, y);
      if (best && lot.shotT <= 0 && rise >= 1) {
        lot.shotT = rand(0.35, 0.75);
        bolt(x + Math.cos(lot.aim) * 26 * k, y - 10 * k + Math.sin(lot.aim) * 26 * k, best.x, best.y, '#8cf4ff');
        puff('cyan', best.x, best.y, { size: 14, life: 0.2, vy: 0 });
        if (best.hp) best.hp.hp -= 1;
      }
    }
  }

  function drawDome(view, sprites, dt) {
    if (at.dome <= 0) return;
    const grow = ease(at.dome);
    const w = Math.min(view.width * 0.98, view.field * 2.1) * (0.7 + 0.3 * grow);
    const h = view.horizon * 0.64 * grow;
    ctx.globalAlpha = at.dome * (0.72 + 0.14 * Math.sin(t * 2.2)) + (1 - domeHit) * 0.2;
    ctx.drawImage(S.dome.canvas, view.cx - w / 2, view.horizon - h, w, h);
    ctx.globalAlpha = 1;
    if (at.dome >= 1 && Math.random() < dt * 0.9) {
      const a = rand(0.2, 0.8) * Math.PI;
      const x = view.cx - Math.cos(a) * w * 0.5;
      const y = view.horizon - Math.sin(a) * h;
      bolt(x - Math.cos(a) * 90 * k, y - 80 * k, x, y, '#ff5ad0');
      for (let i = 0; i < 4; i++) puff('cyan', x, y, { vx: rand(-60, 60) * k, vy: rand(-50, 30) * k, life: 0.35, size: rand(10, 24) });
      domeHit = 0;
    }
    domeHit = Math.min(1, domeHit + dt * 3);
  }

  function drawParty(view, beat) {
    if (at.party <= 0) return;
    // disco lights, courtesy of the winners
    ctx.globalCompositeOperation = 'lighter';
    const colors = ['#ff2e93', '#19e3ff', '#ffd23f', '#3dff8f', '#a04bff'];
    const n = view.width > 700 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const x = (view.width * (i + 0.5)) / n;
      const a = Math.sin(t * 1.6 + i * 1.9) * 0.6;
      const len = view.horizon * 1.1;
      ctx.globalAlpha = at.party * (0.1 + 0.1 * (1 - (beat % 1)));
      ctx.fillStyle = colors[(i + Math.floor(beat)) % colors.length];
      ctx.beginPath();
      ctx.moveTo(x, view.horizon);
      ctx.lineTo(x + Math.sin(a - 0.12) * len, view.horizon - Math.cos(a - 0.12) * len);
      ctx.lineTo(x + Math.sin(a + 0.12) * len, view.horizon - Math.cos(a + 0.12) * len);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawPuffs(sprites, dt) {
    for (const f of puffs) {
      f.life -= dt;
      f.vy += f.g * dt * k;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].life <= 0) puffs.splice(i, 1);
    for (const pass of [0, 1]) {
      ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (const f of puffs) {
        const solid = f.kind === 'smoke' || f.kind === 'dust';
        if (solid === !!pass) continue;
        const age = 1 - f.life / f.max;
        const s = f.size * (1 + f.grow * age);
        ctx.globalAlpha = (1 - age) * (solid ? 0.8 : 1);
        ctx.drawImage(solid ? S[f.kind].canvas : sprites.glow[f.kind], f.x - s / 2, f.y - s / 2, s, s);
      }
    }
    for (const b of bolts) b.life -= dt;
    for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].life <= 0) bolts.splice(i, 1);
    ctx.lineCap = 'round';
    for (const b of bolts) {
      ctx.globalAlpha = clamp01(b.life / 0.14);
      for (const [w, color] of [[5 * k, b.color], [1.8 * k, '#ffffff']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(b.x0, b.y0);
        ctx.lineTo(b.x1, b.y1);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // `beat` counts beats of the soundtrack, so the whole city dances to it.
  function draw(target, view, dpr, w, dt, { sprites, text, beat }) {
    ctx = target;
    if (!S) bakeSpritesFor(view, dpr);
    const theme = themeFor(w.wave);
    const key = `${view.width}x${view.height}@${dpr}:${theme.sky}`;
    if (key !== stripKey) { buildStrip(view, dpr, theme); stripKey = key; }
    t += dt;
    cheer = Math.max(0, cheer - dt);
    const { tide } = w;
    for (const [id, act] of Object.entries(ACTS)) {
      const past = act.up ? tide > (on[id] ? act.off : act.on) : tide < (on[id] ? act.off : act.on);
      on[id] = past;
      at[id] = clamp01(at[id] + (past ? dt : -dt) / act.time);
    }
    // Wait for the other side to leave the stage.
    if (at.legs > 0 && !on.legs) at.kaiju = Math.min(at.kaiju, 0.02);
    if (at.second > 0 && !on.second) at.octopus = Math.min(at.octopus, 0.02);

    const { horizon, cx } = view;
    const side = Math.min(Math.max(view.field * 0.31, view.width * 0.22), view.width / 2 - 56 * k);
    const left = cx - side;
    const right = cx + side;
    aimAt = [];

    ctx.save();
    ctx.beginPath();
    ctx.rect(-MARGIN, -MARGIN, view.width + MARGIN * 2, horizon + MARGIN);
    ctx.clip();
    drawParty(view, beat);
    drawSign(view, text, dt, tide);
    // beside the monsters, toward the road on a phone and outward on a wide screen
    const wide = left > 190 * k;
    drawUfo(view, sprites, 'ufoA', wide ? left - 128 * k : left + 76 * k, horizon * 0.64, 'cow', beat, tide);
    drawUfo(view, sprites, 'ufoB', wide ? right + 142 * k : right - 88 * k, horizon * 0.5, 'taxi', beat, tide);
    if (at.crane > 0) {
      const y = horizon + (1 - ease(at.crane)) * 110 * k;
      for (const [x, flip] of [[left - 62 * k, 1], [right + 46 * k, -1]]) {
        (flip > 0 ? blit : flipped)(S.crane, x, y, 0.95);
        const reach = 20 + 24 * (0.5 + 0.5 * Math.sin(t * 0.7 + x));
        blit(S.girder, x + flip * reach * k, y - (52 + 12 * Math.sin(t * 0.9 + x)) * k, 0.75, Math.sin(t * 2 + x) * 0.16);
      }
    }
    drawTargets(view, sprites, dt, tide);
    drawDome(view, sprites, dt);
    drawKaiju(view, left, beat, dt);
    drawOctopus(view, right + 18 * k, beat);
    drawLots(view, sprites, dt, tide);
    drawTurrets(view, dt);
    const base = k;
    k *= 1.2; // giant means giant
    const pose = drawFight(view, sprites, left, dt);
    const stage = (id) => ({ p: at[id], up: on[id] });
    drawRobot(view, left, 'blue', pose, beat, [stage('legs'), stage('torso'), stage('head')]);
    // The gold one arrives in one piece, off the shelf, and mostly poses.
    const second = stage('second');
    drawRobot(view, right, 'gold', Math.floor(beat / 8) % 2 || cheer > 0 ? 'flex' : 'idle', beat + 0.5, [second, second, second]);
    k = base;
    drawPuffs(sprites, dt);
    ctx.restore();
  }

  return { draw, handle, reset, resize: bakeSpritesFor };
}
