# Working on Lane Survivor

Read `README.md` for the layout and commands.

- Keep `src/sim/` pure: no DOM, timers, `Date` or `Math.random`. Use `w.rng`. The replay test fails otherwise.
- The sim reports what happened through `w.events`. Sound, particles, hitstop and banners react to events in `app.js`, `renderer.js`, `audio.js` and `hud.js`. None of them may change the world.
- After touching a balance number, run `npm run balance`. Aim for a median of about 2 minutes idle, 4 to 5 casual and 6 to 7 for a decent player.
- Draw with baked sprites or cached text. `shadowBlur`, `strokeText` and per-frame gradients on many objects will cost the 60 FPS budget. Check with `npm run perf`.
- Red means bad, blue means good, gold means special. Wave themes may recolour the scenery only.
- The HUD stays on the edges. Nothing but the combo counter and short banners may sit over the road.
- `w.tide` (−1 losing, 1 winning) drives the city battle and the aliens in the music. No rule may read it; a test checks that.
- City acts live in the `ACTS` table in `city.js`. Each has an `on` and an `off` point on the tide, so it cannot flicker.
- Troop classes: change head count only through `setSquad` and `enlist`, so there are never more specialists than people. After tuning one, check that picking classes is about as good as picking upgrades.
- The squad is the band: each class owns one instrument, and the opening stays sparse so a recruit is heard at once. Do not give a class's part to anyone else.
- After touching `src/audio/`, run `npm run soundtrack`. Keep peaks below −1 dB, and keep the 400–1500 Hz band within about 6 dB of the bass, or phones will play only drums.
- The game knows it is the one from the ads: real and balanced, and it makes fun of itself. Joke text never replaces a tip that helps the player.
- After a visual change, run `npm run capture` and look at the pictures.
- Going live is a separate step: `npm run deploy` puts the game on https://lane-survivor.monroes.space. Merging to `main` changes nothing for players. See `DEPLOYMENT.md`.
