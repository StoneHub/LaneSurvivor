import { ROAD, ENEMIES, squadRadius } from '../sim/config.js';
import { gateLabel, gateValue, isBlue, isMaxed } from '../sim/gates.js';
import { dronePosition, mechPosition } from '../sim/world.js';
import { TROOP_IDS, troopName } from '../sim/troops.js';
import { createView } from './view.js';
import { bakeSprites } from './sprites.js';
import { createText, shortNumber } from './text.js';
import { createBackground } from './background.js';
import { createCity } from './city.js';
import { createParticles } from './particles.js';
import { C, themeFor } from './palette.js';

const TAU = Math.PI * 2;
const MAX_SOLDIERS = 70;
const MAX_NUMBERS = 46;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const SPLAT = {
  grunt: ['pink', 'pink', 'white'], runner: ['orange', 'gold', 'white'], splitter: ['purple', 'white'],
  brute: ['red', 'orange', 'gold'], tnt: ['orange', 'gold', 'red'], crate: ['purple', 'gold', 'white'],
  mini: ['pink', 'gold', 'white', 'orange'], mega: ['red', 'gold', 'white', 'orange'],
};
const BULLET = {
  blaster: { outer: 'rgba(25,227,255,0.38)', core: '#e9fdff', w: 10, len: 105 },
  spread: { outer: 'rgba(61,255,143,0.38)', core: '#eafff2', w: 10, len: 80 },
  mech: { outer: 'rgba(255,210,63,0.5)', core: '#fff6c9', w: 8, len: 62 },
  drone: { outer: 'rgba(255,210,63,0.45)', core: '#fffbe0', w: 6, len: 50 },
  evolved: { outer: 'rgba(255,170,40,0.5)', core: '#fff7d6', w: 11, len: 96 },
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const text = createText();
  const background = createBackground();
  const city = createCity();
  const particles = createParticles();
  let view = null;
  let sprites = null;
  let vignette = null;
  let dpr = 1;
  let quality = 1;
  let time = 0;

  const opts = { shake: 1, numbers: true, beat: null };
  const fx = { trauma: 0, zoom: 0, flash: 0, flashColor: '#ffffff', hurt: 0, squadPop: 0, muzzle: 0, slamGlow: [], block: 0 };
  const snipes = [];
  const numbers = [];
  const floats = [];
  const pops = [];
  const ragdolls = [];
  const gatePulse = new Map();
  const soldiers = Array.from({ length: MAX_SOLDIERS }, () => ({ x: 0, seed: Math.random() * 6 }));

  function resize(force = false) {
    const W = Math.max(1, canvas.clientWidth);
    const H = Math.max(1, canvas.clientHeight);
    const nextDpr = Math.max(0.75, Math.min(2, window.devicePixelRatio || 1) * quality);
    if (!force && view && view.width === W && view.height === H && dpr === nextDpr) return;
    dpr = nextDpr;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    view = createView(W, H);
    sprites = bakeSprites(view.unit * dpr * 1.2, ENEMIES);
    city.resize(view, dpr);
    text.bakeGlyphs();
    vignette = document.createElement('canvas');
    vignette.width = 96;
    vignette.height = 160;
    const v = vignette.getContext('2d');
    v.scale(96 / 160, 1);
    const g = v.createRadialGradient(80, 80, 40, 80, 80, 104);
    g.addColorStop(0, 'rgba(255,20,60,0)');
    g.addColorStop(1, 'rgba(255,20,60,0.95)');
    v.fillStyle = g;
    v.fillRect(0, 0, 160, 160);
  }

  const shake = (amount) => { fx.trauma = Math.min(1, fx.trauma + amount); };
  const flash = (color, amount) => { fx.flashColor = color; fx.flash = Math.max(fx.flash, amount); };

  function float(str, x, y, size, color, life = 0.9) {
    if (floats.length > 14) floats.shift();
    // Keep it on screen, and above whatever was said a moment ago.
    const half = Math.min(view.field * 0.45, str.length * size * 0.29);
    x = Math.max(half, Math.min(view.width - half, x));
    for (const f of floats) if (f.max - f.life < 0.3 && Math.abs(f.y - y) < size * 0.8 && Math.abs(f.x - x) < half) y = f.y - size * 0.95;
    floats.push({ str, x, y, size, color, life, max: life });
  }

  function damageNumber(e) {
    if (!opts.numbers || (e.quiet && numbers.length > 24)) return;
    const recent = numbers.find((n) => n.id === e.id && n.age < 0.13);
    if (recent) {
      recent.value += e.dmg;
      recent.crit ||= e.crit;
      return;
    }
    if (numbers.length >= MAX_NUMBERS) numbers.shift();
    const s = view.scale(e.z) * view.unit;
    numbers.push({
      id: e.id, value: e.dmg, crit: e.crit, age: 0,
      x: view.x(e.x, e.z) + (Math.random() - 0.5) * e.r * s,
      y: view.y(e.z) - e.r * 2.1 * s,
      vx: (Math.random() - 0.5) * 50, size: Math.max(11, Math.min(26, 24 * s)) * (e.crit ? 1.5 : 1),
    });
  }

  // ---------------------------------------------------------------- events

  function handle(e, w) {
    const px = (x, z) => view.x(x, z);
    const py = (z) => view.y(z);
    const u = view.unit;
    city.handle(e, view);
    switch (e.type) {
      case 'shoot':
        fx.muzzle = 0.05;
        if (e.weapon === 'rocket') shake(0.08);
        break;
      case 'hit': {
        damageNumber(e);
        if (e.quiet) break;
        const s = view.scale(e.z) * u;
        particles.burst(px(e.x, e.z), py(e.z) - e.r * s, e.crit ? 5 : 2, {
          speed: 230 * s + 60, life: 0.22, size: 5, colors: e.crit ? 'gold' : ['cyan', 'white'], kind: 'spark', angle: -Math.PI / 2, arc: 3.4,
        });
        break;
      }
      case 'kill': {
        const s = view.scale(e.z) * u;
        const x = px(e.x, e.z);
        const y = py(e.z) - e.r * s;
        const colors = SPLAT[e.enemy];
        const big = e.r > 30;
        if (pops.length > 40) pops.shift();
        pops.push({ type: e.enemy, x, y: py(e.z), s, life: 0.13, max: 0.13 });
        particles.burst(x, y, big ? 16 : 6, { speed: 420 * s, life: 0.5, size: (big ? 13 : 9) * Math.max(0.5, s), colors, kind: 'chunk', gravity: 700 * s });
        particles.burst(x, y, big ? 10 : 4, { speed: 320 * s, life: 0.35, size: 14 * Math.max(0.5, s), colors });
        if (big) { particles.ring(x, y, 120 * s, colors[0]); shake(0.16); }
        break;
      }
      case 'explode': {
        const s = view.scale(e.z) * u;
        const x = px(e.x, e.z);
        const y = py(e.z) - 14 * s;
        const colors = e.kind === 'nukelet' ? ['pink', 'gold', 'green', 'cyan'] : ['orange', 'gold', 'white', 'red'];
        particles.burst(x, y, e.kind === 'tnt' ? 26 : 10, { speed: e.radius * 5 * s, life: 0.45, size: 24 * s, colors });
        particles.burst(x, y, e.kind === 'tnt' ? 14 : 5, { speed: e.radius * 7 * s, life: 0.4, size: 8, colors, kind: 'spark' });
        particles.ring(x, y, e.radius * s, colors[0], 0.35);
        shake(e.kind === 'tnt' ? 0.32 : 0.06);
        break;
      }
      case 'gateHit':
        if (e.changed || e.flipped) gatePulse.set(`${e.row}:${e.side}`, e.flipped ? 1.6 : 1);
        if (Math.random() < 0.5 || e.flipped) {
          particles.burst(px(e.x, e.z), py(e.z) - 34 * view.scale(e.z) * u, e.flipped ? 26 : 2, {
            speed: e.flipped ? 420 : 160, life: 0.35, size: e.flipped ? 13 : 5, colors: e.flipped ? ['blue', 'cyan', 'white'] : ['white', 'cyan'], kind: e.flipped ? 'glow' : 'spark',
          });
        }
        if (e.flipped) shake(0.12);
        break;
      case 'sideGateHit': {
        const s = view.scale(e.z) * u;
        const hx = px(e.x, e.z);
        const hy = py(e.z) - 34 * s;
        if (e.style === 'vault' && e.dmg) {
          damageNumber({ id: -e.id, x: e.x, z: e.z, r: 12, dmg: e.dmg, crit: e.crit, quiet: false });
          gatePulse.set(`sg:${e.id}`, 0.7);
          particles.burst(hx, hy, e.crit ? 6 : 3, {
            speed: 260 * s + 70, life: 0.32, size: (e.crit ? 10 : 7) * Math.max(0.5, s),
            colors: e.crit ? ['gold', 'white', 'red'] : ['red', 'orange', 'white'], kind: 'chunk', gravity: 780 * s,
          });
        } else if (e.changed) {
          gatePulse.set(`sg:${e.id}`, 1.15);
          particles.burst(hx, hy, 5, { speed: 220 * s + 60, life: 0.28, size: 7, colors: ['cyan', 'white', 'blue'], kind: 'spark' });
        }
        break;
      }
      case 'vaultCrack': {
        const s = view.scale(e.z) * u;
        const cx = px(e.x, e.z);
        const cy = py(e.z) - 36 * s;
        particles.burst(cx, cy, 24, { speed: 520 * s + 120, life: 0.58, size: 12 * Math.max(0.55, s), colors: ['red', 'orange', 'white'], kind: 'chunk', gravity: 880 * s });
        particles.burst(cx, cy, 18, { speed: 440 * s + 100, life: 0.45, size: 15 * Math.max(0.55, s), colors: e.gold ? ['gold', 'white', 'cyan'] : ['cyan', 'blue', 'white'] });
        particles.ring(cx, cy, 125 * s + 25, e.gold ? 'gold' : 'cyan', 0.4);
        float('CRACKED!', cx, cy - 42 * s, 32 * u + 8, e.gold ? C.gold : '#8fe6ff', 0.85);
        shake(0.24);
        break;
      }
      case 'sideGatePass': {
        const x = px(e.x, 0);
        const y = py(0);
        if (!e.opened) {
          particles.burst(x, y - 34 * u, 16, { speed: 440, life: 0.45, size: 10, colors: ['red', 'orange', 'white'], kind: 'chunk', gravity: 840 });
          float('SEALED!', x, y - 115 * u, 36 * u + 8, '#ff8a9a', 0.85);
          shake(0.22);
          break;
        }
        const colors = e.gold ? ['gold', 'white', 'cyan'] : ['blue', 'cyan', 'white'];
        const big = e.style === 'vault' || e.gold;
        particles.burst(x, y - 36 * u, big ? 34 : 12, { speed: big ? 600 : 380, life: big ? 0.55 : 0.35, size: big ? 14 : 10, colors });
        if (big) {
          particles.burst(x, y - 36 * u, 14, { speed: 520, life: 0.65, size: 11, colors, kind: 'chunk', gravity: 880 });
          particles.ring(px(w.player.x, 0), y, 150 * u, e.gold ? 'gold' : 'cyan', 0.48);
          flash(e.gold ? C.gold : C.blue, 0.24);
          fx.zoom = Math.max(fx.zoom, 0.04);
          shake(0.16);
        }
        fx.squadPop = Math.max(fx.squadPop, big ? 1 : 0.72);
        if (e.kind === 'recruit' || e.kind === 'pickup') break;
        const label = e.kind === 'weapon' ? `${e.label.big}!` : e.label.big;
        float(label, x, y - (big ? 132 : 102) * u, (big ? 46 : 32) * u + 10, e.gold ? C.gold : '#8fe6ff', big ? 1.1 : 0.65);
        break;
      }
      case 'gatePass': {
        const x = px(e.side ? 100 : -100, 0);
        const y = py(0);
        const colors = e.blue ? ['blue', 'cyan', 'white'] : ['red', 'orange', 'white'];
        particles.burst(x, y - 40 * u, 34, { speed: 620, life: 0.6, size: 14, colors });
        particles.burst(x, y - 40 * u, 16, { speed: 560, life: 0.7, size: 11, colors, kind: 'chunk', gravity: 900 });
        particles.ring(px(w.player.x, 0), y, 150 * u, colors[0], 0.5);
        if (e.kind === 'recruit' && e.blue) { flash(C.blue, 0.22); fx.squadPop = 1; break; } // the recruit event says who joined
        const label = e.kind === 'weapon' ? (e.blue ? `${e.label.big}!` : 'STILL LOCKED!') : e.label.big;
        float(label, px(w.player.x, 0), y - 130 * u, 46 * u + 12, e.blue ? '#8fe6ff' : '#ff8a9a', 1.1);
        flash(e.blue ? C.blue : C.red, 0.22);
        fx.zoom = Math.max(fx.zoom, e.blue ? 0.035 : 0);
        fx.squadPop = 1;
        shake(e.blue ? 0.12 : 0.3);
        break;
      }
      case 'hurt': {
        fx.hurt = Math.min(1, fx.hurt + 0.35 + e.lost * 0.05);
        shake(Math.min(0.5, 0.14 + e.lost * 0.03));
        const n = Math.min(9, e.lost);
        for (let i = 0; i < n && ragdolls.length < 30; i++) {
          ragdolls.push({ x: px(w.player.x, 0) + (Math.random() - 0.5) * 70 * u, y: py(0), vx: (Math.random() - 0.5) * 460, vy: -380 - Math.random() * 320, a: 0, spin: (Math.random() - 0.5) * 18, life: 0.9 });
        }
        float(`-${e.lost}`, px(w.player.x, 0) + 40 * u, py(0) - 90 * u, 34 * u + 8, '#ff5c74', 0.7);
        break;
      }
      case 'bite':
        particles.burst(px(e.x, e.z), py(e.z) - 16 * u, 12, { speed: 340, life: 0.35, size: 12, colors: SPLAT[e.enemy] });
        break;
      case 'slam':
        for (const lane of e.lanes) fx.slamGlow.push({ lane, life: 0.4 });
        for (const lane of e.lanes) {
          const lx = -ROAD.half + (lane + 0.5) * ROAD.laneWidth;
          for (const z of [0, 160, 340]) particles.burst(px(lx, z), py(z), 12, { speed: 520 * view.scale(z), life: 0.45, size: 18, colors: ['red', 'orange', 'gold'], angle: -Math.PI / 2, arc: 1.6 });
        }
        shake(0.55);
        break;
      case 'bossSpawn': shake(0.4); flash(C.red, 0.35); break;
      case 'bossDie': {
        const x = px(e.x, e.z);
        const y = py(e.z) - e.r * view.scale(e.z) * u;
        particles.burst(x, y, 90, { speed: 900, life: 1.1, size: 26, colors: ['gold', 'pink', 'orange', 'white'] });
        particles.burst(x, y, 60, { speed: 800, life: 1.2, size: 16, colors: ['pink', 'red', 'gold'], kind: 'chunk', gravity: 800 });
        for (let i = 0; i < 3; i++) particles.ring(x, y, (130 + i * 120) * u, ['white', 'gold', 'pink'][i], 0.5 + i * 0.2);
        flash('#ffffff', 0.9);
        fx.zoom = 0.1;
        shake(1);
        break;
      }
      case 'nuke':
        flash('#ffffff', 0.85);
        shake(0.9);
        particles.ring(view.cx, py(300), view.field * 0.9, 'orange', 0.8);
        break;
      case 'recruit': {
        const x = px(w.player.x, 0);
        float(`+${e.n} ${troopName(e.troop, e.n)}!`, x, py(0) - 138 * u, 40 * u + 11, '#8fe6ff', 1.25);
        particles.burst(x, py(0) - 20 * u, 26, { speed: 460, life: 0.6, size: 13, colors: ['cyan', 'white', 'gold'], angle: -Math.PI / 2, arc: 2.4 });
        particles.ring(x, py(0), 120 * u, 'cyan', 0.45);
        fx.squadPop = 1;
        break;
      }
      case 'block':
        fx.block = 1;
        particles.burst(px(e.x, 0), py(0) - 40 * u, 8, { speed: 360, life: 0.3, size: 7, colors: ['cyan', 'white'], kind: 'spark', angle: -Math.PI / 2, arc: 2.6 });
        break;
      case 'snipe':
        if (snipes.length < 8) snipes.push({ x0: px(w.player.x, 0), x1: px(e.x, e.z), y1: py(e.z) - e.r * view.scale(e.z) * u, life: 0.16 });
        break;
      case 'regen':
        particles.burst(px(w.player.x, 0), py(0) - 20 * u, 5, { speed: 130, life: 0.6, size: 10, colors: 'green', angle: -Math.PI / 2, arc: 1 });
        break;
      case 'shieldPop':
        particles.ring(px(e.x, 0), py(0) - 14 * u, 110 * u, 'cyan', 0.45);
        particles.burst(px(e.x, 0), py(0) - 20 * u, 26, { speed: 460, life: 0.5, size: 12, colors: ['cyan', 'white'] });
        shake(0.2);
        break;
      case 'evolve':
        flash(C.gold, 0.8);
        fx.zoom = 0.12;
        shake(0.6);
        particles.burst(px(w.player.x, 0), py(0) - 30 * u, 80, { speed: 760, life: 1, size: 20, colors: ['gold', 'white', 'orange'] });
        break;
      case 'levelUp':
        particles.ring(px(w.player.x, 0), py(0), 170 * u, 'green', 0.6);
        particles.burst(px(w.player.x, 0), py(0), 26, { speed: 520, life: 0.7, size: 14, colors: ['green', 'white'], angle: -Math.PI / 2, arc: 1.4 });
        break;
      case 'pickup':
        flash(C.gold, 0.25);
        fx.squadPop = 1;
        float({ magnet: 'VACUUM!', nuke: 'NUKE!', overdrive: 'OVERDRIVE!', recruits: 'RECRUITS!' }[e.kind], px(w.player.x, 0), py(0) - 130 * u, 40 * u + 10, C.gold, 1.1);
        break;
      case 'gem':
        if (Math.random() < 0.5) particles.burst(px(w.player.x, 0), py(0) - 24 * u, 2, { speed: 150, life: 0.3, size: 9, colors: 'green' });
        break;
      case 'revive':
        flash(C.cyan, 0.8);
        fx.hurt = 0;
        for (let i = 0; i < 3; i++) particles.ring(px(w.player.x, 0), py(0), (120 + i * 90) * u, 'cyan', 0.5 + i * 0.2);
        break;
      case 'over': shake(1); flash(C.red, 0.7); break;
      default:
    }
  }

  // ---------------------------------------------------------------- drawing

  function sprite(spr, x, y, k, sx = 1, sy = 1) {
    const w = spr.w * k * sx;
    const h = spr.h * k * sy;
    ctx.drawImage(spr.canvas, x - w / 2, y - h, w, h);
  }

  function shadow(x, y, r) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.34, 0, 0, TAU);
    ctx.fill();
  }

  function laneQuad(lane, z0, z1) {
    const x0 = -ROAD.half + lane * ROAD.laneWidth + 4;
    const x1 = x0 + ROAD.laneWidth - 8;
    ctx.beginPath();
    ctx.moveTo(view.x(x0, z0), view.y(z0));
    ctx.lineTo(view.x(x1, z0), view.y(z0));
    ctx.lineTo(view.x(x1, z1), view.y(z1));
    ctx.lineTo(view.x(x0, z1), view.y(z1));
    ctx.closePath();
  }

  function drawSlams(w) {
    for (const s of w.slams) {
      const t = Math.min(1, s.t / s.delay);
      const blink = 0.5 + 0.5 * Math.sin(s.t * (14 + t * 26));
      for (const lane of s.lanes) {
        laneQuad(lane, -150, 560);
        ctx.fillStyle = `rgba(255,43,78,${0.16 + 0.22 * blink})`;
        ctx.fill();
        ctx.strokeStyle = '#ff5c74';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        laneQuad(lane, 560 - 710 * t, 560);
        ctx.fillStyle = 'rgba(255,90,54,0.4)';
        ctx.fill();
        const lx = -ROAD.half + (lane + 0.5) * ROAD.laneWidth;
        text.draw(ctx, '!', view.x(lx, 130), view.y(130), (62 + 14 * blink) * view.unit, '#ffd23f');
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const g of fx.slamGlow) {
      laneQuad(g.lane, -150, 560);
      ctx.fillStyle = `rgba(255,140,80,${(g.life / 0.4) * 0.8})`;
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  const GATE_H = 82;
  function drawGateRow(row) {
    if (row.done) return;
    const s = view.scale(row.z) * view.unit;
    const y = view.y(row.z);
    const fade = Math.min(1, (ROAD.spawnZ - row.z) / 120 + 0.1);
    row.pair.forEach((gate, side) => {
      const key = `${row.id}:${side}`;
      const pulse = gatePulse.get(key) ?? 0;
      const blue = isBlue(gate);
      const maxed = isMaxed(gate);
      const x0 = view.x(side ? 7 : -ROAD.half + 3, row.z);
      const x1 = view.x(side ? ROAD.half - 3 : -7, row.z);
      const grow = pulse * 4 * s;
      const h = GATE_H * s + grow;
      const w = x1 - x0;
      const main = blue ? C.blue : C.red;
      ctx.globalAlpha = fade;
      const g = ctx.createLinearGradient(0, y - h, 0, y);
      g.addColorStop(0, blue ? 'rgba(31,162,255,0.72)' : 'rgba(255,43,78,0.72)');
      g.addColorStop(1, blue ? 'rgba(25,227,255,0.28)' : 'rgba(255,90,54,0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y - h, w, h);
      // scanlines sliding up the panel
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      const step = h / 5;
      for (let i = 0; i < 5; i++) {
        const ly = y - ((i * step + time * 40 * s) % h);
        ctx.fillRect(x0, ly - step * 0.22, w, step * 0.22);
      }
      if (pulse > 0) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(0.75, pulse * 0.45)})`;
        ctx.fillRect(x0, y - h, w, h);
      }
      // glow frame
      ctx.strokeStyle = `${main}66`;
      ctx.lineWidth = 9 * s;
      ctx.strokeRect(x0, y - h, w, h);
      ctx.strokeStyle = blue ? '#a8ecff' : '#ffb3bf';
      ctx.lineWidth = Math.max(1.2, 2.6 * s);
      ctx.strokeRect(x0, y - h, w, h);
      ctx.fillStyle = main;
      const post = 7 * s;
      for (const px of [x0, x1]) ctx.fillRect(px - post / 2, y - h - 5 * s, post, h + 8 * s);

      const label = gateLabel(gate);
      const mid = (x0 + x1) / 2;
      // the recruits wait on top of their gate
      if (gate.kind === 'recruit') {
        const mech = gate.troop === 'mech';
        for (let i = 0; i < gate.max; i++) {
          const ready = i < gateValue(gate);
          const hop = ready ? Math.abs(Math.sin(time * 9 + i)) * 7 * s : 0;
          ctx.globalAlpha = fade * (ready ? 1 : 0.55);
          sprite(sprites.soldier[gate.troop], mid + (i - (gate.max - 1) / 2) * 34 * s, y - h - hop, s * (mech ? 0.85 : 1.15));
        }
        ctx.globalAlpha = fade;
      }
      const isGun = gate.kind === 'weapon';
      text.draw(ctx, label.big, mid, y - h * (isGun ? 0.64 : 0.62), (isGun ? 38 : 50) * s * (1 + pulse * 0.22), '#ffffff', w * 0.9);
      text.draw(ctx, maxed && !isGun ? `${label.small} MAX` : label.small, mid, y - h * 0.27, 21 * s, maxed ? C.gold : '#ffffff', w * 0.88);
      // how much more shooting it will take
      if (!maxed) {
        const done = isGun ? gate.charge / gate.lock : (gateValue(gate) - gate.start) / (gate.max - gate.start);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x0 + w * 0.12, y - h * 0.1, w * 0.76, 5 * s);
        ctx.fillStyle = blue ? '#c9f6ff' : C.gold;
        ctx.fillRect(x0 + w * 0.12, y - h * 0.1, w * 0.76 * Math.max(0, Math.min(1, done)), 5 * s);
      }
      ctx.globalAlpha = 1;
    });
  }

  // Single-lane side powerups: armored HP pedestals ("vault") and rapid-fire
  // stacked "+1" conveyor chains ("chain"). No per-frame gradients for 60 FPS.
  function drawSideGate(sg) {
    if (sg.done) return;
    const s = view.scale(sg.z) * view.unit;
    const y = view.y(sg.z);
    const fade = Math.min(1, (ROAD.spawnZ + 220 - sg.z) / 140 + 0.15);
    if (fade <= 0.1) return;
    const x0 = view.x(sg.x - sg.halfW, sg.z);
    const x1 = view.x(sg.x + sg.halfW, sg.z);
    const w = x1 - x0;
    const mid = (x0 + x1) / 2;
    const pulse = gatePulse.get(`sg:${sg.id}`) ?? 0;
    const label = gateLabel(sg.gate);
    ctx.globalAlpha = fade;

    if (sg.style === 'vault' && sg.armor > 0) {
      const hpFrac = Math.max(0, sg.armor / Math.max(1, sg.maxArmor));
      const pedH = 54 * s;
      const capH = 10 * s;
      const hitBump = sg.flash > 0 ? 3 * s : 0;
      const py = y - pedH - hitBump;

      // Ground shadow + crumbling rubble chunks once damaged.
      shadow(mid, y + 2 * s, w * 0.54);
      // 3D top cap of the red pedestal
      ctx.fillStyle = sg.flash > 0 ? '#ffb3c0' : '#ff4d6a';
      ctx.fillRect(x0 + 3 * s, py - capH, w - 6 * s, capH);
      // Main crimson armored face
      ctx.fillStyle = sg.flash > 0 ? '#ff6a84' : '#c81434';
      ctx.fillRect(x0, py, w, pedH);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x0, py, w, 6 * s);
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = Math.max(1.4, 2.6 * s);
      ctx.strokeRect(x0, py, w, pedH);
      ctx.strokeStyle = '#ff8096';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.strokeRect(x0 + 2 * s, py + 2 * s, w - 4 * s, pedH - 4 * s);

      // Damage cracks & rubble blocks at the base as you chew through it.
      if (hpFrac < 0.75) {
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = Math.max(1.2, 2.2 * s);
        ctx.beginPath();
        ctx.moveTo(x0 + w * 0.18, py + pedH * 0.18);
        ctx.lineTo(x0 + w * 0.34, py + pedH * 0.44);
        ctx.lineTo(x0 + w * 0.24, py + pedH * 0.72);
        if (hpFrac < 0.42) {
          ctx.moveTo(x0 + w * 0.82, py + pedH * 0.22);
          ctx.lineTo(x0 + w * 0.64, py + pedH * 0.52);
          ctx.lineTo(x0 + w * 0.76, py + pedH * 0.82);
        }
        ctx.stroke();
        // Rubble pile at the feet of the pedestal
        ctx.fillStyle = '#c8d0df';
        const rubble = hpFrac < 0.42 ? 4 : 2;
        for (let i = 0; i < rubble; i++) {
          const rx = x0 + w * (0.14 + i * 0.22);
          const rw = (9 + (i % 2) * 4) * s;
          const rh = (7 + (i % 3) * 3) * s;
          ctx.fillRect(rx, y - rh, rw, rh);
          ctx.strokeRect(rx, y - rh, rw, rh);
        }
      }

      // Big bold HP countdown on the pedestal face.
      text.draw(ctx, shortNumber(Math.ceil(sg.armor)), mid, py + pedH * 0.48, 34 * s * (1 + pulse * 0.18), '#ffffff', w * 0.86);
      // Thin HP bar along the bottom of the pedestal.
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x0 + w * 0.1, y - 9 * s, w * 0.8, 5 * s);
      ctx.fillStyle = '#ff9cb0';
      ctx.fillRect(x0 + w * 0.1, y - 9 * s, w * 0.8 * hpFrac, 5 * s);

      // Gleaming Reward Signboard perched on top of the pedestal!
      const signH = 44 * s;
      const signY = py - capH - signH - 2 * s;
      const trim = sg.gold ? C.gold : '#a8ecff';
      ctx.fillStyle = sg.gold ? 'rgba(34,20,6,0.92)' : 'rgba(10,24,52,0.92)';
      ctx.fillRect(x0 - 2 * s, signY, w + 4 * s, signH);
      ctx.fillStyle = sg.gold ? 'rgba(255,210,63,0.22)' : 'rgba(140,235,255,0.22)';
      ctx.fillRect(x0 - 2 * s, signY, w + 4 * s, signH * 0.35);
      ctx.strokeStyle = trim;
      ctx.lineWidth = Math.max(1.5, 2.8 * s);
      ctx.strokeRect(x0 - 2 * s, signY, w + 4 * s, signH);
      if (sg.gate.kind === 'recruit') {
        const mech = sg.gate.troop === 'mech';
        for (let i = 0; i < sg.gate.max; i++) {
          const hop = Math.abs(Math.sin(time * 8 + i)) * 5 * s;
          sprite(sprites.soldier[sg.gate.troop], mid + (i - (sg.gate.max - 1) / 2) * 26 * s, signY - hop, s * (mech ? 0.72 : 0.95));
        }
      }
      text.draw(ctx, label.big, mid, signY + signH * 0.42, 31 * s, sg.gold ? C.gold : '#ffffff', w * 0.92);
      text.draw(ctx, label.small, mid, signY + signH * 0.79, 14 * s, '#ffffff', w * 0.92);
      ctx.globalAlpha = 1;
      return;
    }

    // Unlocked vault portal OR conveyor chain gate.
    const isChain = sg.style === 'chain';
    const isGold = sg.gold;
    const h = (isChain ? (isGold ? 66 : 54) : 82) * s + pulse * 4 * s;
    const main = isGold ? C.gold : C.blue;
    ctx.fillStyle = isGold ? 'rgba(255,186,28,0.74)' : isChain ? 'rgba(22,165,255,0.78)' : 'rgba(26,184,255,0.68)';
    ctx.fillRect(x0, y - h, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(x0, y - h, w, h * 0.22);
    if (pulse > 0 || sg.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.65, Math.max(pulse * 0.4, sg.flash * 5))})`;
      ctx.fillRect(x0, y - h, w, h);
    }
    ctx.strokeStyle = isGold ? '#fff3b0' : '#a8ecff';
    ctx.lineWidth = Math.max(1.3, 2.5 * s);
    ctx.strokeRect(x0, y - h, w, h);
    ctx.fillStyle = main;
    const post = 5.5 * s;
    for (const px of [x0, x1]) ctx.fillRect(px - post / 2, y - h - 4 * s, post, h + 6 * s);

    if (sg.gate.kind === 'recruit') {
      const mech = sg.gate.troop === 'mech';
      for (let i = 0; i < sg.gate.max; i++) {
        const hop = Math.abs(Math.sin(time * 9 + i)) * 6 * s;
        sprite(sprites.soldier[sg.gate.troop], mid + (i - (sg.gate.max - 1) / 2) * 26 * s, y - h - hop, s * (mech ? 0.78 : 1.0));
      }
    }
    if (isChain && !isGold) {
      text.draw(ctx, label.big, mid, y - h * 0.48, 38 * s * (1 + pulse * 0.24), '#ffffff', w * 0.88);
    } else {
      const isGun = sg.gate.kind === 'weapon';
      text.draw(ctx, label.big, mid, y - h * 0.62, (isGun ? 28 : 40) * s * (1 + pulse * 0.2), '#ffffff', w * 0.9);
      text.draw(ctx, label.small, mid, y - h * 0.26, 16 * s, isGold ? '#fff8d6' : C.gold, w * 0.9);
    }
    ctx.globalAlpha = 1;
  }

  function drawEnemy(e) {
    const s = view.scale(e.z) * view.unit;
    const x = view.x(e.x, e.z);
    const y = view.y(e.z);
    const fade = Math.min(1, (ROAD.spawnZ + 40 - e.z) / 160 + 0.15);
    if (fade <= 0.15 && !e.def.boss) return;
    ctx.globalAlpha = fade;
    shadow(x, y, e.r * 1.1 * s);
    const prop = e.def.prop;
    const walk = e.age * (e.type === 'runner' ? 17 : e.def.boss ? 5 : 10);
    const hop = prop ? 0 : Math.abs(Math.sin(walk)) * (e.def.boss ? 8 : 5) * s;
    const squash = prop ? 1 : 1 + Math.sin(walk * 2) * 0.05;
    const punch = e.flash > 0 ? 1.07 : 1;
    ctx.save();
    ctx.translate(x, y - hop);
    if (!prop) ctx.rotate(Math.sin(walk) * (e.def.boss ? 0.03 : 0.09));
    const hit = e.flash > 0.035;
    // Bosses are hit many times a second, so a full white flash would never end.
    sprite(hit && !e.def.boss ? sprites.flash[e.type] : sprites.enemy[e.type], 0, 0, s, punch / squash, punch * squash);
    if (hit && e.def.boss) {
      ctx.globalAlpha = 0.28;
      sprite(sprites.flash[e.type], 0, 0, s, punch / squash, punch * squash);
      ctx.globalAlpha = fade;
    }
    ctx.restore();
    if (e.enraged) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 18);
      const g = e.r * 4.4 * s;
      ctx.drawImage(sprites.glow.red, x - g / 2, y - e.r * s - g / 2, g, g);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    if (prop) {
      text.draw(ctx, shortNumber(e.hp), x, y - e.r * 1.05 * s, 22 * s, '#ffffff');
    } else if (e.type === 'brute' || (e.type === 'splitter' && e.hp < e.maxHp)) {
      const w = e.r * 2 * s;
      const by = y - e.r * 2.75 * s;
      ctx.fillStyle = 'rgba(10,2,20,0.8)';
      ctx.fillRect(x - w / 2 - 1.5, by - 1.5, w + 3, 6.5 * s + 3);
      ctx.fillStyle = C.red;
      ctx.fillRect(x - w / 2, by, w * Math.max(0, e.hp / e.maxHp), 6.5 * s);
    }
    ctx.globalAlpha = 1;
  }

  function drawOrb(o) {
    const s = view.scale(o.z) * view.unit;
    const x = view.x(o.x, o.z);
    const y = view.y(o.z) - 18 * s;
    shadow(x, y + 18 * s, o.r * s);
    ctx.globalCompositeOperation = 'lighter';
    const g = o.r * (5 + Math.sin(time * 20)) * s;
    ctx.drawImage(sprites.glow.red, x - g / 2, y - g / 2, g, g);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff1a8';
    ctx.strokeStyle = C.red;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.arc(x, y, o.r * 0.8 * s, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  function drawGem(g) {
    const s = view.scale(g.z) * view.unit;
    const spr = sprites.gem[g.value >= 10 ? 10 : g.value >= 3 ? 3 : 1];
    const bob = Math.sin(time * 6 + g.x) * 3 * s;
    sprite(spr, view.x(g.x, g.z), view.y(g.z) - 5 * s + bob, s * 1.15, 0.75 + 0.25 * Math.abs(Math.cos(time * 4 + g.x)));
  }

  function drawPickup(k) {
    const s = view.scale(k.z) * view.unit;
    const x = view.x(k.x, k.z);
    const y = view.y(k.z);
    shadow(x, y, 20 * s);
    ctx.globalCompositeOperation = 'lighter';
    const g = (110 + 14 * Math.sin(time * 8)) * s;
    ctx.globalAlpha = 0.55;
    ctx.drawImage(sprites.glow.gold, x - g / 2, y - 34 * s - g / 2, g, g);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    sprite(sprites.pickup[k.kind], x, y - (8 + 5 * Math.sin(time * 5)) * s, s * 1.2);
  }

  function drawBullets(w) {
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    const groups = {};
    for (const b of w.bullets) {
      if (b.kind === 'rocket') continue;
      (groups[b.evolved ? 'evolved' : b.kind] ??= []).push(b);
    }
    // Two strokes per gun, bucketed by depth so far tracers are thinner.
    for (const [kind, list] of Object.entries(groups)) {
      const look = BULLET[kind];
      for (const pass of [0, 1]) {
        ctx.strokeStyle = pass ? look.core : look.outer;
        for (let band = 0; band < 3; band++) {
          const lo = [-100, 180, 520][band];
          const hi = [180, 520, 9999][band];
          ctx.lineWidth = look.w * view.unit * [0.85, 0.6, 0.4][band] * (pass ? 0.42 : 1.5);
          ctx.beginPath();
          for (const b of list) {
            if (b.z < lo || b.z >= hi) continue;
            const z0 = Math.max(8, b.z - look.len);
            const lift = 20 * view.unit;
            ctx.moveTo(view.x(b.x - (b.vx / b.vz) * (b.z - z0), z0), view.y(z0) - lift * view.scale(z0));
            ctx.lineTo(view.x(b.x, b.z), view.y(b.z) - lift * view.scale(b.z));
          }
          ctx.stroke();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const b of w.bullets) {
      if (b.kind !== 'rocket') continue;
      const s = view.scale(b.z) * view.unit;
      const x = view.x(b.x, b.z);
      const y = view.y(b.z) - 12 * s;
      sprite(b.evolved ? sprites.nukelet : sprites.rocket, x, y, s * 1.5);
      if (Math.random() < 0.7) particles.spawn({ x, y, vx: (Math.random() - 0.5) * 40, vy: 60, life: 0.28, size: 16 * s, color: Math.random() < 0.5 ? 'orange' : 'gold', drag: 1 });
    }
  }

  function drawBeam(w) {
    const b = w.beam;
    if (!b) return;
    const lift = (z) => view.y(z) - 22 * view.unit * view.scale(z);
    const z0 = 26;
    const beam = (half, style, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.moveTo(view.x(b.x - half, z0), lift(z0));
      ctx.lineTo(view.x(b.x + half, z0), lift(z0));
      ctx.lineTo(view.x(b.x + half, b.z), lift(b.z));
      ctx.lineTo(view.x(b.x - half, b.z), lift(b.z));
      ctx.fill();
    };
    const wob = 1 + 0.1 * Math.sin(time * 50);
    const half = (b.width / 2) * wob;
    ctx.globalCompositeOperation = 'lighter';
    if (b.evolved) {
      for (let i = 0; i < 7; i++) {
        const off = ((i + 0.5) / 7 - 0.5) * b.width * wob;
        const hue = (i * 51 + time * 300) % 360;
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = `hsl(${hue} 100% 60%)`;
        ctx.lineWidth = (b.width / 7) * view.unit * 0.95;
        ctx.beginPath();
        ctx.moveTo(view.x(b.x + off, z0), lift(z0));
        ctx.lineTo(view.x(b.x + off, b.z), lift(b.z));
        ctx.stroke();
      }
      beam(half * 0.28, '#ffffff', 0.9);
    } else {
      beam(half * 1.5, C.blue, 0.22);
      beam(half * 0.95, C.cyan, 0.5);
      beam(half * 0.42, '#ffffff', 0.95);
    }
    ctx.globalAlpha = 1;
    const ends = [[b.z, 130], [z0, 95]];
    for (const [z, size] of ends) {
      const g = size * view.unit * Math.max(0.45, view.scale(z)) * (1 + 0.2 * Math.sin(time * 40));
      ctx.drawImage(sprites.glow[b.evolved ? 'gold' : 'cyan'], view.x(b.x, z) - g / 2, lift(z) - g / 2, g, g);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (Math.random() < 0.8) particles.burst(view.x(b.x, b.z), lift(b.z), 2, { speed: 260, life: 0.3, size: 6, colors: b.evolved ? ['pink', 'gold', 'green'] : ['cyan', 'white'], kind: 'spark' });
  }

  // Which of the drawn soldiers are specialists: guards in the front row, the
  // rest spread evenly through the blob. Worked out again only when it changes.
  let cast = { key: '', roles: [] };
  function castSquad(n, p) {
    const key = `${n}|${TROOP_IDS.map((id) => p.troops[id]).join()}`;
    if (cast.key === key) return cast.roles;
    const roles = Array(n).fill(null);
    const front = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.sin(b * GOLDEN) * Math.sqrt(b) - Math.sin(a * GOLDEN) * Math.sqrt(a));
    for (const i of front.slice(0, p.troops.guard)) roles[i] = 'guard';
    const rest = ['sniper', 'grenadier', 'medic', 'sax'].flatMap((id) => Array(p.troops[id]).fill(id));
    const free = front.filter((i) => !roles[i]);
    rest.forEach((id, j) => { if (free.length) roles[free[Math.floor(((j + 0.5) * free.length) / rest.length)]] = id; });
    cast = { key, roles };
    return roles;
  }

  function drawLobs(w) {
    for (const g of w.lobs) {
      const f = g.t / g.dur;
      const z = 20 + (g.z1 - 20) * f;
      const x = g.x0 + (g.x1 - g.x0) * f;
      const s = view.scale(z) * view.unit;
      const gx = view.x(x, z);
      shadow(gx, view.y(z), 9 * s);
      ctx.save();
      ctx.translate(gx, view.y(z) - (30 + Math.sin(f * Math.PI) * 190) * s);
      ctx.rotate(f * 12);
      sprite(sprites.grenade, 0, 10 * s, s * 1.5);
      ctx.restore();
    }
  }
  function drawSnipes() {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const n of snipes) {
      const y0 = view.y(0) - 60 * view.unit;
      for (const [w, color] of [[7, 'rgba(61,255,143,0.5)'], [2.4, '#ffffff']]) {
        ctx.globalAlpha = Math.max(0, n.life / 0.16);
        ctx.strokeStyle = color;
        ctx.lineWidth = w * view.unit;
        ctx.beginPath();
        ctx.moveTo(n.x0, y0);
        ctx.lineTo(n.x1, n.y1);
        ctx.stroke();
      }
      const g = 60 * view.unit;
      ctx.drawImage(sprites.glow.green, n.x1 - g / 2, n.y1 - g / 2, g, g);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSquad(w, dt) {
    const p = w.player;
    if (p.squad <= 0) return;
    const n = Math.min(MAX_SOLDIERS, p.squad - p.troops.mech);
    const gold = Math.min(n, Math.floor(Math.max(0, p.squad - MAX_SOLDIERS) / 8));
    const u = view.unit;
    const reach = squadRadius(p.squad);
    const gx = view.x(p.x, 0);
    const gy = view.y(0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34;
    const glow = reach * 4.2 * u;
    ctx.drawImage(sprites.glow[p.rateMul > 1 ? 'gold' : 'cyan'], gx - glow / 2, gy - glow * 0.28, glow, glow * 0.56);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    const list = [];
    const roles = castSquad(n, p);
    for (let i = 0; i < n; i++) {
      const r = n === 1 ? 0 : 8.4 * Math.sqrt(i + 0.35);
      const a = i * GOLDEN;
      const unit = soldiers[i];
      const want = p.x + Math.cos(a) * r;
      // outer soldiers trail a little, so the blob sloshes when it turns
      unit.x += (want - unit.x) * Math.min(1, dt * (30 - i * 0.2));
      if (Math.abs(unit.x - want) > 130) unit.x = want;
      list.push({ i, x: unit.x, z: Math.sin(a) * r * 1.3, seed: unit.seed, look: roles[i] ?? (i < gold ? 'gold' : 'cyan') });
    }
    for (let i = 0; i < p.troops.mech; i++) list.push({ i, x: mechPosition(i, p), z: 62, seed: i * 1.5, look: 'mech' });
    list.sort((a, b) => b.z - a.z);
    const blink = p.invuln > 0.1 && Math.sin(time * 40) > 0;
    const lean = Math.max(-0.28, Math.min(0.28, p.vx * 0.0005));
    const beat = opts.beat ?? time * 2;
    for (const m of list) {
      const s = view.scale(m.z) * u;
      const x = view.x(m.x, m.z);
      const y = view.y(m.z);
      const isMech = m.look === 'mech';
      shadow(x, y, (isMech ? 26 : 10) * s);
      const hop = Math.abs(Math.sin(time * (isMech ? 6 : 11) + m.seed)) * (isMech ? 3 : 4) * s;
      const pop = 1 + fx.squadPop * (isMech ? 0.12 : 0.25);
      ctx.save();
      ctx.translate(x, y - hop);
      // the band sways to the music, everyone else leans into the turn
      ctx.rotate(m.look === 'sax' ? Math.sin(beat * Math.PI) * 0.22 : lean * (isMech ? 0.4 : 1));
      const look = blink && !isMech ? 'white' : m.look;
      sprite(sprites.soldier[look], 0, 0, s * pop * (roles[m.i] || isMech ? 1.28 : 1.15));
      ctx.restore();
      if (m.look === 'sax' && Math.random() < dt * 2.2) float(Math.random() < 0.5 ? '♪' : '♫', x + 14 * s, y - 46 * s, 22 * s, C.gold, 0.8);
      if (m.look === 'guard' && fx.block > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fx.block;
        ctx.drawImage(sprites.glow.cyan, x - 16 * s, y - 48 * s, 60 * s, 60 * s);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    if (fx.muzzle > 0 && !w.beam && w.phase === 'playing') {
      ctx.globalCompositeOperation = 'lighter';
      const color = p.weapon.evolved ? 'gold' : { blaster: 'cyan', spread: 'green', rocket: 'orange' }[p.weapon.id] ?? 'cyan';
      for (const m of list.slice(0, 9)) {
        const s = view.scale(m.z) * u;
        const size = (30 + Math.random() * 18) * s;
        ctx.drawImage(sprites.glow[color], view.x(m.x + 9, m.z) - size / 2, view.y(m.z) - 36 * s - size / 2, size, size);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    for (let i = 0; i < w.stats.drones; i++) {
      const x = view.x(p.x + dronePosition(i), 40);
      const y = view.y(40) - (34 + 5 * Math.sin(time * 5 + i * 2) + (i === 2 ? 46 : 0)) * u;
      sprite(sprites.drone, x, y, u);
    }
    if (p.shield) {
      const r = (reach + 24) * u;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(25,227,255,0.10)';
      ctx.strokeStyle = `rgba(160,245,255,${0.6 + 0.25 * Math.sin(time * 6)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(gx, gy - 14 * u, r, r * 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    // head count
    const low = p.squad <= 3;
    const size = (30 + fx.squadPop * 14) * u * (low ? 1 + 0.08 * Math.sin(time * 14) : 1);
    const ly = gy - (reach * 0.72 + 66) * u;
    const str = `${p.squad}`;
    const w2 = (20 + str.length * 11) * u * (size / (30 * u));
    ctx.fillStyle = 'rgba(7,3,20,0.78)';
    ctx.strokeStyle = low ? C.red : p.rateMul > 1 ? C.gold : C.cyan;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(gx - w2, ly - size * 0.68, w2 * 2, size * 1.36, size * 0.68);
    ctx.fill();
    ctx.stroke();
    text.draw(ctx, str, gx, ly + size * 0.03, size, low ? '#ff8a9a' : '#ffffff');
  }

  function stepFx(dt) {
    time += dt;
    particles.step(dt);
    fx.trauma = Math.max(0, fx.trauma - dt * 1.7);
    fx.zoom = Math.max(0, fx.zoom - dt * 0.28);
    fx.flash = Math.max(0, fx.flash - dt * 2.6);
    fx.hurt = Math.max(0, fx.hurt - dt * 1.5);
    fx.squadPop = Math.max(0, fx.squadPop - dt * 4);
    fx.muzzle -= dt;
    fx.block = Math.max(0, fx.block - dt * 4);
    for (const n of snipes) n.life -= dt;
    for (const g of fx.slamGlow) g.life -= dt;
    fx.slamGlow = fx.slamGlow.filter((g) => g.life > 0);
    for (const [key, v] of gatePulse) v - dt * 6 <= 0 ? gatePulse.delete(key) : gatePulse.set(key, v - dt * 6);
    for (const n of numbers) { n.age += dt; n.y -= 70 * dt * (1 - n.age); n.x += n.vx * dt; }
    for (const f of floats) { f.life -= dt; f.y -= 46 * dt; }
    for (const p of pops) p.life -= dt;
    for (const r of ragdolls) { r.life -= dt; r.vy += 1500 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.spin * dt; }
    const prune = (list, dead) => { for (let i = list.length - 1; i >= 0; i--) if (dead(list[i])) list.splice(i, 1); };
    prune(snipes, (n) => n.life <= 0);
    prune(numbers, (n) => n.age > 0.6);
    prune(floats, (f) => f.life <= 0);
    prune(pops, (p) => p.life <= 0);
    prune(ragdolls, (r) => r.life <= 0);
  }

  function draw(w, dt) {
    stepFx(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const amp = fx.trauma ** 2 * 20 * opts.shake;
    const zoom = 1 + fx.zoom * opts.shake;
    const pan = -w.player.x * 0.05 * view.unit;
    ctx.translate(view.cx, view.height * 0.6);
    ctx.scale(zoom, zoom);
    ctx.rotate(Math.sin(time * 47) * amp * 0.0007);
    ctx.translate(-view.cx + pan + Math.sin(time * 71) * amp, -view.height * 0.6 + Math.cos(time * 59) * amp);

    background.draw(ctx, view, dpr, w.wave, w.distance);
    city.draw(ctx, view, dpr, w, dt, { sprites, text, beat: opts.beat ?? time * 2 });
    drawSlams(w);

    const scene = [];
    for (const e of w.enemies) if (e.z < ROAD.spawnZ + 40) scene.push([e.z, drawEnemy, e]);
    for (const r of w.gates) scene.push([r.z, drawGateRow, r]);
    for (const sg of w.sideGates) if (sg.z < ROAD.spawnZ + 260) scene.push([sg.z, drawSideGate, sg]);
    for (const g of w.gems) if (g.z < ROAD.spawnZ) scene.push([g.z, drawGem, g]);
    for (const k of w.pickups) scene.push([k.z, drawPickup, k]);
    for (const o of w.orbs) scene.push([o.z, drawOrb, o]);
    scene.sort((a, b) => b[0] - a[0]);
    for (const [z, fn, item] of scene) if (z > 0) fn(item);

    for (const p of pops) {
      const t = 1 - p.life / p.max;
      ctx.globalAlpha = 1 - t;
      sprite(sprites.flash[p.type], p.x, p.y, p.s, 1 + t * 0.7, 1 - t * 0.3);
      ctx.globalAlpha = 1;
    }
    drawBeam(w);
    drawBullets(w);
    drawLobs(w);
    drawSquad(w, dt);
    drawSnipes();
    for (const [z, fn, item] of scene) if (z <= 0) fn(item);

    for (const r of ragdolls) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, r.life * 2);
      ctx.translate(r.x, r.y);
      ctx.rotate(r.a);
      sprite(sprites.soldier.white, 0, 16 * view.unit, view.unit);
      ctx.restore();
    }
    particles.draw(ctx, sprites.glow, C);

    for (const n of numbers) {
      const t = n.age / 0.6;
      ctx.globalAlpha = t < 0.6 ? 1 : (1 - t) / 0.4;
      const pop = n.age < 0.09 ? 1.45 - n.age * 5 : 1;
      text.number(ctx, shortNumber(n.value) + (n.crit ? '!' : ''), n.x, n.y, n.size * pop, n.crit ? 'crit' : 'hit');
    }
    for (const f of floats) {
      const t = 1 - f.life / f.max;
      ctx.globalAlpha = Math.min(1, f.life * 3);
      const pop = t < 0.12 ? 0.4 + t * 8 : 1.36 - Math.min(0.36, (t - 0.12) * 3);
      text.draw(ctx, f.str, f.x, f.y, f.size * pop, f.color, view.field * 0.9);
    }
    ctx.globalAlpha = 1;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const danger = w.phase === 'playing' && w.player.squad <= 3 ? 0.25 + 0.12 * Math.sin(time * 8) : 0;
    const red = Math.max(fx.hurt * 0.75, danger);
    if (red > 0.01) {
      ctx.globalAlpha = Math.min(1, red);
      ctx.drawImage(vignette, 0, 0, view.width, view.height);
    }
    if (fx.flash > 0.01) {
      ctx.globalAlpha = Math.min(0.85, fx.flash) * (opts.shake ? 1 : 0.35);
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, view.width, view.height);
    }
    ctx.globalAlpha = 1;
  }

  return {
    resize, handle, draw, opts,
    get view() { return view; },
    get quality() { return quality; },
    get particleCount() { return particles.live; },
    theme: (wave) => themeFor(wave),
    reset(tide) {
      city.reset(tide);
      snipes.length = 0;
      numbers.length = floats.length = pops.length = ragdolls.length = 0;
      gatePulse.clear();
      particles.clear();
      Object.assign(fx, { trauma: 0, zoom: 0, flash: 0, hurt: 0, squadPop: 0, slamGlow: [] });
    },
    // Called by the frame-time governor on slow devices.
    lowerQuality() {
      if (quality <= 0.5) return false;
      quality = Math.max(0.5, quality - 0.25);
      resize(true);
      return true;
    },
  };
}
