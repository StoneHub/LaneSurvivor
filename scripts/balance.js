// Plays many seeded runs headlessly and prints how far each player type gets.
//   npm run balance [runs]
import { createWorld, stepWorld, chooseCard, drainEvents } from '../src/sim/world.js';
import { createPilot, botPick } from '../src/sim/bot.js';
import { STEP } from '../src/sim/config.js';

const runs = Number(process.argv[2] ?? 30);
const MAX_SECONDS = 900;

// `react` is how often the player re-decides, in seconds. Idle never moves.
const PLAYERS = {
  idle: { react: Infinity, pick: () => 0 },
  casual: { react: 0.55, pick: (w) => w.time * 1000 % 3 | 0 },
  decent: { react: 0.22, pick: botPick },
  sharp: { react: 0.06, pick: botPick },
};

for (const [name, player] of Object.entries(PLAYERS)) {
  const out = [];
  for (let seed = 1; seed <= runs; seed++) {
    const w = createWorld({ seed });
    const pilot = player.react === Infinity ? () => 0 : createPilot(player.react);
    const causes = {};
    while (w.phase !== 'over' && w.time < MAX_SECONDS) {
      if (w.phase === 'draft') chooseCard(w, Math.min(w.draft.length - 1, player.pick(w)));
      stepWorld(w, STEP, { targetX: pilot(w) });
      for (const e of drainEvents(w)) if (e.type === 'hurt') causes[e.cause] = (causes[e.cause] ?? 0) + e.lost;
    }
    out.push({ time: w.time, wave: w.wave, level: w.level, squad: w.run.peakSquad, kills: w.run.kills, combo: w.run.bestCombo, evo: w.player.weapon.evolved, causes });
  }
  const q = (key, p) => out.map((r) => r[key]).sort((a, b) => a - b)[Math.floor((out.length - 1) * p)];
  const causes = {};
  for (const r of out) for (const [k, v] of Object.entries(r.causes)) causes[k] = (causes[k] ?? 0) + v;
  console.log(
    `${name.padEnd(7)} time p10/50/90 ${[0.1, 0.5, 0.9].map((p) => Math.round(q('time', p))).join('/')}s`,
    `wave ${[0.1, 0.5, 0.9].map((p) => q('wave', p)).join('/')}`,
    `level ${q('level', 0.5)} peakSquad ${q('squad', 0.5)} kills ${q('kills', 0.5)} combo ${q('combo', 0.5)}`,
    `evolved ${out.filter((r) => r.evo).length}/${runs}`,
  );
  console.log('        lost to', Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
}
