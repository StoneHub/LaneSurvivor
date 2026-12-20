// Fixed-size pool in screen space. Nothing is allocated after start-up.
const MAX = 900;

export function createParticles() {
  const pool = Array.from({ length: MAX }, () => ({ life: 0 }));
  let head = 0;

  function spawn(p) {
    const slot = pool[head];
    head = (head + 1) % MAX;
    Object.assign(slot, { x: 0, y: 0, vx: 0, vy: 0, gravity: 0, drag: 1, size: 4, color: 'white', kind: 'glow', spin: 0, angle: 0, grow: 0 }, p);
    slot.max = slot.life;
  }

  return {
    spawn,
    burst(x, y, n, o) {
      for (let i = 0; i < n; i++) {
        const a = (o.angle ?? 0) + (Math.random() - 0.5) * (o.arc ?? Math.PI * 2);
        const v = o.speed * (0.35 + Math.random() * 0.65);
        spawn({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: o.life * (0.6 + Math.random() * 0.4),
          size: o.size * (0.6 + Math.random() * 0.6),
          color: Array.isArray(o.colors) ? o.colors[Math.floor(Math.random() * o.colors.length)] : o.colors,
          kind: o.kind ?? 'glow', gravity: o.gravity ?? 0, drag: o.drag ?? 2.5,
          angle: Math.random() * 6.3, spin: (Math.random() - 0.5) * 14,
        });
      }
    },
    ring(x, y, size, color, life = 0.4) {
      spawn({ x, y, size: size * 0.2, grow: size, life, color, kind: 'ring' });
    },
    step(dt) {
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp;
        p.vy = p.vy * damp + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
      }
    },
    draw(ctx, glow, colors) {
      // solid chunks first, then everything additive
      for (const p of pool) {
        if (p.life <= 0 || p.kind !== 'chunk') continue;
        const t = p.life / p.max;
        const s = p.size * (0.4 + 0.6 * t);
        ctx.globalAlpha = Math.min(1, t * 2);
        ctx.fillStyle = colors[p.color];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-s / 2, -s / 2, s, s * 0.7);
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const p of pool) {
        if (p.life <= 0 || p.kind === 'chunk') continue;
        const t = p.life / p.max;
        if (p.kind === 'ring') {
          const r = p.size + p.grow * (1 - t * t);
          ctx.globalAlpha = t;
          ctx.strokeStyle = colors[p.color];
          ctx.lineWidth = 1 + 7 * t;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r, r * 0.5, 0, 0, 6.3);
          ctx.stroke();
          continue;
        }
        ctx.globalAlpha = Math.min(1, t * 1.6);
        if (p.kind === 'spark') {
          ctx.strokeStyle = colors[p.color];
          ctx.lineWidth = p.size * 0.35 * t + 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
          ctx.stroke();
        } else {
          const s = p.size * 2.4 * (0.35 + 0.65 * t);
          ctx.drawImage(glow[p.color], p.x - s / 2, p.y - s / 2, s, s);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },
    clear() {
      for (const p of pool) p.life = 0;
    },
    get live() {
      return pool.reduce((n, p) => n + (p.life > 0 ? 1 : 0), 0);
    },
  };
}
