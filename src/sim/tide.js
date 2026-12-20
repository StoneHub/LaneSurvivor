import { clamp } from './config.js';

// How the war is going, from -1 (the monsters are winning) to 1 (we are). It
// only drives the show: the city battle and the music. No rule may read it.

// A squad that is about on schedule for each wave.
export const parSquad = (wave) => 11 * wave ** 1.6;

export function tideTarget({ squad, wave, combo, pain, enraged }) {
  if (squad <= 0) return -1;
  const strength = clamp(Math.log2(squad / parSquad(wave)) / 2, -0.8, 0.8);
  return clamp(strength + Math.min(0.3, combo / 150) - pain - (enraged ? 0.3 : 0), -1, 1);
}

// Losing a third of the squad at once hurts about as much as it should.
export const painFrom = (lost, before) => Math.min(0.9, (lost / Math.max(6, before)) * 1.7);

export function stepTide(w, dt, enraged) {
  w.pain *= Math.exp(-dt / 5);
  const target = tideTarget({ squad: w.player.squad, wave: w.wave, combo: w.combo, pain: w.pain, enraged });
  w.tide += (target - w.tide) * (1 - Math.exp(-dt / 2));
}
