// Measures frame pacing under a fixed worst-case load: 110+ enemies on the road,
// an evolved gun, drones, a full squad with every class, and a city battle that
// swings from the worst scene to the busiest halfway.   npm run perf
// Run it with nothing else busy; sizes are measured one after another.
import { chromium } from 'playwright';
import { serve } from './serve.js';

const FRAMES = 600;
const WARMUP = 60; // sprite baking and JIT, reported separately
const server = await serve();
// The full browser in headless mode uses the GPU, like a player's would.
const browser = await chromium.launch({ channel: 'chromium' });
const CASES = [
  ['phone 390x844 @2x', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 1],
  ['phone, CPU 4x slower', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 4],
  ['desktop 1440x900 @2x', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, 1],
];

try {
  for (const [name, options, slowdown] of CASES) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/?seed=4&bot=1`);
    await page.waitForFunction(() => window.__lane);
    const ready = await page.evaluate(() => window.__lane.fastForward((w) => w.wave >= 4 && w.enemies.length > 30));
    if (!ready) throw new Error('the bot died before the crowded wave; pick another seed');
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    const r = await page.evaluate(async ([frames, warmup]) => {
      const { spawnEnemy } = await import('/src/sim/world.js');
      return new Promise((resolve, reject) => {
      const gaps = [];
      const most = { enemies: 0, bullets: 0, particles: 0 };
      let last = 0;
      const tick = (now) => {
        const { world, mode, renderer } = window.__lane;
        if (world.phase === 'over') return reject(new Error('the run ended, so this would time a still picture'));
        // A wiped squad would leave an easy, empty road.
        world.player.squad = 200;
        world.player.weapon = { id: 'blaster', level: 4, evolved: true };
        world.stats.drones = 3;
        Object.assign(world.player.troops, { guard: 12, medic: 6, sniper: 8, grenadier: 8, sax: 4, mech: 2 });
        world.tide = gaps.length < (frames + warmup) / 2 ? -0.95 : 0.95;
        world.xp = 0;
        for (let i = world.enemies.length; i < 110; i++) {
          spawnEnemy(world, ['grunt', 'runner', 'splitter'][i % 3], Math.random() * 340 - 170, 500 + Math.random() * 900);
        }
        if (mode === 'play') {
          if (last) gaps.push(now - last);
          last = now;
          most.enemies = Math.max(most.enemies, world.enemies.length);
          most.bullets = Math.max(most.bullets, world.bullets.length);
          most.particles = Math.max(most.particles, renderer.particleCount);
        } else last = 0;
        if (gaps.length < frames + warmup) return requestAnimationFrame(tick);
        const worstWarmup = Math.max(...gaps.splice(0, warmup));
        const spikes = gaps.map((g, i) => [i, Math.round(g)]).filter(([, g]) => g > 25);
        gaps.sort((a, b) => a - b);
        const at = (p) => gaps[Math.floor((gaps.length - 1) * p)];
        resolve({ mean: gaps.reduce((a, b) => a + b) / gaps.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), spikes, worstWarmup, most, quality: renderer.quality });
      };
      requestAnimationFrame(tick);
      });
    }, [FRAMES, WARMUP]);
    console.log(`${name.padEnd(22)} ${(1000 / r.mean).toFixed(1)} fps  p50 ${r.p50.toFixed(1)}  p95 ${r.p95.toFixed(1)}  p99 ${r.p99.toFixed(1)} ms  over 25 ms: ${r.spikes.length}/${FRAMES} ${JSON.stringify(r.spikes)}  warm-up worst ${Math.round(r.worstWarmup)} ms  quality ${r.quality}  peak ${JSON.stringify(r.most)}`);
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
