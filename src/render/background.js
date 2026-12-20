import { themeFor } from './palette.js';
import { ROAD } from '../sim/config.js';
import { createRng } from '../sim/rng.js';

export const MARGIN = 48; // overscan, so camera shake never shows an edge

// Sky, far skyline and road are baked once per wave. Only the moving stripes are
// drawn every frame.
// Buildings from x0 to x1, lower near the road so the sun stays clear. Returns
// where each one stands.
export function drawSkyline(c, { x0, x1, horizon, cx, field, height, color, lit, glow, rng }) {
  const lots = [];
  for (let x = x0; x < x1;) {
    const w = rng.range(18, 46);
    const away = Math.min(1, Math.abs(x + w / 2 - cx) / (field * 0.55));
    const h = horizon * height * (0.18 + 0.82 * away) * rng.range(0.55, 1.1);
    c.fillStyle = color;
    c.fillRect(x, horizon - h, w - 2, h);
    if (rng.chance(0.3)) c.fillRect(x + w / 2 - 1, horizon - h - 10, 2, 10);
    for (let wy = horizon - h + 5; wy < horizon - 5; wy += 7) {
      for (let wx = x + 4; wx < x + w - 7; wx += 7) {
        if (!rng.chance(lit)) continue;
        c.fillStyle = rng.chance(0.6) ? `${glow}aa` : '#ffd23f99';
        c.fillRect(wx, wy, 3, 3.5);
      }
    }
    lots.push({ x, w, h });
    x += w;
  }
  return lots;
}

