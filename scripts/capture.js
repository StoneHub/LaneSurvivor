// Captures PR screenshots and gameplay clips from seeded, bot-played runs.
//   npm run capture [outDir]
// Every picture is a state the bot really reached. Needs Playwright's Chromium,
// plus ffmpeg for the GIFs.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { serve } from './serve.js';

const out = path.resolve(process.argv[2] ?? 'docs/media');
const only = process.argv[3]?.split(',');
fs.mkdirSync(out, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// `until` runs in the page against the world. `then` waits for the live frame.
const SHOTS = [
  { name: 'title', seed: 5, title: true, then: () => window.__lane.world.run.kills >= 6 },
  {
    name: 'gameplay', seed: 10, settle: 350,
    until: (w) => w.wave >= 3 && w.gates.some((r) => r.z < 640 && r.z > 600) && w.enemies.filter((e) => e.z < 1250 && e.z > 600).length >= 20,
  },
  {
    name: 'boss', seed: 5, settle: 350,
    until: (w) => w.enemies.some((e) => e.type === 'mega' && e.hp < e.maxHp * 0.7) && w.slams.length > 0 && w.slams[0].t > 0.15,
  },
  {
    name: 'evolved', seed: 34, settle: 350,
    until: (w) => w.player.weapon.evolved && w.beam && w.enemies.filter((e) => e.z < 1150 && e.z > 250).length > 22,
  },
  { name: 'draft', seed: 3, until: (w) => w.time > 45 && w.phase === 'draft' },
  { name: 'evolution-draft', seed: 20, until: (w) => w.phase === 'draft' && w.draft[0].id === 'evolve' },
  { name: 'game-over', seed: 11, until: (w) => w.phase === 'over' },
];

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const problems = [];

async function open(size, query, video) {
  const context = await browser.newContext({ ...SIZES[size], ...video });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${size}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${size}: ${m.text()}`));
  await page.goto(base + query);
  await page.waitForFunction(() => window.__lane);
  return { context, page };
}

async function shoot(size, shot) {
  const isDraft = shot.name.endsWith('draft');
  const bot = isDraft || shot.title ? '' : '&bot=1';
  const { context, page } = await open(size, `?seed=${shot.seed}${bot}`);
  if (!shot.title && !bot) await page.keyboard.press('Enter'); // the button pulses, so click() never settles
  if (shot.until) {
    const reached = await page.evaluate(`window.__lane.fastForward(${shot.until})`);
    if (!reached) problems.push(`${size} ${shot.name}: state never reached`);
  }
  if (isDraft) {
    // Replay the draft event the fast-forward swallowed.
    await page.evaluate(() => { window.__lane.world.events.push({ type: 'draft' }); });
    await page.waitForFunction(() => window.__lane.mode === 'draft');
    await page.evaluate(() => Promise.all([...document.querySelectorAll('.card')].map((c) => c.getAnimations()[0]?.finished)));
  }
  if (shot.name === 'game-over') {
    await page.evaluate(() => { window.__lane.world.events.push({ type: 'over' }); });
    await page.locator('#newBest').waitFor(); // last thing the summary reveals
    await page.evaluate(() => Promise.all(document.querySelector('#newBest').getAnimations().map((a) => a.finished)));
  }
  if (shot.then) await page.waitForFunction(shot.then, null, { timeout: 60000 });
  if (shot.settle) await page.waitForTimeout(shot.settle);
  await page.screenshot({ path: path.join(out, `${shot.name}-${size}.jpg`), type: 'jpeg', quality: 86 });
  await context.close();
}

try {
  const jobs = [];
  for (const size of Object.keys(SIZES)) {
    for (const shot of SHOTS) if (!only || only.includes(shot.name)) jobs.push(() => shoot(size, shot));
  }
  // Two pages at a time keeps the animation smooth on a laptop.
  const worker = async () => { while (jobs.length) await jobs.shift()(); };
  await Promise.all([worker(), worker()]);

  if (!only || only.includes('gif')) {
    const dir = fs.mkdtempSync(path.join(out, '.video-'));
    for (const [name, seed, until, seconds] of [
      // a red -8 gate is shot up to a blue +15
      ['gate-flip', 24, (w) => w.time >= 28.7, 7.5],
      ['boss-kill', 17, (w) => w.time >= 162, 7],
    ]) {
      const { context, page } = await open('mobile', `?seed=${seed}&bot=1`, {
        deviceScaleFactor: 1, recordVideo: { dir, size: SIZES.mobile.viewport },
      });
      await page.evaluate(`window.__lane.fastForward(${until})`);
      await page.waitForTimeout(seconds * 1000);
      const video = page.video();
      await context.close();
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-sseof', `-${seconds}`, '-i', await video.path(), '-vf',
        'fps=16,scale=270:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
        path.join(out, `${name}.gif`)]);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else console.log(`Saved to ${out}`);
