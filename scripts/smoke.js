// Plays the real page with real input events.   npm run smoke
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 });
const squadAt = (page, x) => until(page, (want) => Math.abs(window.__lane.world.player.x - want) < 2, x);
const mode = (page, want) => until(page, (m) => window.__lane?.mode === m, want);

async function open(options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
  page.on('request', (r) => r.url().startsWith(base) || errors.push(`left the site: ${r.url()}`));
  await page.goto(`${base}?seed=3`);
  await mode(page, 'title');
  return { page, errors };
}
// Ends the run the way the game does, on the next enemy contact.
const wipe = (page) => page.evaluate(() => {
  const w = window.__lane.world;
  w.player.squad = 1;
  w.player.invuln = 0;
  w.player.shield = 0;
  w.orbs.push({ x: w.player.x, z: 30, vx: 0, vz: -340, r: 15, dead: false });
});
const levelUp = (page) => page.evaluate(() => { window.__lane.world.xp = window.__lane.world.xpNeed; });

async function desktop() {
  const { page, errors } = await open({ viewport: { width: 1280, height: 800 } });
  await page.keyboard.press('Space');
  await mode(page, 'play');

  await page.keyboard.press('ArrowRight');
  await squadAt(page, 50);
  await page.keyboard.press('KeyA');
  await squadAt(page, -50);
  await page.keyboard.down('KeyD');
  await squadAt(page, 150);
  await page.keyboard.up('KeyD');

  await levelUp(page);
  await mode(page, 'draft');
  assert.equal(await page.locator('.card').count(), 3);
  await page.keyboard.press('Digit2');
  assert.equal(await page.evaluate(() => window.__lane.mode), 'draft', 'cards ignore input for a moment');
  // Keys are ignored until the cards have settled, so press until one lands.
  await until(page, () => {
    if (window.__lane.mode === 'draft') dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }));
    return window.__lane.mode === 'play';
  });

  // One card is always a class. Take it and somebody new is in the squad.
  await levelUp(page);
  await mode(page, 'draft');
  const troop = await page.evaluate(() => window.__lane.world.draft.find((c) => c.troop).troop);
  await until(page, (id) => {
    const { world, mode } = window.__lane;
    if (mode === 'draft') dispatchEvent(new KeyboardEvent('keydown', { code: `Digit${world.draft.findIndex((c) => c.troop === id) + 1}` }));
    return mode === 'play' && world.player.troops[id] > 0;
  }, troop);
  await page.locator(`#roster [data-troop=${troop}]`).waitFor();

  await page.keyboard.press('Escape');
  await mode(page, 'pause');
  const frozen = await page.evaluate(() => window.__lane.world.time);
  await page.locator('[data-setting=sound]').click();
  assert.equal(await page.locator('[data-setting=sound]').getAttribute('aria-checked'), 'false');
  assert.equal(await page.evaluate(() => window.__lane.world.time), frozen, 'pause stops the clock');
  await until(page, () => window.__lane.audio.beat() !== null);
  await page.locator('[data-setting=music]').click();
  await until(page, () => window.__lane.audio.beat() === null);
  await page.locator('[data-setting=music]').click();
  await until(page, () => window.__lane.audio.beat() !== null);
  await page.keyboard.press('Escape');
  await mode(page, 'play');

  // The city can swing from one extreme to the other without an error.
  for (const tide of [-1, 1, -1]) await page.evaluate((t) => new Promise((done) => {
    const end = performance.now() + 900;
    const hold = () => { window.__lane.world.tide = t; performance.now() < end ? requestAnimationFrame(hold) : done(); };
    hold();
  }), tide);

  await until(page, () => window.__lane.world.score > 0); // zero is not a record
  await wipe(page);
  await mode(page, 'over');
  await page.locator('#newBest').waitFor();
  const score = await page.evaluate(() => window.__lane.world.score);
  await page.reload(); // leaving straight from the summary must keep the record
  await mode(page, 'title');
  assert.match(await page.locator('#titleBest').textContent(), new RegExp(score.toLocaleString('en-US')));
  assert.equal(await page.evaluate(() => window.__lane.audio.muted), true, 'mute is remembered');

  await page.keyboard.press('Enter');
  await mode(page, 'play');
  await wipe(page);
  await mode(page, 'over');
  await until(page, () => {
    if (window.__lane.mode === 'over') dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    return window.__lane.mode === 'play';
  });
  assert.ok(await page.evaluate(() => window.__lane.world.time) < 1, 'retry is a fresh run');
  assert.deepEqual(errors, []);
  console.log('ok  desktop: keys, draft, recruiting, pause, mute, music, city, game over, retry, saved best');
}

async function phone() {
  const { page, errors } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y = 600) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const box = await page.locator('#playBtn').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await mode(page, 'play');
  assert.equal(await page.evaluate(() => window.__lane.audio.state), 'running', 'the first tap unlocks sound');

  await until(page, () => window.__lane.audio.beat() > 1); // the band is playing
  await touch('touchStart', 200);
  for (const x of [220, 250, 280]) await touch('touchMove', x);
  await until(page, () => window.__lane.world.player.x > 90);
  for (const x of [200, 120, 40]) await touch('touchMove', x);
  await until(page, () => window.__lane.world.player.x < -100);
  await touch('touchEnd');

  // Nothing may hang off the side of a phone or sit under a thumb-sized minimum.
  for (const id of ['pauseBtn', 'muteBtn']) {
    const b = await page.locator(`#${id}`).boundingBox();
    assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.width >= 44 && b.height >= 44, id);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

  await wipe(page);
  await mode(page, 'over');
  const retry = await page.locator('#retryBtn').boundingBox();
  assert.ok(retry.y + retry.height < 844, 'retry is on screen without scrolling');
  await page.locator('#reviveBtn').tap({ force: true });
  await mode(page, 'ad');
  assert.ok(await page.locator('#adHead').textContent() && await page.locator('#adCopy').textContent(), 'the ad says something');
  await page.locator('#adClose').tap();
  assert.equal(await page.locator('#adTag').textContent(), 'NICE TRY');
  assert.equal(await page.evaluate(() => window.__lane.mode), 'ad', 'the close button closes nothing');
  await mode(page, 'play'); // and the ad still ends by itself
  assert.ok(await page.evaluate(() => window.__lane.world.player.squad) >= 15);
  await wipe(page);
  await page.evaluate(() => { window.__lane.world.player.invuln = 0; });
  await mode(page, 'over');
  assert.equal(await page.locator('#reviveBtn').isVisible(), false, 'one revive a run');
  assert.deepEqual(errors, []);
  console.log('ok  phone: tap, drag, sound unlock, music, layout, fake ad, revive');
}

try {
  await Promise.all([desktop(), phone()]);
} finally {
  await browser.close();
  server.close();
}