export function createBackground() {
  let cache = null;

  function build(view, dpr, theme) {
    const { width: W, height: H, horizon, vanish, cx, unit } = view;
    const canvas = cache?.canvas ?? document.createElement('canvas');
    canvas.width = Math.ceil((W + MARGIN * 2) * dpr);
    canvas.height = Math.ceil((H + MARGIN * 2) * dpr);
    const c = canvas.getContext('2d');
    c.scale(dpr, dpr);
    c.translate(MARGIN, MARGIN);
    const rng = createRng(7);

    const sky = c.createLinearGradient(0, -MARGIN, 0, horizon);
    sky.addColorStop(0, '#05020f');
    sky.addColorStop(1, theme.sky);
    c.fillStyle = sky;
    c.fillRect(-MARGIN, -MARGIN, W + MARGIN * 2, horizon + MARGIN + 1);
    for (let i = 0; i < (W * horizon) / 2600; i++) {
      c.fillStyle = `rgba(255,255,255,${rng.range(0.2, 0.8)})`;
      const r = rng.range(0.4, 1.4);
      c.fillRect(rng.range(-MARGIN, W + MARGIN), rng.range(-MARGIN, horizon * 0.8), r, r);
    }

    // synthwave sun behind the vanishing point
    const sunR = Math.min(view.field * 0.2, horizon * 0.62);
    const sun = c.createLinearGradient(0, horizon - sunR * 1.1, 0, horizon);
    sun.addColorStop(0, '#fff3b0');
    sun.addColorStop(0.45, theme.glow);
    sun.addColorStop(1, theme.sky);
    c.save();
    c.beginPath();
    c.rect(cx - sunR, horizon - sunR * 1.2, sunR * 2, sunR * 1.2);
    c.clip();
    c.beginPath();
    c.arc(cx, horizon - sunR * 0.1, sunR, 0, Math.PI * 2);
    c.globalAlpha = 0.85;
    c.fillStyle = sun;
    c.fill();
    c.globalAlpha = 1;
    c.fillStyle = theme.sky;
    for (let i = 0; i < 5; i++) c.fillRect(cx - sunR, horizon - sunR * (0.12 + i * 0.15), sunR * 2, sunR * (0.055 - i * 0.008));
    c.restore();

    const halo = c.createRadialGradient(cx, horizon, 0, cx, horizon, Math.max(view.field, W * 0.5));
    halo.addColorStop(0, `${theme.glow}88`);
    halo.addColorStop(0.35, `${theme.glow}22`);
    halo.addColorStop(1, `${theme.glow}00`);
    c.fillStyle = halo;
    c.fillRect(-MARGIN, -MARGIN, W + MARGIN * 2, horizon + MARGIN);

    // the far skyline; the near one is alive and belongs to city.js
    drawSkyline(c, { x0: -MARGIN, x1: W + MARGIN, horizon, cx, field: view.field, height: 0.46, color: '#150a33', lit: 0.1, glow: theme.glow, rng });

    // ground
    const ground = c.createLinearGradient(0, horizon, 0, H);
    ground.addColorStop(0, theme.sky);
    ground.addColorStop(0.16, '#0b0420');
    ground.addColorStop(1, '#05020f');
    c.fillStyle = ground;
    c.fillRect(-MARGIN, horizon, W + MARGIN * 2, H - horizon + MARGIN);

    const zNear = -260;
    const sNear = view.scale(zNear);
    const yNear = view.y(zNear);
    const ray = (x) => [cx + x * unit * sNear, yNear];
    // everything on the ground runs to the vanishing point, cut at the horizon
    c.save();
    c.beginPath();
    c.rect(-MARGIN, horizon, W + MARGIN * 2, H);
    c.clip();
    c.strokeStyle = `${theme.line}40`;
    c.lineWidth = 1.2;
    c.beginPath();
    for (let x = ROAD.half + 120; x < 4200; x += 120) {
      for (const s of [-1, 1]) {
        c.moveTo(cx, vanish);
        c.lineTo(...ray(s * x));
      }
    }
    c.stroke();

    const road = c.createLinearGradient(0, horizon, 0, H);
    road.addColorStop(0, theme.glow);
    road.addColorStop(0.1, theme.road);
    road.addColorStop(1, '#0d0624');
    c.fillStyle = road;
    c.beginPath();
    c.moveTo(cx, vanish);
    c.lineTo(...ray(-ROAD.half - 10));
    c.lineTo(...ray(ROAD.half + 10));
    c.closePath();
    c.fill();

    // rails: wide soft pass, then a hot core, as tapering triangles
    for (const s of [-1, 1]) {
      for (const [inner, outer, color] of [[2, 40, `${theme.line}38`], [6, 22, `${theme.line}cc`], [10, 14, '#ffffffcc']]) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(cx, vanish);
        c.lineTo(...ray(s * (ROAD.half + inner)));
        c.lineTo(...ray(s * (ROAD.half + outer)));
        c.closePath();
        c.fill();
      }
    }
    c.restore();
    c.fillStyle = `${theme.glow}cc`;
    c.fillRect(-MARGIN, horizon - 1, W + MARGIN * 2, 2);
    cache = { canvas, key: `${W}x${H}@${dpr}:${theme.sky}` };
  }

  return {
    draw(ctx, view, dpr, wave, distance) {
      const theme = themeFor(wave);
      if (cache?.key !== `${view.width}x${view.height}@${dpr}:${theme.sky}`) build(view, dpr, theme);
      const { width: W, height: H, cx, unit } = view;
      ctx.drawImage(cache.canvas, -MARGIN, -MARGIN, W + MARGIN * 2, H + MARGIN * 2);

      // grid rows sliding toward the camera, outside the road only
      ctx.strokeStyle = theme.line;
      ctx.lineWidth = 1.2;
      const gap = 110;
      for (let z = -220 + gap - (distance % gap); z < 3400; z += gap) {
        const y = view.y(z);
        if (y < view.horizon) break;
        const s = view.scale(z);
        const edge = (ROAD.half + 22) * unit * s;
        ctx.globalAlpha = Math.min(0.5, s * 0.5);
        ctx.beginPath();
        ctx.moveTo(-MARGIN, y);
        ctx.lineTo(cx - edge, y);
        ctx.moveTo(cx + edge, y);
        ctx.lineTo(W + MARGIN, y);
        ctx.stroke();
      }
      // lane dashes
      ctx.fillStyle = theme.line;
      ctx.globalAlpha = 0.75;
      const dash = 130;
      ctx.beginPath();
      for (let z = -220 + dash - (distance % dash); z < 2600; z += dash) {
        const y0 = view.y(z);
        const y1 = view.y(z + 62);
        const s0 = unit * view.scale(z);
        const s1 = unit * view.scale(z + 62);
        for (let lane = 1; lane < ROAD.lanes; lane++) {
          const x = -ROAD.half + lane * ROAD.laneWidth;
          const half = lane === ROAD.lanes / 2 ? 3 : 2;
          ctx.moveTo(cx + (x - half) * s0, y0);
          ctx.lineTo(cx + (x + half) * s0, y0);
          ctx.lineTo(cx + (x + half) * s1, y1);
          ctx.lineTo(cx + (x - half) * s1, y1);
        }
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    },
  };
}
