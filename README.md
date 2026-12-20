# Lane Survivor

The game from those mobile ads, except it exists. Slide your squad between lanes, shoot the **red** gates until they turn **blue**, and walk a small army into a wall of angry blobs.

<p>
  <img src="docs/media/gate-flip.gif" width="260" alt="The squad shoots a red -8 gate until it becomes a blue +15 gate, then walks through it" />
  <img src="docs/media/boss-kill.gif" width="260" alt="The squad beats the Mega Blob boss" />
</p>

No build step, no runtime dependencies, no network calls after load. Plain ES modules and one `<canvas>`.

## Play

```bash
npm start
```

This prints one address for this computer and one for a phone on the same Wi-Fi. Any static file server works too, for example `python3 -m http.server`. Opening `index.html` straight from disk does not work, because browsers block modules on `file://`.

| | Desktop | Phone |
|---|---|---|
| Slide | `←` `→` or `A` `D`: tap for one lane, hold to keep going. Mouse drag also works. | Drag anywhere, or flick for one lane |
| Pick a card | `1` `2` `3`, or arrows and `Enter` | Tap |
| Reroll | `R` | Tap |
| Pause, mute | `Esc` or `P`, `M` | Buttons, top right |
| Retry | `Space`, `Enter` or `R` | Tap |

Firing is automatic.

## How it works

- **The squad is your health and your firepower.** Every bite costs soldiers. Zero soldiers ends the run.
- **Gates come in pairs.** Your shots raise a gate's value, but a gate soaks up fire until it is maxed, so you choose between feeding the gate and thinning the horde behind it.
- **Guns**: blaster, spread shot, laser beam, rockets. Take a gun to level 4, own its matching card, and the next draft offers its evolution.
- **Bosses** arrive on waves 2, 4 and 5 of every five. Red lanes are about to hurt.
- **Crates** hold a magnet, nuke, overdrive or recruits. **Barrels** explode, ideally near someone else.
- **Combos** multiply score up to 10×.

## Code

| Path | What it holds |
|---|---|
| `src/sim/` | All the rules, as plain data and functions. No DOM, no clock, no `Math.random`. |
| `src/render/` | Camera, baked sprites, particles, text. Reads the world, never changes it. |
| `src/audio/` | Synthesised effects and music. |
| `src/ui/` | Input, HUD, screens, saved settings. |
| `src/app.js` | Connects them: the frame loop, hitstop, slow motion, screen flow. |

The sim advances in fixed 1/120 s steps from a seeded random generator, so a seed and a list of inputs always replay the same run. Balance numbers live in `src/sim/config.js`, `weapons.js`, `upgrades.js`, `gates.js` and `waves.js`.

## Check a change

```bash
npm test              # rules, determinism and balance, no browser
npm run balance       # how far idle, casual, decent and sharp bots get
```

These need `npm install` and, the first time, `npx playwright install chromium`:

```bash
npm run smoke         # plays the real page with real key and touch events
npm run perf          # frame pacing with 110+ enemies on screen
npm run capture       # regenerates docs/media (GIFs need ffmpeg)
```

Add `?seed=7` to the address to fix a run and `?bot=1` to watch the bot play it.

## More

- [DEPLOYMENT.md](DEPLOYMENT.md): Firebase Hosting. A push to `main` goes live.
- [ux-concepts/mon-47-reboot](ux-concepts/mon-47-reboot): the concept art this version was built toward.
- [docs/legacy](docs/legacy): the original October 2025 single-file prototype, kept for old times' sake.

MIT licensed. The font is [Lilita One](assets/fonts/LILITA-ONE-OFL.txt), under the SIL Open Font License.
