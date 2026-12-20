import { createRng } from '../sim/rng.js';
import { BPM, BOSS_BPM, SWING, ENTRANCE, barEvents, moodOf } from './score.js';

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// Plays the score with synths. It works on any audio context, so the same code
// runs live and in an offline render (scripts/soundtrack.js).
export function createMusic(ac, out) {
  const rate = ac.sampleRate;
  const rng = createRng(77);

  let voice = null; // the note being built, see play()
  const own = (n) => { voice?.nodes.push(n); return n; };

  // ------------------------------------------------------------ mixer
  const node = (gain, to) => { const g = own(ac.createGain()); g.gain.value = gain; if (to) g.connect(to); return g; };
  const fader = node(0, out);
  const tone = ac.createBiquadFilter(); // closes in menus, as if next door
  tone.type = 'lowpass';
  tone.frequency.value = 19000;
  tone.Q.value = 0.4;
  tone.connect(fader);
  const drums = node(0.95, tone);
  const duck = node(1, tone); // everything that makes way for the kick
  const bass = node(0.38, duck);
  const keys = node(1.8, duck);
  const lead = node(1.8, duck);

  const echo = ac.createDelay(1);
  echo.delayTime.value = (60 / BPM) * 0.75;
  const repeat = node(0.34);
  const echoTone = ac.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 2600;
  echo.connect(echoTone).connect(repeat).connect(echo);
  echoTone.connect(node(0.4, duck));
  const hall = ac.createConvolver();
  hall.buffer = impulse(1.3);
  hall.connect(node(0.34, duck));
  lead.connect(node(0.45, echo));
  lead.connect(node(0.35, hall));
  keys.connect(node(0.35, hall));
  drums.connect(node(0.06, hall));

  function impulse(seconds) {
    const n = Math.floor(rate * seconds);
    const buffer = ac.createBuffer(2, n, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buffer.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = rng.range(-1, 1) * (1 - i / n) ** 3.2 * 0.5;
    }
    return buffer;
  }

  // ------------------------------------------------------------ drum kit
  // Rendered once into buffers, so a busy bar costs almost nothing.
  function hit(seconds, sample) {
    const n = Math.floor(rate * seconds);
    const buffer = ac.createBuffer(1, n, rate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = sample(i / rate, i) * Math.min(1, (n - i) / (rate * 0.005));
    return buffer;
  }
  const white = () => rng.range(-1, 1);
  const highpass = (amount) => { let x0 = 0; let y = 0; return (x) => { y = amount * (y + x - x0); x0 = x; return y; }; };
  const swept = (from, to, speed) => { let phase = 0; return (t) => { phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t * speed))) / rate; return Math.sin(phase); }; };
  const kickOsc = swept(190, 46, 34);
  const snareOsc = swept(260, 178, 40);
  const tomOsc = swept(210, 92, 16);
  const hpSnare = highpass(0.82);
  const hpHat = highpass(0.35);
  const hpOpen = highpass(0.4);
  const hpClap = highpass(0.72);
  const hpCrash = highpass(0.5);
  const kit = {
    kick: hit(0.34, (t) => Math.tanh(kickOsc(t) * Math.exp(-t * 10) * 1.9) * 0.9 + white() * Math.exp(-t * 400) * 0.25),
    snare: hit(0.26, (t) => snareOsc(t) * Math.exp(-t * 26) * 0.55 + hpSnare(white()) * Math.exp(-t * 19) * 0.62),
    tom: hit(0.3, (t) => Math.tanh(tomOsc(t) * Math.exp(-t * 11) * 1.4)),
    hat: hit(0.06, (t) => hpHat(white()) * Math.exp(-t * 75) * 0.8),
    open: hit(0.2, (t) => hpOpen(white()) * Math.exp(-t * 17) * 0.62),
    clap: hit(0.24, (t) => hpClap(white()) * (t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 22)) * 0.75),
    crash: hit(1.3, (t) => hpCrash(white()) * Math.exp(-t * 3.4) * 0.4),
  };
  const LEVEL = { kick: 0.62, snare: 0.85, tom: 0.6, hat: 0.8, open: 0.7, clap: 0.6, crash: 0.5 };
  function drum(name, t, vel) {
    const s = ac.createBufferSource();
    s.buffer = kit[name];
    const level = node(LEVEL[name] * vel, drums);
    s.connect(level);
    s.onended = () => level.disconnect();
    s.start(t);
    if (name === 'kick' && vel > 0.8) {
      duck.gain.setValueAtTime(0.5, t);
      duck.gain.linearRampToValueAtTime(1, t + 0.2);
    }
  }

  // ------------------------------------------------------------ synths
  // Each note unplugs all of its nodes when its last oscillator stops, so a
  // ten-minute run costs no more than the first bar.
  function play(inst, e) {
    voice = { nodes: [], last: null, ends: -1 };
    PLAY[inst](e.notes, e.t, e.len, e.vel);
    const { nodes, last } = voice;
    last.onended = () => { for (const n of nodes) n.disconnect(); };
    voice = null;
  }
  function env(peak, t, attack, hold, release, to) {
    const g = own(ac.createGain());
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(peak * 0.75, t + attack, 0.08);
    g.gain.setTargetAtTime(0, t + Math.max(attack, hold), release / 3);
    g.connect(to);
    return g;
  }
  function osc(type, freq, t, stop, to, detune = 0) {
    const o = own(ac.createOscillator());
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(stop);
    if (stop > voice.ends) { voice.ends = stop; voice.last = o; }
    return o;
  }
  function lowpass(t, from, to, time, q, dest) {
    const f = own(ac.createBiquadFilter());
    f.type = 'lowpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.setTargetAtTime(to, t + 0.004, time);
    f.connect(dest);
    return f;
  }
  function vibrato(oscs, t, stop, speed, cents, delay) {
    const depth = own(ac.createGain());
    depth.gain.setValueAtTime(0, t + delay);
    depth.gain.linearRampToValueAtTime(cents, t + delay + 0.15);
    osc('sine', speed, t, stop, depth);
    for (const o of oscs) depth.connect(o.detune);
  }

  const GRIT = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3));
  let alienAt = 0;
  const PLAY = {
    // saw and sub through a filter that snaps shut: the quack in the funk
    bass([m], t, len, vel) {
      const stop = t + len + 0.12;
      const g = env(0.62 * vel, t, 0.004, len, 0.07, bass);
      const f = lowpass(t, 500 + 2600 * vel * vel, 460, 0.06, 8, g);
      osc('sawtooth', hz(m), t, stop, f);
      osc('square', hz(m), t, stop, f, 7);
      osc('sine', hz(m < 34 ? m : m - 12), t, stop, node(0.4, g));
    },
    // the mech's own bass: the same saw, driven until it snarls
    growl([m], t, len, vel) {
      const stop = t + len + 0.15;
      const g = env(0.2 * vel, t, 0.005, len, 0.08, keys);
      const grit = own(ac.createWaveShaper());
      grit.curve = GRIT;
      grit.connect(g);
      const f = lowpass(t, 300, 1500, 0.06, 6, node(2.2, grit));
      osc('sawtooth', hz(m), t, stop, f, -9);
      osc('sawtooth', hz(m + 12), t, stop, f, 9);
    },
    clav(notes, t, len, vel) {
      const g = env(0.17 * vel, t, 0.002, Math.min(len, 0.09), 0.05, keys);
      const f = own(ac.createBiquadFilter());
      f.type = 'bandpass';
      f.Q.value = 1.6;
      f.frequency.setValueAtTime(2600, t);
      f.frequency.setTargetAtTime(900, t, 0.05);
      f.connect(g);
      for (const m of notes) { osc('square', hz(m + 12), t, t + 0.2, f); osc('sawtooth', hz(m), t, t + 0.2, f, 6); }
    },
    // FM electric piano
    keys(notes, t, len, vel) {
      const stop = t + len + 0.5;
      for (const m of notes) {
        const g = env(0.13 * vel, t, 0.004, len, 0.4, keys);
        const car = osc('sine', hz(m), t, stop, g);
        for (const [ratio, index, decay] of [[1, 1.7, 0.5], [14, 0.35, 0.05]]) {
          const depth = own(ac.createGain());
          depth.gain.setValueAtTime(hz(m) * index, t);
          depth.gain.setTargetAtTime(hz(m) * index * 0.15, t, decay);
          depth.connect(car.frequency);
          osc('sine', hz(m) * ratio, t, stop, depth);
        }
      }
    },
    arp([m], t, len, vel) {
      const g = env(0.075 * vel, t, 0.002, len * 0.6, 0.06, keys);
      osc('sawtooth', hz(m), t, t + 0.2, lowpass(t, 3200, 700, 0.05, 5, g));
    },
    lead([m], t, len, vel) {
      const stop = t + len + 0.2;
      const g = env(0.2 * vel, t, 0.01, len, 0.12, lead);
      const f = lowpass(t, 4200, 2100, 0.12, 3, g);
      const oscs = [osc('sawtooth', hz(m), t, stop, f, -7), osc('square', hz(m), t, stop, node(0.5, f), 7)];
      for (const o of oscs) { o.frequency.setValueAtTime(hz(m - 0.6), t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.035); }
      if (len > 0.3) vibrato(oscs, t, stop, 5.6, 16, 0.18);
    },
    brass(notes, t, len, vel) {
      const g = env(0.12 * vel, t, 0.02, len, 0.09, lead);
      const f = lowpass(t, 600, 2600, 0.04, 1, g);
      for (const m of notes) { osc('sawtooth', hz(m), t, t + len + 0.2, f, -8); osc('sawtooth', hz(m), t, t + len + 0.2, f, 9); }
    },
    // a reed with two formants, a scoop into the note and a bit of spit
    sax([m], t, len, vel) {
      const stop = t + len + 0.15;
      const g = env(0.34 * vel, t, 0.022, len, 0.1, lead);
      const body = lowpass(t, 1500, 3400, 0.05, 0.8, g);
      const form = [[620, 5, 7], [1450, 4, 6]].reduce((to, [freq, q, gain]) => {
        const p = own(ac.createBiquadFilter());
        p.type = 'peaking'; p.frequency.value = freq; p.Q.value = q; p.gain.value = gain;
        p.connect(to);
        return p;
      }, body);
      const oscs = [osc('sawtooth', hz(m), t, stop, node(0.6, form)), osc('square', hz(m), t, stop, node(0.22, form), 4)];
      for (const o of oscs) { o.frequency.setValueAtTime(hz(m - 1.3), t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.06); }
      vibrato(oscs, t, stop, 5.2, 24, 0.14);
      const air = ac.createBufferSource();
      air.buffer = kit.open;
      air.connect(node(0.12 * vel, form));
      air.start(t);
    },
    alien([m], t, len, vel) {
      const stop = t + len + 0.4;
      const g = env(0.17 * vel, t, 0.09, len, 0.3, lead);
      const o = osc('sine', hz(alienAt || m - 5), t, stop, g);
      o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.32);
      vibrato([o], t, stop, 6.4, 46, 0.05);
      alienAt = m;
    },
  };

  // ------------------------------------------------------------ sequencer
  let playing = false;
  let bar = 0;
  let barAt = 0; // when the next bar starts
  let seed = 1;
  let queue = [];
  let marks = []; // bar starts, to tell the beat
  let line = null; // what the current bar was written for
  let done = 0; // everything before this has been handed to the synths
  let beats = 0;
  let muffled = null;

  function start(at, newSeed = 1) {
    playing = true;
    bar = beats = 0;
    seed = newSeed;
    barAt = at;
    queue = [];
    marks = [];
    alienAt = done = 0;
    line = null;
    fader.gain.cancelScheduledValues(at);
    fader.gain.setTargetAtTime(1, at, 0.01);
  }
  function stop(at) {
    playing = false;
    queue = [];
    marks = [];
    fader.gain.cancelScheduledValues(at);
    fader.gain.setTargetAtTime(0, at, 0.05);
  }
  function muffle(on, at) {
    if (on === muffled) return;
    muffled = on;
    tone.frequency.cancelScheduledValues(at);
    tone.frequency.setTargetAtTime(on ? 520 : 19000, at, on ? 0.08 : 0.05);
  }

  const write = (b, band) => barEvents({ ...b, band }).map((e) => ({
    ...e, t: b.at + (e.step + (e.step % 2 ? SWING : 0)) * b.step, len: e.len * b.step,
  })).sort((x, y) => x.t - y.t);

  // Queues every note due before `until`. Mood and tempo change on the downbeat.
  // The line-up changes at once: whoever joins comes in on the very next note.
  function schedule(until, state) {
    if (!playing) return;
    const cast = JSON.stringify(state.band);
    if (line && cast !== line.cast) {
      line.cast = cast;
      const flourish = queue.filter((e) => e.entrance);
      queue = [...write(line, state.band).filter((e) => e.t >= done), ...flourish].sort((a, b) => a.t - b.t);
    }
    while (barAt < until) {
      const step = 15 / (state.boss ? BOSS_BPM : BPM);
      line = { bar, seed, mood: moodOf(state.tide), boss: state.boss, at: barAt, step, cast };
      queue = [...queue, ...write(line, state.band)].sort((a, b) => a.t - b.t);
      marks.push({ t: barAt, beats, length: step * 4 });
      if (marks.length > 4) marks.shift();
      barAt += step * 16;
      beats += 4;
      bar += 1;
    }
    while (queue.length && queue[0].t < until) {
      const e = queue.shift();
      if (kit[e.inst]) drum(e.inst, e.t, e.vel);
      else play(e.inst, e);
    }
    done = Math.max(done, until);
  }

  // A recruit's entrance: a short lick of their own, on the next half beat.
  function enter(troop, now) {
    if (!playing || !line) return false;
    const half = line.step * 2;
    const at = line.at + Math.ceil((Math.max(now + 0.03, line.at) - line.at) / half) * half;
    for (const [s, inst, notes, len, vel] of ENTRANCE[troop]) {
      queue.push({ inst, notes, vel, entrance: true, t: at + (s + (s % 2 ? SWING : 0)) * line.step, len: len * line.step });
    }
    queue.sort((a, b) => a.t - b.t);
    return true;
  }

  return {
    start, stop, muffle, schedule, enter,
    get playing() { return playing; },
    // After a stall (a hidden tab), pick up from now instead of rushing to catch up.
    catchUp(now) {
      if (!playing || (queue[0]?.t ?? barAt) > now - 0.1) return;
      queue = [];
      line = null;
      barAt = now + 0.05;
    },
    // Beats since the start, or null when silent. The whole game dances to it.
    beat(now) {
      let m = null;
      for (const k of marks) if (k.t <= now) m = k;
      return playing && m ? m.beats + (now - m.t) / m.length : null;
    },
  };
}
