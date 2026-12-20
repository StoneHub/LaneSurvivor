import { PLAYER, clamp } from './config.js';

// Specialists stand inside the squad: 20 squad with 3 guards is 17 troopers and
// 3 guards. Troopers die first, so a specialist is worth protecting numbers for.
//   pack  how many join from one card or a maxed gate
//   plays what the class adds to the soundtrack, see audio/score.js
//   cap   how many can serve at once; extra recruits join as troopers
//   dps   share of the squad's base firepower each one adds; it also grows
//         with the level of the gun, so a late recruit still matters
export const TROOPS = {
  guard: { name: 'GUARD', plural: 'GUARDS', text: 'Riot shields soak up bites', plays: 'the big drums', rarity: 'common', weight: 4, pack: 3, cap: 12, block: 2 },
  medic: { name: 'MEDIC', plural: 'MEDICS', text: 'Grow new troopers in a vat', plays: 'electric piano', rarity: 'common', weight: 3, pack: 2, cap: 6 },
  sniper: { name: 'SNIPER', plural: 'SNIPERS', text: 'Deletes the biggest enemy', plays: 'funky clav', rarity: 'rare', weight: 3, pack: 2, cap: 8, dps: 0.26, every: 1.4 },
  grenadier: { name: 'GRENADIER', plural: 'GRENADIERS', text: 'Lobs bombs over gates', plays: 'the brass', rarity: 'rare', weight: 3, pack: 2, cap: 8, dps: 0.2, every: 1.7, splash: 78 },
  sax: { name: 'SAX MAN', plural: 'SAX MEN', text: 'Faster fire, longer combos', plays: 'sax, obviously', rarity: 'rare', weight: 2, pack: 1, cap: 4 },
  mech: { name: 'MECH', plural: 'MECHS', text: 'Stompy robot with two miniguns', plays: 'the synth engine', rarity: 'epic', weight: 1.1, pack: 1, cap: 2, dps: 0.95, every: 0.13 },
};
export const TROOP_IDS = Object.keys(TROOPS);

// Who is lost first once the troopers are gone.
const LOSS_ORDER = ['medic', 'grenadier', 'sniper', 'sax', 'guard', 'mech'];

export const noTroops = () => Object.fromEntries(TROOP_IDS.map((id) => [id, 0]));
export const specialists = (troops) => TROOP_IDS.reduce((n, id) => n + troops[id], 0);
export const troopName = (id, n) => (n === 1 ? TROOPS[id].name : TROOPS[id].plural);
export const hasRoom = (troops, id) => (troops[id] ?? 0) < TROOPS[id].cap;

// The only way head count changes. Keeps the specialists within the squad.
export function setSquad(p, n) {
  p.squad = clamp(Math.round(n), 0, PLAYER.maxSquad);
  for (const id of LOSS_ORDER) {
    const over = specialists(p.troops) - p.squad;
    if (over <= 0) return;
    p.troops[id] -= Math.min(p.troops[id], over);
  }
}

export function enlist(p, id, n) {
  const joined = Math.min(n, TROOPS[id].cap - p.troops[id]);
  p.troops[id] += joined;
  setSquad(p, p.squad + n);
  return joined;
}

export function troopStats({ troops, squad }) {
  return {
    fireRate: 1 + 0.7 * (1 - 0.7 ** troops.sax),
    comboWindow: 0.25 * troops.sax,
    healEvery: troops.medic ? 7.5 / troops.medic ** 0.7 : 0,
    healAmount: 1 + Math.floor(Math.sqrt(squad) / 6),
    // Bites grow with the squad, so shields have to as well.
    blockMax: troops.guard * (TROOPS.guard.block + squad * 0.018),
  };
}

export function pickTroop(rng, troops, except) {
  const open = TROOP_IDS.filter((id) => id !== except && hasRoom(troops, id)).map((id) => ({ id, weight: TROOPS[id].weight }));
  return open.length ? rng.weighted(open).id : null;
}
