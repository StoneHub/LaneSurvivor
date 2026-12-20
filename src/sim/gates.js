import { PLAYER, clamp } from './config.js';
import { WEAPONS, MAX_WEAPON_LEVEL } from './weapons.js';
import { TROOPS, noTroops, pickTroop, troopName } from './troops.js';

// A gate holds a value that rises while you shoot it. `charge` is measured in
// seconds of focused fire, not damage, so a gate takes the same effort at wave 1
// and wave 10 and with every weapon.
//
//   add     "+5 SQUAD"        whole units, red below zero
//   mul     "×2 SQUAD"        tenths, red below ×1
//   rate    "×2 FIRE RATE"    tenths, timed buff, red below ×1
//   recruit "+2 SNIPERS"      specialists, red at zero
//   weapon  "SPREAD SHOT"     locked (red) until charge reaches `lock`

export const RATE_BUFF_SECONDS = 9;

export function createGate(spec) {
  return { charge: 0, ...spec };
}

const tenths = (v) => Math.round(v * 10) / 10;

export function gateValue(gate) {
  if (gate.kind === 'weapon') return gate.charge >= gate.lock ? 1 : 0;
  const raw = gate.start + gate.charge * gate.perSecond;
  return gate.kind === 'add' || gate.kind === 'recruit'
    ? Math.min(gate.max, Math.floor(raw + 1e-9))
    : Math.min(gate.max, Math.floor(raw * 10 + 1e-6) / 10);
}

export function isBlue(gate) {
  const v = gateValue(gate);
  if (gate.kind === 'add' || gate.kind === 'recruit') return v > 0;
  if (gate.kind === 'weapon') return v === 1;
  return v >= 1;
}

export function isMaxed(gate) {
  return gate.kind === 'weapon' ? isBlue(gate) : gateValue(gate) >= gate.max;
}

// Adds fire to a gate. Returns what changed so the caller can play feedback.
export function chargeGate(gate, seconds) {
  const before = gateValue(gate);
  const wasBlue = isBlue(gate);
  if (isMaxed(gate)) return { changed: false, flipped: false, maxed: true };
  gate.charge += seconds;
  return {
    changed: gateValue(gate) !== before,
    flipped: !wasBlue && isBlue(gate),
    maxed: isMaxed(gate),
  };
}

export function gateLabel(gate) {
  const v = gateValue(gate);
  if (gate.kind === 'add') return { big: v > 0 ? `+${v}` : `${v}`, small: 'SQUAD' };
  if (gate.kind === 'recruit') return { big: v > 0 ? `+${v}` : '0', small: troopName(gate.troop, gate.max) };
  if (gate.kind === 'mul') return { big: `×${v}`, small: 'SQUAD' };
  if (gate.kind === 'rate') return { big: `×${v}`, small: 'FIRE RATE' };
  const left = Math.max(0, Math.ceil((gate.lock - gate.charge) * 10));
  return { big: WEAPONS[gate.weapon].gate, small: left > 0 ? `LOCKED ${left}` : 'GRAB IT!' };
}

// Pure squad arithmetic. A gate can gut a squad but never finish it off.
export function squadAfterGate(squad, gate) {
  const v = gateValue(gate);
  if (gate.kind === 'add') return clamp(squad + v, 1, PLAYER.maxSquad);
  if (gate.kind === 'mul') return clamp(Math.round(squad * v), 1, PLAYER.maxSquad);
  return squad;
}

// Walking through a weapon gate: the same gun levels up, a new gun inherits the
// current level, so a swap is a sidegrade and never a punishment.
export function weaponAfterGate(weapon, gate) {
  if (gate.kind !== 'weapon' || !isBlue(gate)) return weapon;
  if (gate.weapon === weapon.id) {
    return { ...weapon, level: Math.min(MAX_WEAPON_LEVEL, weapon.level + 1) };
  }
  return { id: gate.weapon, level: weapon.level, evolved: false };
}

// Big squads get smaller multipliers, or every long run would end at 999.
const mulCap = (squad) => (squad < 50 ? 2 : squad < 150 ? 1.6 : 1.3);

// Two gates side by side. One side is always worth having without any shooting,
// the other is a gamble: worse now, better if you spend your fire on it.
// `recruit` rows always offer specialists, sometimes two kinds to choose from.
export function rollGatePair(rng, { wave, weapon, squad = 10, troops = noTroops(), recruit = false }) {
  const base = 4 + Math.floor(wave * 0.6);
  const safe = () =>
    createGate({ kind: 'add', start: rng.int(1, 2 + Math.floor(wave / 2)), perSecond: base * 0.7, max: base * 2 });
  const trap = () =>
    createGate({ kind: 'add', start: -rng.int(3, 4 + wave * 2), perSecond: base * 1.8, max: base * 3 });
  const mul = () =>
    createGate({ kind: 'mul', start: tenths(rng.range(0.5, 0.8)), perSecond: 0.36, max: mulCap(squad) });
  const rate = () =>
    createGate({ kind: 'rate', start: tenths(rng.range(0.6, 1.2)), perSecond: 0.45, max: 2.5 });
  const gun = () =>
    createGate({
      kind: 'weapon',
      weapon: rng.pick(Object.keys(WEAPONS).filter((id) => id !== 'blaster' || weapon.id === 'blaster')),
      lock: 2.2,
    });

  const enlist = (troop) =>
    createGate({ kind: 'recruit', troop, start: 0, perSecond: TROOPS[troop].pack / 2.2, max: TROOPS[troop].pack });
  const first = recruit ? pickTroop(rng, troops) : null;
  if (first) {
    const second = rng.chance(0.4) ? pickTroop(rng, troops, first) : null;
    const pair = [enlist(first), second ? enlist(second) : safe()];
    return rng.chance(0.5) ? pair : pair.reverse();
  }

  const gamble = rng.weighted([
    { make: trap, weight: 4 },
    { make: mul, weight: 1.6 },
    { make: rate, weight: 3 },
    // Once a gun has evolved, weapon gates would only take it away.
    { make: gun, weight: weapon.evolved ? 0 : 3 },
  ]).make();
  const steady = rng.chance(0.78) ? safe() : rate();
  return rng.chance(0.5) ? [steady, gamble] : [gamble, steady];
}
