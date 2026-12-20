import { PLAYER, clamp, enemyHpScale } from './config.js';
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
//   pickup  "OVERDRIVE"       instant pickup reward, used inside side vaults

export const RATE_BUFF_SECONDS = 9;

const PICKUP_LABELS = {
  overdrive: { big: '×2', small: 'OVERDRIVE' },
  magnet: { big: 'MAGNET', small: 'VACUUM' },
  nuke: { big: 'NUKE', small: 'CLEAR ALL' },
  recruits: { big: 'SQUAD', small: 'RECRUITS' },
};

export function createGate(spec) {
  return { charge: 0, ...spec };
}

const tenths = (v) => Math.round(v * 10) / 10;

export function gateValue(gate) {
  if (gate.kind === 'pickup') return 1;
  if (gate.kind === 'weapon') return gate.charge >= gate.lock ? 1 : 0;
  const raw = gate.start + gate.charge * gate.perSecond;
  return gate.kind === 'add' || gate.kind === 'recruit'
    ? Math.min(gate.max, Math.floor(raw + 1e-9))
    : Math.min(gate.max, Math.floor(raw * 10 + 1e-6) / 10);
}

export function isBlue(gate) {
  const v = gateValue(gate);
  if (gate.kind === 'pickup') return true;
  if (gate.kind === 'add' || gate.kind === 'recruit') return v > 0;
  if (gate.kind === 'weapon') return v === 1;
  return v >= 1;
}

export function isMaxed(gate) {
  if (gate.kind === 'pickup') return true;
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
  if (gate.kind === 'pickup') return PICKUP_LABELS[gate.pickup];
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

// An armored side-lane vault: a chunky red HP pedestal topped with a juicy
// powerup gate. Sits outside the enemy lane so you choose whether to spend
// fire chewing through it while the horde closes in.
export function rollSideVault(rng, { wave, weapon, squad = 10, troops = noTroops(), tier = 0 }) {
  const armor = Math.max(60, Math.round((62 + tier * 48) * enemyHpScale(wave) * (1 + 0.16 * (wave - 1))));
  const squadBonus = Math.round((5 + wave * 1.6 + tier * 4) * rng.range(0.92, 1.12));
  const troop = pickTroop(rng, troops);

  const bigSquad = () => ({
    gate: createGate({ kind: 'add', start: squadBonus, perSecond: 0, max: squadBonus }),
    gold: tier >= 1 || squadBonus >= 16,
  });
  const boost = () => {
    const val = tenths(Math.min(2.3, 1.6 + tier * 0.2 + wave * 0.04));
    return { gate: createGate({ kind: 'rate', start: val, perSecond: 0, max: val }), gold: true };
  };
  const enlistVault = () => {
    const count = Math.max(1, Math.min(TROOPS[troop].pack, tier >= 1 ? TROOPS[troop].pack : Math.ceil(TROOPS[troop].pack * 0.6)));
    return { gate: createGate({ kind: 'recruit', troop, start: count, perSecond: 0, max: count }), gold: true };
  };
  const multiply = () => {
    const cap = mulCap(squad);
    const val = tenths(Math.min(cap, Math.max(1.1, 1.15 + tier * 0.08)));
    return { gate: createGate({ kind: 'mul', start: val, perSecond: 0, max: val }), gold: true };
  };
  const gun = () => ({
    gate: createGate({
      kind: 'weapon',
      weapon: rng.pick(Object.keys(WEAPONS).filter((id) => id !== 'blaster' || weapon.id === 'blaster')),
      lock: 0,
    }),
    gold: true,
  });
  const pickup = () => ({
    gate: createGate({ kind: 'pickup', pickup: rng.pick(['overdrive', 'nuke', 'magnet']) }),
    gold: true,
  });

  const rolled = rng.weighted([
    { make: bigSquad, weight: 4.2 },
    { make: boost, weight: 2.6 },
    { make: enlistVault, weight: troop ? 2.0 : 0 },
    { make: multiply, weight: wave >= 4 || tier >= 2 ? 0.9 : 0 },
    { make: gun, weight: weapon.evolved ? 0 : 1.5 },
    { make: pickup, weight: wave >= 2 ? 1.8 : 0 },
  ]).make();

  return { armor, ...rolled };
}

// A ridiculous stacked conveyor of rapid-fire +1/+2 gates down one outer lane.
// Each gate starts blue and pops higher under a quick burst of fire; longer
// waves cap the train with a gold finisher gate.
export function rollChainGates(rng, { wave, count, squad = 10, troops = noTroops() }) {
  const start = 1;
  const max = wave >= 5 ? 2 : 1;
  const perSecond = 2.0;
  const items = [];
  for (let i = 0; i < count; i++) {
    const isFinisher = wave >= 3 && i === count - 1;
    if (isFinisher) {
      const troop = pickTroop(rng, troops);
      const bonus = Math.round(4 + wave * 0.9);
      const finish = rng.weighted([
        { make: () => createGate({ kind: 'add', start: bonus, perSecond: 0, max: bonus }), weight: 4 },
        { make: () => createGate({ kind: 'rate', start: 1.7, perSecond: 0, max: 1.7 }), weight: 2.6 },
        { make: () => createGate({ kind: 'recruit', troop, start: Math.max(1, Math.ceil(TROOPS[troop].pack * 0.6)), perSecond: 0, max: Math.max(1, Math.ceil(TROOPS[troop].pack * 0.6)) }), weight: troop ? 1.8 : 0 },
        { make: () => createGate({ kind: 'mul', start: Math.min(mulCap(squad), 1.2), perSecond: 0, max: Math.min(mulCap(squad), 1.2) }), weight: 0.8 },
      ]).make();
      items.push({ gate: finish, gold: true });
    } else {
      items.push({ gate: createGate({ kind: 'add', start, perSecond, max }), gold: false });
    }
  }
  return items;
}
