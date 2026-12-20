import { runStars } from '../sim/world.js';
import { UPGRADES } from '../sim/upgrades.js';
import { TROOP_IDS, troopName } from '../sim/troops.js';
import { weaponName } from '../sim/weapons.js';
import { ICONS } from './icons.js';
import { formatNumber } from './hud.js';

const $ = (id) => document.getElementById(id);
const TAUNTS = {
  slam: 'The big red lane was a hint.',
  orb: 'Dodge the glowy things. All of them.',
  tnt: 'That barrel said exactly what it was.',
  runner: 'The orange ones are fast. Now you know.',
  brute: 'Shoot the large angry one first.',
};
// For the ends that teach nothing.
const ADVICE = [
  '99% of players cannot pass this level.',
  'The ad player loses on purpose. You?',
  'In the ad, they pick the red gate too.',
  'We balanced this. It was not the balance.',
  'An ad just stole this footage.',
];
const ADS = [
  ['YOUR AD HERE', 'Nobody bought this slot.\nEnjoy the blob.'],
  ['PULL THE PIN!', 'There is no pin.\nThere was never a pin.'],
  ['ONLY 1% CAN PASS', 'Pass what?\nThe ad never says.'],
  ['REAL GAMEPLAY', 'This blob is in the game.\nOther ads cannot say that.'],
  ['INSTALL NOW!', 'It is a web page.\nYou already did it.'],
  ['LVL 1 → LVL 99', 'Same blob.\nWe gave it a bigger number.'],
];
// Goes by the run, so the same run always tells the same joke.
const pickFor = (w, list) => list[w.run.kills % list.length];

const node = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function createScreens({ audio, onPick }) {
  let countTimer = 0;

  return {
    show(name) { document.body.dataset.screen = name; },
    get current() { return document.body.dataset.screen; },

    title(save) {
      $('titleBest').hidden = !save.best;
      $('titleBest').textContent = `BEST ${formatNumber(save.best)}  ·  WAVE ${save.bestWave}`;
    },

    draft(w) {
      $('draftTitle').textContent = w.draft.some((c) => c.id === 'evolve') ? 'EVOLUTION!' : 'LEVEL UP!';
      $('cards').replaceChildren(...w.draft.map((card, i) => {
        const b = node('button', 'card');
        b.type = 'button';
        b.dataset.rarity = card.rarity;
        b.dataset.card = card.id;
        if (card.troop) b.dataset.troop = card.troop;
        const art = node('span', 'art');
        art.innerHTML = ICONS[card.icon]; // constant markup from icons.js
        const body = node('span');
        body.append(node('strong', '', card.name), node('span', 'fxt', card.text));
        if (card.hint) body.append(node('span', 'hint', card.hint));
        if (card.max > 1) {
          const pips = node('span', 'pips');
          for (let k = 1; k <= card.max; k++) pips.append(node('i', k < card.level ? 'on' : k === card.level ? 'new' : ''));
          body.append(pips);
        }
        b.append(art, body);
        b.addEventListener('click', () => onPick(i));
        return b;
      }));
      $('rerollBtn').disabled = w.rerolls <= 0;
      $('rerollBtn').textContent = w.rerolls > 0 ? 'REROLL' : 'NO REROLLS LEFT';
    },
    markPicked(index) {
      [...$('cards').children].forEach((c, i) => c.classList.add(i === index ? 'picked' : 'lost'));
    },
    moveFocus(dir) {
      const cards = [...$('cards').children];
      const at = cards.indexOf(document.activeElement);
      cards[at < 0 ? (dir > 0 ? 0 : cards.length - 1) : (at + dir + cards.length) % cards.length].focus();
    },

    pause(w, settings) {
      const gun = node('span', 'gun', `${weaponName(w.player.weapon)}${w.player.weapon.evolved ? '' : ` LV ${w.player.weapon.level}`}`);
      const ups = Object.entries(w.player.upgrades).map(([id, n]) => node('span', '', `${UPGRADES[id].name}${n > 1 ? ` ×${n}` : ''}`));
      const { troops } = w.player;
      const crew = TROOP_IDS.filter((id) => troops[id]).map((id) => node('span', 'crew', `${troops[id]} ${troopName(id, troops[id])}`));
      $('build').replaceChildren(gun, ...crew, ...ups);
      this.settings(settings);
    },
    settings(settings) {
      for (const t of document.querySelectorAll('[data-setting]')) t.setAttribute('aria-checked', String(settings[t.dataset.setting]));
      $('muteBtn').innerHTML = settings.sound ? ICONS.sound : ICONS.muted;
      $('muteBtn').setAttribute('aria-label', settings.sound ? 'Mute sound' : 'Unmute sound');
      $('pauseBtn').innerHTML = ICONS.pause;
    },

    over(w, { isBest }) {
      const stars = runStars(w);
      $('taunt').textContent = TAUNTS[w.cause] ?? pickFor(w, ADVICE);
      $('newBest').hidden = true;
      $('reviveBtn').hidden = w.revives <= 0;
      $('stars').setAttribute('aria-label', `${stars} of 3 stars`);
      $('stars').innerHTML = ICONS.star.repeat(3);
      const mins = Math.floor(w.time / 60);
      const rows = [
        ['WAVE', w.wave],
        ['KILLS', formatNumber(w.run.kills)],
        ['BEST COMBO', `×${w.run.bestCombo}`],
        ['BIGGEST SQUAD', w.run.peakSquad],
        ['TIME', `${mins}:${String(Math.floor(w.time % 60)).padStart(2, '0')}`],
      ];
      $('stats').replaceChildren(...rows.map(([k, v]) => {
        const d = node('div');
        d.append(node('dt', '', k), node('dd', '', v));
        return d;
      }));
      // Count the score up, stamping a star at each third.
      cancelAnimationFrame(countTimer);
      const start = performance.now();
      let lit = 0;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 1100);
        $('finalScore').textContent = formatNumber(w.score * (1 - (1 - t) ** 3));
        if (t < 1) audio.count(t);
        while (lit < stars && t >= (lit + 1) / 3) {
          $('stars').children[lit].classList.add('on');
          audio.star(lit++);
        }
        if (t < 1) countTimer = requestAnimationFrame(tick);
        else $('newBest').hidden = !isBest;
      };
      countTimer = requestAnimationFrame(tick);
    },
    stopCounting() { cancelAnimationFrame(countTimer); },

    // The close button does what close buttons in ads do.
    dodge() {
      $('adBar').classList.toggle('dodged');
      $('adTag').textContent = 'NICE TRY';
    },

    ad(w, seconds, done) {
      let left = seconds;
      [$('adHead').textContent, $('adCopy').textContent] = pickFor(w, ADS);
      $('adTag').textContent = 'PRETEND AD';
      $('adBar').classList.remove('dodged');
      $('adCount').textContent = left;
      const timer = setInterval(() => {
        left -= 1;
        $('adCount').textContent = Math.max(left, 0);
        if (left > 0) return;
        clearInterval(timer);
        done();
      }, 800);
    },
  };
}
