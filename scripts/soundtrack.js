// Renders the soundtrack to a WAV, through the same synth code the game plays,
// and prints its levels.   npm run soundtrack [out.wav]
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { noTroops } from '../src/sim/troops.js';

const out = process.argv[2] ?? 'soundtrack.wav';
// One run in fast forward. [name, seconds, tide, boss, who has joined by then]
const STORY = [];
const player = { squad: 8, troops: noTroops() };
const scene = (name, seconds, { tide = 0, boss = false, squad = 0, join = null } = {}) => {
  if (squad) player.squad = squad;
  if (join) player.troops[join] += 1;
  STORY.push([name, seconds, tide, boss, structuredClone(player), join]);
};
scene('eight troopers', 10);
scene('a small crowd', 6, { squad: 25 });
scene('+ guard', 8, { join: 'guard' });
scene('+ medic', 8, { join: 'medic' });
scene('+ sniper', 8, { join: 'sniper' });
scene('+ sax man', 16, { join: 'sax' });
scene('+ second sax man', 16, { join: 'sax' });
scene('+ grenadier', 8, { join: 'grenadier' });
scene('+ mech, full band', 20, { squad: 120, join: 'mech', tide: 0.6 });
scene('boss', 16, { boss: true });
Object.assign(player, { squad: 5, troops: noTroops() });
scene('almost wiped', 12, { tide: -0.8 });

const server = await serve();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/manifest.webmanifest`);
  const { pcm, cost } = await page.evaluate(async (story) => {
    const { createMusic } = await import('/src/audio/music.js');
    const { MUSIC_LEVEL, createMaster } = await import('/src/audio/audio.js');
    const total = story.reduce((s, [, seconds]) => s + seconds, 0);
    const ac = new OfflineAudioContext(2, total * 44100, 44100);
    const bus = ac.createGain();
    bus.gain.value = MUSIC_LEVEL;
    bus.connect(createMaster(ac).input);
    const { bandOf } = await import('/src/audio/score.js');
    const music = createMusic(ac, bus);
    music.start(0.05, 5);
    // Pause the render every fifth of a second to queue a little more, which is
    // how the game feeds it.
    const stateAt = (t) => {
      let end = 0;
      for (const [, seconds, tide, boss, player, joined] of story) {
        if (t < end + seconds) return { tide, boss, band: bandOf(player), joined, first: t < end + 0.2 };
        end += seconds;
      }
      return null;
    };
    music.schedule(0.22, stateAt(0));
    for (let t = 0.2; t < total - 0.4; t += 0.2) {
      ac.suspend(t).then(() => {
        const state = stateAt(t);
        if (state.first && state.joined) music.enter(state.joined, t);
        music.schedule(t + 0.22, state);
        ac.resume();
      });
    }
    const began = performance.now();
    const buffer = await ac.startRendering();
    const cost = (performance.now() - began) / 1000 / total;
    const l = buffer.getChannelData(0);
    const r = buffer.getChannelData(1);
    const pcm = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
      pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
    }
    const bytes = new Uint8Array(pcm.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { pcm: btoa(text), cost };
  }, STORY);

  const data = Buffer.from(pcm, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(44100, 24); head.writeUInt32LE(44100 * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(out, Buffer.concat([head, data]));

  const s = new Int16Array(data.buffer, data.byteOffset, data.length / 2);
  const db = (v) => (20 * Math.log10(v || 1e-9)).toFixed(1).padStart(6);
  let at = 0;
  for (const [name, seconds] of STORY) {
    let peak = 0;
    let sum = 0;
    let low = 0;
    let lows = 0;
    let quiet = 0;
    const end = at + seconds * 88200;
    let run = 0;
    for (let i = at; i < end; i += 2) {
      const v = s[i] / 32768;
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
      low += (v - low) * 0.028; // about 200 Hz
      lows += low * low;
      run = Math.abs(v) < 0.001 ? run + 1 : 0;
      quiet = Math.max(quiet, run);
    }
    const n = (end - at) / 2;
    console.log(`${name.padEnd(20)} peak ${db(peak)} dB  rms ${db(Math.sqrt(sum / n))} dB  below 200 Hz ${db(Math.sqrt(lows / n))} dB  longest silence ${(quiet / 44.1).toFixed(0)} ms`);
    at = end;
  }
  console.log(`Synth cost: ${(cost * 100).toFixed(1)}% of one core. Saved ${out}`);
} finally {
  await browser.close();
  server.close();
}
