import { COMBO, comboMultiplier, comboTier } from '../sim/config.js';
import { weaponName, MAX_WEAPON_LEVEL } from '../sim/weapons.js';
import { findBoss } from '../sim/world.js';
import { TROOPS, TROOP_IDS, troopName } from '../sim/troops.js';
import { ICONS } from './icons.js';

const $ = (id) => document.getElementById(id);
export const formatNumber = (n) => Math.floor(n).toLocaleString('en-US');
const BOSS_NAMES = { mini: 'BIG BLOB', mega: 'MEGA BLOB' };

export function createHud() {
  const el = Object.fromEntries(
    ['xpFill', 'level', 'wave', 'score', 'boss', 'bossName', 'bossFill', 'bossLag', 'combo', 'comboCount', 'comboMult', 'comboTime', 'banner', 'weapon', 'buff', 'roster'].map((id) => [id, $(id)]),
  );
  // Only touch the DOM when a value changed. Layout work is the enemy of 60 FPS.
  let cache = {};
  const put = (key, value, write) => {
    if (cache[key] === value) return;
    cache[key] = value;
    write(value);
  };
  let shownScore = 0;
  let met = new Set(); // classes already explained this run

  function banner(textContent, cls = '') {
    // Combo shouts never talk over a wave or boss banner.
    if (cls.includes('small') && el.banner.querySelector('div:not(.small)')) return;
    const div = document.createElement('div');
    div.className = cls;
    div.textContent = textContent;
    el.banner.replaceChildren(div);
    div.addEventListener('animationend', () => div.remove(), { once: true });
  }

  return {
    banner,
    reset() {
      cache = {};
      shownScore = 0;
      met = new Set();
      el.banner.replaceChildren();
    },
    update(w, dt) {
      shownScore += (w.score - shownScore) * Math.min(1, dt * 14);
      if (w.score - shownScore < 1) shownScore = w.score;
      put('score', Math.floor(shownScore), (v) => { el.score.textContent = formatNumber(v); });
      put('xp', Math.round((w.xp / w.xpNeed) * 200) / 200, (v) => { el.xpFill.style.transform = `scaleX(${Math.min(1, v)})`; });
      put('level', w.level, (v) => { el.level.textContent = `LV ${v}`; });
      put('wave', w.wave, (v) => { el.wave.textContent = `WAVE ${v}`; });

      const boss = findBoss(w);
      put('boss', boss?.type ?? '', (v) => { el.boss.hidden = !v; if (v) el.bossName.textContent = BOSS_NAMES[v]; });
      if (boss) {
        put('bossHp', Math.round(Math.max(0, boss.hp / boss.maxHp) * 300) / 300, (v) => {
          el.bossFill.style.transform = el.bossLag.style.transform = `scaleX(${v})`;
        });
      }

      const show = w.combo >= 5;
      put('comboOn', show, (v) => { el.combo.hidden = !v; });
      if (show) {
        put('combo', w.combo, (v) => {
          el.comboCount.textContent = `×${v}`;
          el.combo.dataset.tier = Math.max(0, comboTier(v));
          el.comboCount.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 110);
        });
        put('comboMult', comboMultiplier(w.combo), (v) => { el.comboMult.textContent = v > 1 ? `${v}× SCORE` : 'COMBO'; });
        put('comboTime', Math.round((w.comboT / w.stats.comboWindow) * 32) / 32, (v) => { el.comboTime.style.transform = `scaleX(${v})`; });
      }

      const p = w.player;
      put('weapon', `${p.weapon.id}${p.weapon.level}${p.weapon.evolved}`, () => {
        el.weapon.className = `chip${p.weapon.evolved ? ' evolved' : ''}`;
        el.weapon.textContent = weaponName(p.weapon);
        if (!p.weapon.evolved) {
          const pips = document.createElement('em');
          pips.textContent = '▮'.repeat(p.weapon.level) + '▯'.repeat(MAX_WEAPON_LEVEL - p.weapon.level);
          el.weapon.append(pips);
        }
      });
      put('roster', TROOP_IDS.map((id) => p.troops[id]).join(), () => {
        el.roster.replaceChildren(...TROOP_IDS.filter((id) => p.troops[id]).map((id) => {
          const chip = document.createElement('span');
          chip.dataset.troop = id;
          chip.setAttribute('aria-label', `${p.troops[id]} ${troopName(id, p.troops[id])}`);
          chip.innerHTML = ICONS[id]; // constant markup from icons.js
          chip.append(String(p.troops[id]));
          return chip;
        }));
      });
      put('buff', p.rateT > 0 && p.rateMul !== 1 ? `×${p.rateMul} FIRE RATE ${Math.ceil(p.rateT)}s` : '', (v) => {
        el.buff.hidden = !v;
        el.buff.textContent = v;
        el.buff.classList.toggle('bad', p.rateMul < 1);
      });
    },
    handle(e) {
      if (e.type === 'wave') banner(`WAVE ${e.wave}`);
      else if (e.type === 'bossSpawn') banner(`${BOSS_NAMES[e.boss]}!`, 'warn');
      else if (e.type === 'bossDie') banner('BOSS POPPED!', 'gold');
      else if (e.type === 'comboTier') banner(COMBO.tiers[e.tier].name, 'small gold');
      else if (e.type === 'evolve') banner('EVOLVED!', 'gold');
      else if (e.type === 'recruit' && !met.has(e.troop)) {
        met.add(e.troop);
        banner(TROOPS[e.troop].text.toUpperCase(), 'small blue tip');
      } else if (e.type === 'revive') banner('SPONSORED BY NOBODY!', 'small blue');
    },
  };
}
