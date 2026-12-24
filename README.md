# Lane Survivor

The game you see in the ads, except it's real and it's balanced. Nobody asked for the sax player. Slide your squad between lanes, shoot the **red** gates until they turn **blue**, and walk a small army into a wall of angry blobs.

**[Play it at lane-survivor.monroes.space](https://lane-survivor.monroes.space)**

<p>
  <img src="docs/media/recruit.gif" width="240" alt="The squad shoots a red recruit gate until a mech signs up" />
  <img src="docs/media/city-losing.gif" width="240" alt="Losing: a kaiju eats a tower, an octopus hugs another and UFOs steal a cow and a taxi" />
  <img src="docs/media/city-winning.gif" width="240" alt="Winning: a giant robot punches the kaiju into the sky under a shield dome" />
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
- **Side-lane gauntlets and armored vaults** flank incoming enemy corridors: slide out to ride a stacked `+1` conveyor chain or chew through a red HP pedestal for a big powerup while the horde marches closer.
- **Recruit specialists** at the gates with people standing on them, from level-up cards and from recruit crates. They stand inside the squad and fall last.

  | Class | Job | In the band |
  |---|---|---|
  | Guard | Riot shield soaks up bites, then recovers | The big drums |
  | Medic | Grows new troopers | Electric piano |
  | Sniper | Heavy shots at the toughest enemy | Funky clav |
  | Grenadier | Lobs bombs over gates and hordes | Brass |
  | Sax man | Faster fire, longer combos | The tune. Two play harmony. |
  | Mech | Two miniguns that aim for themselves. Two at most. | The synth engine |

- **The city behind the road shows how you are doing.** Losing, the monsters eat it. Winning, people rebuild it with turrets, a shield dome and giant robots. It is only a show: it never changes the rules.
- **Your squad is the band.** A run opens on kick, hats, bass and a soft chord. Every class you recruit plays itself in, and its part stops when you lose the last one. A bigger crowd fills out the groove, a boss speeds it up, and aliens play the theremin when you are losing.
- **Guns**: blaster, spread shot, laser beam, rockets. Take a gun to level 4, own its matching card, and the next draft offers its evolution.
- **Bosses** arrive on waves 2, 4 and 5 of every five. Red lanes are about to hurt.
- **Crates** hold a magnet, nuke, overdrive or recruits. **Barrels** explode, ideally near someone else.
- **Combos** multiply score up to 10×.

## Code

| Path | What it holds |
|---|---|
| `src/sim/` | All the rules, as plain data and functions. No DOM, no clock, no `Math.random`. |
| `src/render/` | Camera, baked sprites, particles, text. Reads the world, never changes it. |
| `src/audio/` | Synthesised effects and music. `score.js` is the notes, `music.js` the synths. |
| `src/ui/` | Input, HUD, screens, saved settings. |
| `src/app.js` | Connects them: the frame loop, hitstop, slow motion, screen flow. |

The sim advances in fixed 1/120 s steps from a seeded random generator, so a seed and a list of inputs always replay the same run. Balance numbers live in `src/sim/config.js`, `weapons.js`, `upgrades.js`, `troops.js`, `gates.js` and `waves.js`. `tide.js` works out who is winning.

## Check a change

```bash
npm test              # rules, determinism and balance, no browser
npm run balance       # how far idle, casual, decent and sharp bots get
```

These need `npm install` and, the first time, `npx playwright install chromium`:

```bash
npm run smoke         # plays the real page with real key and touch events
npm run perf          # frame pacing with 110+ enemies on screen
npm run soundtrack    # renders the music to soundtrack.wav and prints its levels
npm run capture       # regenerates docs/media (GIFs need ffmpeg)
```

Add `?seed=7` to the address to fix a run and `?bot=1` to watch the bot play it.

## More

- [DEPLOYMENT.md](DEPLOYMENT.md): Cloudflare. `npm run deploy` goes live; a push to `main` does not.
- [ux-concepts](ux-concepts): the concept art this version was built toward.
- [docs/legacy](docs/legacy): the original October 2025 single-file prototype, kept for old times' sake.

MIT licensed. The font is [Lilita One](assets/fonts/LILITA-ONE-OFL.txt), under the SIL Open Font License.
