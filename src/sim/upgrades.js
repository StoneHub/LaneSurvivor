import { WEAPONS, MAX_WEAPON_LEVEL, canEvolve, weaponName } from './weapons.js';
import { COMBO } from './config.js';
import { TROOPS, noTroops, pickTroop, troopName } from './troops.js';

export const RARITY = {
  common: { weight: 10 },
  rare: { weight: 5 },
  epic: { weight: 2.4 },
  legendary: { weight: 0 }, // evolutions only, and those are guaranteed
};

export const UPGRADES = {
  damage: { name: 'HOT LEAD', text: '+25% damage', icon: 'flame', rarity: 'common', max: 6 },
  trigger: { name: 'TRIGGER HAPPY', text: '+18% fire rate', icon: 'bolt', rarity: 'common', max: 5 },
  recruits: { name: 'FRESH TROOPERS', text: '', icon: 'squad', rarity: 'common', max: Infinity },
  magnet: { name: 'GEM MAGNET', text: '+45% pickup range, +12% XP', icon: 'magnet', rarity: 'common', max: 4 },
  hacker: { name: 'GATE HACKER', text: 'Gates charge 40% faster', icon: 'gate', rarity: 'common', max: 4 },
  crit: { name: 'CRIT GOGGLES', text: '+12% chance of ×2.5 hits', icon: 'crit', rarity: 'rare', max: 4 },
  pierce: { name: 'SHISH KEBAB', text: 'Shots pierce +1 enemy', icon: 'pierce', rarity: 'rare', max: 3 },
  boom: { name: 'BOOM JUICE', text: '+14% chance kills explode', icon: 'boom', rarity: 'rare', max: 4 },
  twin: { name: 'TWIN VOLLEY', text: '+1 projectile', icon: 'twin', rarity: 'rare', max: 3 },
  medic: { name: 'CLONE VAT', text: 'Regrow squad over time', icon: 'medic', rarity: 'rare', max: 3 },
  shield: { name: 'BUBBLE WRAP', text: 'Shield blocks one hit', icon: 'shield', rarity: 'epic', max: 3 },
  drone: { name: 'DRONE BUDDY', text: '+1 auto-aim drone', icon: 'drone', rarity: 'epic', max: 3 },
  combo: { name: 'COMBO FIEND', text: 'Longer combos, +damage per tier', icon: 'combo', rarity: 'epic', max: 3 },
};

export const recruitsFor = (wave) => 5 + wave * 2;

export function deriveStats(upgrades) {
  const lvl = (id) => upgrades[id] ?? 0;
  return {
    damage: 1 + 0.25 * lvl('damage'),
    fireRate: 1 + 0.18 * lvl('trigger'),
    magnet: 95 * (1 + 0.45 * lvl('magnet')),
    xp: 1 + 0.12 * lvl('magnet'),
    gateCharge: 1 + 0.4 * lvl('hacker'),
    critChance: 0.05 + 0.12 * lvl('crit'),
    critMul: 2.5,
    pierce: lvl('pierce'),
    boomChance: 0.14 * lvl('boom'),
    extraShots: lvl('twin'),
    regenEvery: lvl('medic') ? 5 / lvl('medic') : 0,
    shieldEvery: lvl('shield') ? 15 - 3.5 * lvl('shield') : 0,
    drones: lvl('drone'),
    comboWindow: COMBO.window + 0.7 * lvl('combo'),
    comboDamage: 0.06 * lvl('combo'),
  };
}

export function troopCard(id, troops) {
  const t = TROOPS[id];
  return {
    id: `troop:${id}`, troop: id, name: `+${t.pack} ${troopName(id, t.pack)}`, icon: id, rarity: t.rarity,
    level: 0, max: 0, text: t.text, hint: troops[id] ? `${troops[id]} in the squad` : `♪ Plays ${t.plays}`,
  };
}

// Three different cards. An available evolution always takes the first slot,
// and one slot always recruits a specialist while there is room for one.
export function draftCards(rng, { upgrades, weapon, wave, troops = noTroops() }) {
  const pool = Object.entries(UPGRADES)
    .filter(([id, u]) => (upgrades[id] ?? 0) < u.max)
    .map(([id, u]) => {
      const level = (upgrades[id] ?? 0) + 1;
      return {
        id, name: u.name, icon: u.icon, rarity: u.rarity,
        level: Number.isFinite(u.max) ? level : 0,
        max: Number.isFinite(u.max) ? u.max : 0,
        text: id === 'recruits' ? `+${recruitsFor(wave)} squad right now` : u.text,
        hint: evolutionHint(id, weapon, upgrades),
        weight: RARITY[u.rarity].weight * (evolutionHint(id, weapon, upgrades) ? 1.8 : 1),
      };
    });
  if (!weapon.evolved && weapon.level < MAX_WEAPON_LEVEL) {
    pool.push({
      id: 'tuneup', name: 'TUNE-UP', icon: weapon.id, rarity: 'rare',
      level: weapon.level + 1, max: MAX_WEAPON_LEVEL,
      text: `${weaponName(weapon)} level ${weapon.level + 1}`, hint: '', weight: 8,
    });
  }

  const cards = [];
  if (canEvolve(weapon, upgrades)) {
    cards.push({
      id: 'evolve', name: WEAPONS[weapon.id].evolved.name, icon: weapon.id, rarity: 'legendary',
      level: 0, max: 0, text: 'WEAPON EVOLUTION', hint: '',
    });
  }
  const troop = pickTroop(rng, troops);
  const slots = troop ? 2 : 3;
  while (cards.length < slots && pool.length) {
    const card = rng.weighted(pool);
    pool.splice(pool.indexOf(card), 1);
    const { weight, ...rest } = card;
    cards.push(rest);
  }
  if (troop) cards.push(troopCard(troop, troops));
  return cards;
}

// Tells the player which passive unlocks the evolution of the gun they hold.
function evolutionHint(id, weapon, upgrades) {
  const evo = WEAPONS[weapon.id].evolved;
  if (weapon.evolved || evo.needs !== id || (upgrades[id] ?? 0) > 0) return '';
  return `Unlocks ${evo.name}`;
}
