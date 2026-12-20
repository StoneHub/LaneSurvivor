// `power` scales PLAYER.baseDps so each gun's total output is tuned in one place.
export const MAX_WEAPON_LEVEL = 4;

export const WEAPONS = {
  blaster: {
    name: 'PEW BLASTER', gate: 'BLASTER', interval: 0.12, power: 1,
    count: (lvl) => 1 + Math.ceil(lvl / 2), gap: 17, fan: 0, pierce: 0, radius: 7,
    evolved: { name: 'BRRRT CANNON', needs: 'trigger', power: 1.9, count: 3, pierce: 1, interval: 0.075 },
  },
  spread: {
    name: 'SPREAD SHOT', gate: 'SPREAD SHOT', interval: 0.26, power: 1.35,
    count: (lvl) => 3 + lvl, gap: 5, fan: 0.17, pierce: 0, radius: 7,
    evolved: { name: 'WALL OF NOPE', needs: 'twin', power: 2, count: 5, pierce: 1, interval: 0.22 },
  },
  laser: {
    name: 'LASER BEAM', gate: 'LASER BEAM', interval: 1 / 15, power: 0.8,
    beam: true, width: (lvl) => 24 + lvl * 7, targets: (lvl) => 3 + lvl,
    evolved: { name: 'DEATH RAINBOW', needs: 'crit', power: 1.6, width: 2.3, targets: 14, interval: 1 / 15 },
  },
  rocket: {
    name: 'ROCKETS', gate: 'ROCKETS', interval: 0.62, power: 0.85,
    count: (lvl) => 1 + Math.floor(lvl / 2), gap: 34, fan: 0.05, pierce: 0, radius: 11,
    splash: (lvl) => 62 + lvl * 9, speed: 900,
    evolved: { name: 'PARTY NUKES', needs: 'boom', power: 1.7, count: 2, pierce: 0, splash: 1.6, interval: 0.5 },
  },
};

export const weaponName = (w) => (w.evolved ? WEAPONS[w.id].evolved.name : WEAPONS[w.id].name);

// Everything the world needs to fire one volley, before player multipliers.
export function weaponProfile(weapon, extraShots = 0) {
  const def = WEAPONS[weapon.id];
  const evo = weapon.evolved ? def.evolved : null;
  const levelMul = 1 + 0.27 * (weapon.level - 1);
  const profile = {
    id: weapon.id,
    evolved: !!evo,
    beam: !!def.beam,
    interval: evo ? evo.interval : def.interval,
    power: (evo ? evo.power : def.power) * levelMul,
  };
  if (def.beam) {
    profile.width = def.width(weapon.level) * (evo ? evo.width : 1) + extraShots * 8;
    profile.targets = (evo ? evo.targets : def.targets(weapon.level)) + extraShots;
    profile.power *= 1 + extraShots * 0.12;
    return profile;
  }
  const baseCount = def.count(weapon.level) + (evo ? evo.count : 0);
  profile.count = baseCount + extraShots;
  // Extra projectiles add damage, at less than full value each.
  profile.power *= 1 + (extraShots / baseCount) * 0.5;
  profile.gap = def.gap;
  profile.fan = def.fan;
  profile.pierce = evo ? evo.pierce : def.pierce;
  profile.radius = def.radius;
  profile.speed = def.speed ?? null;
  profile.splash = def.splash ? def.splash(weapon.level) * (evo?.splash ?? 1) : 0;
  return profile;
}

export function canEvolve(weapon, upgrades) {
  return (
    !weapon.evolved &&
    weapon.level >= MAX_WEAPON_LEVEL &&
    (upgrades[WEAPONS[weapon.id].evolved.needs] ?? 0) > 0
  );
}
