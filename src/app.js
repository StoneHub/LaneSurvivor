import { STEP } from './sim/config.js';
import { createWorld, stepWorld, drainEvents, chooseCard, rerollDraft, revive } from './sim/world.js';
import { createPilot, botPick } from './sim/bot.js';
import { createRenderer } from './render/renderer.js';
import { createAudio } from './audio/audio.js';
import { createInput } from './ui/input.js';
import { createHud } from './ui/hud.js';
import { createScreens } from './ui/screens.js';
import { loadSave, writeSave, recordRun } from './ui/storage.js';

const $ = (id) => document.getElementById(id);

// Freeze frames and slow motion live here, outside the sim, so they can never
// change the outcome of a run. [seconds frozen, slow-mo seconds, slow-mo speed]
const IMPACT = {
  bossDie: [0.16, 1.0, 0.3], nuke: [0.1, 0.4, 0.5], evolve: [0.12, 0, 1],
  slam: [0.05, 0, 1], vaultCrack: [0.035, 0, 1], over: [0.2, 1.1, 0.25], levelUp: [0, 0.34, 0.35],
};

// URL switches, for testing: ?seed=7 fixes the run, ?bot=1 plays it.
export function createGame(params) {
  const save = loadSave(undefined, matchMedia('(prefers-reduced-motion: reduce)').matches);
  const canvas = $('game');
  const renderer = createRenderer(canvas);
  const audio = createAudio({ muted: !save.settings.sound, music: save.settings.music });
  const input = createInput(canvas, { dragToWorld: (px) => renderer.view.dragToWorld(px) });
  const hud = createHud();
  const screens = createScreens({ audio, onPick: pick });

  const fixedSeed = params.has('seed') ? Number(params.get('seed')) || 1 : null;
  const autopilot = params.get('bot') === '1';
  const newSeed = () => fixedSeed ?? (Math.random() * 2 ** 32) >>> 0;

  let world = createWorld({ seed: newSeed() });
  let mode = 'title'; // title | play | draft | pause | over | ad
  let acc = 0;
  let freeze = 0;
  let slow = { t: 0, speed: 1 };
  let modalReadyAt = 0;
  let pilot = createPilot();
  let bestBefore = save.best; // the record this run has to beat
  let pending = 0; // a delayed screen change, cancelled when a new run starts

  const later = (ms, fn) => {
    clearTimeout(pending);
    pending = setTimeout(fn, ms);
  };
  function go(next) {
    mode = next;
    screens.show(next);
  }

  function applySettings() {
    renderer.opts.shake = save.settings.shake ? 1 : 0;
    renderer.opts.numbers = save.settings.numbers;
    audio.setMuted(!save.settings.sound);
    audio.setMusicOn(save.settings.music);
    screens.settings(save.settings);
  }
  function toggle(key) {
    save.settings[key] = !save.settings[key];
    applySettings();
    writeSave(save);
    audio.click();
  }

  function startRun() {
    clearTimeout(pending);
    screens.stopCounting();
    world = createWorld({ seed: newSeed() });
    pilot = createPilot();
    bestBefore = save.best;
    acc = freeze = 0;
    slow = { t: 0, speed: 1 };
    input.reset();
    renderer.reset();
    hud.reset();
    audio.setMusic(true);
    document.activeElement?.blur();
    go('play');
  }

  // ------------------------------------------------------------- drafts

  function openDraft() {
    input.release();
    screens.draft(world);
    go('draft');
    // Long enough that a thumb mid-drag cannot pick a card by accident.
    modalReadyAt = performance.now() + 380;
  }
  function pick(index) {
    if (mode !== 'draft' || performance.now() < modalReadyAt || !world.draft?.[index]) return;
    modalReadyAt = Infinity;
    screens.markPicked(index);
    later(230, () => {
      chooseCard(world, index);
      document.activeElement?.blur();
      dispatch();
      if (world.phase === 'draft') openDraft();
      else go('play');
    });
  }
  function reroll() {
    if (mode !== 'draft' || performance.now() < modalReadyAt || !rerollDraft(world)) return;
    audio.click();
    openDraft();
  }

  // ------------------------------------------------------------- run end

  function endRun() {
    audio.setMusic(true, 2.6); // the band strikes up again once the sad trombone is done
    // Saved at once, so closing the tab on the summary cannot lose a record.
    recordRun(save, { score: world.score, wave: world.wave });
    writeSave(save);
    later(1150, () => {
      screens.over(world, { isBest: world.score > bestBefore });
      go('over');
      modalReadyAt = performance.now() + 350;
    });
  }
  function retry() {
    if (mode !== 'over' || performance.now() < modalReadyAt) return;
    audio.click();
    startRun();
  }
  function watchAd() {
    if (mode !== 'over' || world.revives <= 0) return;
    screens.stopCounting();
    audio.click();
    go('ad');
    screens.ad(world, 3, () => {
      if (mode !== 'ad') return;
      revive(world);
      audio.setMusic(true);
      go('play');
      dispatch();
    });
  }

  function pause() {
    if (mode !== 'play' || world.phase === 'over') return;
    input.release();
    screens.pause(world, save.settings);
    go('pause');
  }
  function resume() {
    if (mode !== 'pause') return;
    document.activeElement?.blur();
    go('play');
  }

  // ------------------------------------------------------------- events

  function dispatch() {
    const live = mode !== 'title';
    for (const e of drainEvents(world)) {
      renderer.handle(e, world);
      if (!live) continue;
      audio.handle(e, world);
      hud.handle(e);
      const hit = IMPACT[e.type];
      if (hit) {
        freeze = Math.max(freeze, hit[0]);
        if (hit[1]) slow = { t: hit[1], speed: hit[2] };
      } else if (e.type === 'kill' && e.r > 30) {
        freeze = Math.max(freeze, 0.045);
      }
      if (e.type === 'over') endRun();
      if (e.type === 'draft') later(330, openDraft);
    }
  }

  // ------------------------------------------------------------- loop

  function advance(dt) {
    if (mode !== 'play' && mode !== 'title') return;
    if (freeze > 0) { freeze -= dt; return; }
    let speed = 1;
    if (slow.t > 0) { slow.t -= dt; speed = slow.speed; }
    acc += dt * speed;
    const byBot = mode === 'title' || autopilot;
    const targetX = input.step(dt);
    while (acc >= STEP) {
      acc -= STEP;
      stepWorld(world, STEP, { targetX: byBot ? pilot(world) : targetX });
    }
    if (mode === 'title') {
      // The bot plays behind the title and never shows a menu.
      if (world.phase === 'draft') chooseCard(world, botPick(world));
      if (world.phase === 'over') {
        world = createWorld({ seed: newSeed() });
        pilot = createPilot();
        renderer.reset();
      }
    }
    dispatch();
  }

  // Drops render resolution if a device cannot hold 60 FPS.
  const pace = { sum: 0, n: 0 };
  function govern(ms) {
    if (mode !== 'play' || ms > 120) return;
    pace.sum += ms;
    if (++pace.n < 90) return;
    if (pace.sum / pace.n > 20.5) renderer.lowerQuality();
    pace.sum = pace.n = 0;
  }

  let prev = performance.now();
  function frame(now) {
    const ms = now - prev;
    prev = now;
    const dt = Math.min(0.05, ms / 1000);
    renderer.resize();
    advance(dt);
    renderer.draw(world, mode === 'pause' || mode === 'draft' || mode === 'ad' ? 0 : dt);
    if (mode !== 'title') hud.update(world, dt);
    if (mode !== 'title') audio.tick(world, mode !== 'play');
    renderer.opts.beat = audio.beat();
    if (autopilot && mode === 'draft') pick(botPick(world));
    govern(ms);
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------- wiring

  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, audio.unlock, { passive: true });
  $('playBtn').addEventListener('click', startRun);
  $('pauseBtn').addEventListener('click', pause);
  $('muteBtn').addEventListener('click', (e) => { toggle('sound'); e.currentTarget.blur(); });
  $('resumeBtn').addEventListener('click', resume);
  $('restartBtn').addEventListener('click', startRun);
  $('retryBtn').addEventListener('click', retry);
  $('reviveBtn').addEventListener('click', watchAd);
  $('rerollBtn').addEventListener('click', reroll);
  $('adClose').addEventListener('click', () => { screens.dodge(); audio.click(); });
  for (const t of document.querySelectorAll('[data-setting]')) t.addEventListener('click', () => toggle(t.dataset.setting));

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const confirm = e.code === 'Space' || e.code === 'Enter';
    if (e.code === 'KeyM' && !e.repeat) return toggle('sound');
    if (mode === 'play') {
      if (input.keyDown(e.code, e.repeat)) e.preventDefault();
      else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) pause();
      return;
    }
    if (e.repeat) return;
    const onButton = document.activeElement?.tagName === 'BUTTON';
    if (mode === 'title' && confirm && !onButton) { e.preventDefault(); startRun(); }
    else if (mode === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) resume();
    else if (mode === 'over' && (e.code === 'KeyR' || (confirm && !onButton))) { e.preventDefault(); retry(); }
    else if (mode === 'draft') {
      const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (n >= 0) pick(n);
      else if (e.code === 'KeyR') reroll();
      else if (performance.now() >= modalReadyAt) {
        if (e.code === 'ArrowDown' || e.code === 'ArrowRight') screens.moveFocus(1);
        if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') screens.moveFocus(-1);
      }
    }
  });
  addEventListener('keyup', (e) => input.keyUp(e.code));
  addEventListener('blur', () => { input.release(); pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); audio.suspend(); } else audio.resume();
  });

  renderer.resize();
  applySettings();
  screens.title(save);
  go('title');
  if (autopilot) startRun();
  requestAnimationFrame(frame);

  // Handle for the screenshot and smoke-test scripts.
  window.__lane = {
    get world() { return world; },
    get mode() { return mode; },
    renderer, audio,
    // Restarts the seed and lets the bot play at full speed until
    // `until(world)` is true. Same seed, same moment, every time.
    fastForward(until, maxSeconds = 900) {
      world = createWorld({ seed: newSeed() });
      pilot = createPilot();
      while (world.phase !== 'over' && world.time < maxSeconds && !until(world)) {
        if (world.phase === 'draft') chooseCard(world, botPick(world));
        stepWorld(world, STEP, { targetX: pilot(world) });
        world.events.length = 0;
      }
      clearTimeout(pending);
      renderer.reset(world.tide);
      hud.reset();
      return until(world);
    },
  };
}
