# Working on Lane Survivor

Read `README.md` for the layout and commands.

- Keep `src/sim/` pure: no DOM, timers, `Date` or `Math.random`. Use `w.rng`. The replay test fails otherwise.
- The sim reports what happened through `w.events`. Sound, particles, hitstop and banners react to events in `app.js`, `renderer.js`, `audio.js` and `hud.js`. None of them may change the world.
- After touching a balance number, run `npm run balance`. Aim for a median of about 2 minutes idle, 4 to 5 casual and 6 to 7 for a decent player.
- Draw with baked sprites or cached text. `shadowBlur`, `strokeText` and per-frame gradients on many objects will cost the 60 FPS budget. Check with `npm run perf`.
- Red means bad, blue means good, gold means special. Wave themes may recolour the scenery only.
- The HUD stays on the edges. Nothing but the combo counter and short banners may sit over the road.
- After a visual change, run `npm run capture` and look at the pictures.
- A push to `main` deploys to production.
