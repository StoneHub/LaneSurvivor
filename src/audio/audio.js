import { createMusic } from './music.js';
import { bandOf } from './score.js';

// All sound is synthesised: no files to load, nothing to license.
export const MUSIC_LEVEL = 0.6;
const VOLUME = 0.5;

// Everything ends in one limiter, so a busy fight never clips.
export function createMaster(ac) {
  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 8;
  const input = ac.createGain();
  input.gain.value = VOLUME;
  input.connect(limiter).connect(ac.destination);
  return { input };
}

const semitone = (n) => Math.pow(2, n / 12);
// The soundtrack is in D minor, so effects use F major pentatonic: same notes.
const F4 = 349.23;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export function createAudio({ muted = false, music = true } = {}) {
  let ac = null;
  let master = null;
  let band = null;
  let musicBus = null;
  let musicOn = music;
  let noise = null;
  let isMuted = muted;
  let wanted = false; // the game wants music, once sound is unlocked
  let startAt = 0;
  let gemRun = 0;
  let gemAt = 0;
  let chainRun = 0;
  let chainAt = 0;
  const last = {};

  // Browsers only allow sound after a tap or key press.
  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = createMaster(ac).input;
      if (isMuted) master.gain.value = 0;
      musicBus = ac.createGain();
      musicBus.gain.value = musicOn ? MUSIC_LEVEL : 0;
      musicBus.connect(master);
      band = createMusic(ac, musicBus);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }

  const throttled = (key, gap) => {
    const now = ac.currentTime;
    if (now - (last[key] ?? -1) < gap) return true;
    last[key] = now;
    return false;
  };

  function tone(freq, dur, { type = 'square', vol = 0.2, to = freq, at = 0, bus = master, attack = 0.003 } = {}) {
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function hiss(dur, { vol = 0.2, from = 4000, to = 400, type = 'lowpass', at = 0, bus = master, q = 1 } = {}) {
    const t = ac.currentTime + at;
    const s = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  const arp = (notes, gap, o = {}) => notes.forEach((n, i) => tone(F4 * semitone(n), o.dur ?? 0.14, { vol: 0.16, ...o, at: i * gap }));
  const boom = (v = 1) => {
    tone(150, 0.5 * v, { type: 'sine', vol: 0.5 * v, to: 34 });
    hiss(0.45 * v, { vol: 0.38 * v, from: 2600, to: 120 });
  };

  const SFX = {
    shoot(e) {
      if (throttled('shoot', 0.07)) return;
      const j = 1 + Math.random() * 0.08;
      if (e.weapon === 'laser') tone(220 * j, 0.12, { type: 'sawtooth', vol: 0.035, to: 260 });
      else if (e.weapon === 'rocket') hiss(0.28, { vol: 0.16, from: 900, to: 3200, type: 'bandpass' });
      else if (e.weapon === 'spread') tone(620 * j, 0.08, { vol: 0.05, to: 170 });
      else tone((e.evolved ? 700 : 900) * j, 0.06, { vol: 0.045, to: 260 });
    },
    hit(e) {
      if (e.quiet || throttled('hit', 0.045)) return;
      tone(e.crit ? 1500 : 320, 0.035, { vol: e.crit ? 0.07 : 0.035, to: 120, type: 'triangle' });
    },
    kill(e, w) {
      if (e.r > 30 && e.enemy !== 'mini' && e.enemy !== 'mega') return boom(0.6);
      if (throttled('kill', 0.035)) return;
      // pops climb in pitch with the combo
      const f = (F4 / 2) * semitone(PENTA[Math.min(PENTA.length - 1, Math.floor(w.combo / 8))]);
      tone(f * 2, 0.09, { vol: 0.1, to: f * 0.6 });
      hiss(0.07, { vol: 0.08, from: 5000, to: 900 });
    },
    explode(e) { if (!throttled('explode', 0.08)) boom(e.kind === 'tnt' ? 0.95 : 0.45); },
    gem() {
      const now = ac.currentTime;
      gemRun = now - gemAt < 0.35 ? gemRun + 1 : 0;
      gemAt = now;
      if (throttled('gem', 0.04)) return;
      tone(F4 * 2 * semitone(PENTA[gemRun % PENTA.length]), 0.1, { type: 'sine', vol: 0.11 });
    },
    gateHit(e, w) {
      if (e.flipped) return arp([0, 4, 7, 12], 0.045, { type: 'square', vol: 0.13 });
      if (!e.changed || throttled('gate', 0.04)) return;
      const row = w.gates.find((r) => r.id === e.row);
      const charge = row ? row.pair[e.side].charge : 0;
      tone(330 * semitone(Math.min(24, charge * 7)), 0.07, { vol: 0.08, type: 'triangle' });
    },
    gatePass(e) {
      if (e.blue) { arp([0, 7, 12, 16, 19], 0.04, { vol: 0.15, dur: 0.22 }); hiss(0.35, { vol: 0.12, from: 800, to: 9000, type: 'highpass' }); }
      else { tone(200, 0.4, { type: 'sawtooth', vol: 0.22, to: 60 }); tone(212, 0.4, { type: 'sawtooth', vol: 0.18, to: 56 }); }
    },
    sideGateHit(e) {
      if (e.style === 'vault') {
        if (throttled('vaultHit', 0.05)) return;
        const frac = e.maxArmor ? 1 - e.armor / e.maxArmor : 0;
        tone(170 + frac * 220, 0.055, { type: 'triangle', vol: 0.09, to: 95 });
        hiss(0.035, { vol: 0.05, from: 2200, to: 600 });
        return;
      }
      if (!e.changed || throttled('sideGate', 0.04)) return;
      tone(520, 0.06, { type: 'triangle', vol: 0.08, to: 760 });
    },
    vaultCrack() {
      boom(0.75);
      arp([0, 4, 7, 12, 16], 0.04, { type: 'triangle', vol: 0.15, dur: 0.22 });
    },
    sideGatePass(e) {
      if (!e.opened) {
        tone(160, 0.22, { type: 'sawtooth', vol: 0.18, to: 70 });
        return;
      }
      if (e.style === 'chain' && !e.gold) {
        const now = ac.currentTime;
        chainRun = now - chainAt < 1.1 ? chainRun + 1 : 0;
        chainAt = now;
        const n = PENTA[Math.min(PENTA.length - 1, chainRun)];
        tone(F4 * semitone(n), 0.11, { type: 'triangle', vol: 0.14, to: F4 * semitone(n + 2) });
        return;
      }
      arp([0, 7, 12, 16, 19, 24], 0.038, { vol: 0.16, dur: 0.24 });
      hiss(0.32, { vol: 0.11, from: 900, to: 9500, type: 'highpass' });
    },
    hurt() { if (throttled('hurt', 0.1)) return; tone(240, 0.2, { type: 'sawtooth', vol: 0.2, to: 70 }); hiss(0.14, { vol: 0.2, from: 1800, to: 200 }); },
    slamWarn() { for (const at of [0, 0.22, 0.44]) tone(740, 0.1, { vol: 0.11, at }); },
    slam() { boom(1.1); },
    orbs() { tone(500, 0.3, { type: 'sine', vol: 0.18, to: 150 }); },
    bossSpawn() { for (const at of [0, 0.4, 0.8]) tone(98, 0.34, { type: 'sawtooth', vol: 0.3, to: 88, at }); },
    bossDie() { boom(1.5); arp([0, 4, 7, 12, 16, 19, 24], 0.07, { vol: 0.16, dur: 0.3, type: 'triangle' }); },
    comboTier(e) { arp([e.tier, e.tier + 4, e.tier + 7, e.tier + 12], 0.05, { vol: 0.12 }); },
    levelUp() { arp([0, 4, 7, 12, 7, 12, 16], 0.06, { vol: 0.17, dur: 0.2 }); },
    recruit(e) {
      // They play themselves in. The jingle is only for when the music is off.
      if (band.enter(e.troop, ac.currentTime)) return;
      arp(e.troop === 'mech' ? [0, 0, 7, 12] : [0, 4, 7], 0.07, { vol: 0.15, dur: 0.16 }); tone(F4 / 2, 0.2, { type: 'sawtooth', vol: 0.1, at: 0.21 });
    },
    block() { if (throttled('block', 0.08)) return; tone(1900, 0.12, { type: 'triangle', vol: 0.14, to: 1300 }); hiss(0.05, { vol: 0.12, from: 8000, to: 5000, type: 'highpass' }); },
    snipe() { if (throttled('snipe', 0.1)) return; hiss(0.16, { vol: 0.17, from: 6000, to: 500 }); tone(1300, 0.1, { type: 'sawtooth', vol: 0.06, to: 180 }); },
    lob() { tone(180, 0.12, { type: 'sine', vol: 0.2, to: 420 }); },
    upgrade() { tone(660, 0.1, { vol: 0.16 }); tone(990, 0.2, { vol: 0.16, at: 0.08 }); },
    evolve() { boom(1); arp([0, 3, 7, 12, 15, 19, 24, 27], 0.06, { vol: 0.18, dur: 0.4, type: 'sawtooth' }); },
    pickup() { arp([12, 16, 19, 24], 0.05, { vol: 0.15, type: 'triangle' }); },
    nuke() { boom(1.6); },
    shieldPop() { tone(1200, 0.3, { type: 'sine', vol: 0.22, to: 300 }); hiss(0.2, { vol: 0.12, from: 7000, to: 2000, type: 'highpass' }); },
    shieldUp() { tone(500, 0.25, { type: 'sine', vol: 0.12, to: 1000 }); },
    wave() { arp([0, 5, 7], 0.08, { vol: 0.11, type: 'triangle' }); },
    revive() { arp([0, 7, 12, 19, 24], 0.07, { vol: 0.18, dur: 0.35 }); },
    over() {
      // the sad trombone, obviously
      [0, -1, -2].forEach((n, i) => tone(233 * semitone(n), 0.3, { type: 'sawtooth', vol: 0.2, at: 0.25 + i * 0.32, attack: 0.04 }));
      tone(233 * semitone(-3), 0.9, { type: 'sawtooth', vol: 0.22, to: 190, at: 1.21, attack: 0.04 });
    },
  };

  return {
    unlock,
    handle(e, w) {
      if (ac && !isMuted && ac.state === 'running') SFX[e.type]?.(e, w);
    },
    // Called every frame. `menu` plays the band through the wall.
    tick(w, menu) {
      if (!band || ac.state !== 'running') return;
      const now = ac.currentTime;
      if (wanted && musicOn && !band.playing && now >= startAt) band.start(now + 0.06, w.seed);
      if (!band.playing) return;
      band.muffle(menu, now);
      band.catchUp(now);
      band.schedule(now + 0.22, {
        tide: w.tide, band: bandOf(w.player),
        boss: w.phase !== 'over' && w.enemies.some((e) => e.def.boss),
      });
    },
    beat() { return band?.beat(ac.currentTime) ?? null; },
    click() { if (ac && !isMuted) tone(700, 0.06, { vol: 0.14, to: 900 }); },
    count(i) { if (ac && !isMuted && !throttled('count', 0.03)) tone(500 + i * 600, 0.04, { vol: 0.07 }); },
    star(i) { if (ac && !isMuted) arp([i * 4, i * 4 + 7, i * 4 + 12], 0.05, { vol: 0.17, dur: 0.25 }); },
    // Starts the song from the top after `delay` seconds, or stops it.
    setMusic(on, delay = 0) {
      wanted = on;
      startAt = (ac?.currentTime ?? 0) + delay;
      if (band?.playing) band.stop(ac.currentTime);
    },
    setMusicOn(on) {
      musicOn = on;
      if (!ac) return;
      musicBus.gain.setTargetAtTime(on ? MUSIC_LEVEL : 0, ac.currentTime, 0.03);
      if (!on && band.playing) band.stop(ac.currentTime);
    },
    setMuted(m) {
      isMuted = m;
      if (master) master.gain.setTargetAtTime(m ? 0 : VOLUME, ac.currentTime, 0.02);
    },
    suspend() { if (ac?.state === 'running') ac.suspend().catch(() => {}); },
    resume() { if (ac && ac.state !== 'running') ac.resume().catch(() => {}); },
    get state() { return ac?.state ?? 'locked'; },
    get muted() { return isMuted; },
  };
}
