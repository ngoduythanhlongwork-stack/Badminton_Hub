# Game: SÂN NHÀ (`src/game`)

Browser badminton game used as a marketing piece. Decisions: D-30 (`docs/specs/DECISIONS.md`), ADR-024. Design: `docs/superpowers/specs/2026-12-25-san-nha-game-design.md`.

## Hard limits (D-30)
- No account, no API call, no stored score, no leaderboard. Only localStorage keys `sannha.guideSeen` and `sannha.muted`.
- Separate static package; nothing in `src/web` or `src/backend` imports it.

## Shape
- `src/sim`: plain TypeScript, 120 Hz fixed step, seeded RNG. ESLint forbids `three`, `window`, `document` there. Human and AI both drive a player only through `PlayerInput {right, forward, action}`.
- `src/app` loop and flow, `src/input` keyboard + touch, `src/render` Three.js (`WebGLRenderer`), `src/ui` DOM overlay, `src/audio` Web Audio (rackets, shuttle, shoes, whistle synthesized; crowd and music are CC0 recordings in `src/audio/samples/`, listed in `licences.txt`).
- `src/app/assist.ts` sits between the human's input and the sim: it holds a press up to `EARLY_PRESS` (0.2 s) until `pressPlan` says the stroke would be clean. The AI does not go through it; the sim itself is unchanged.
- Axes: x across, y up, z along, net at z = 0. `End = 1 | -1` is the half a player stands on; `World.ends` changes only at the next serve.
- Game UI has its own look (ink `#14261f`, paper `#f4ecd6`, cork yellow `#f2c230`); it does not use the app's `DESIGN.md`. Fonts are shared: Barlow Condensed, Be Vietnam Pro.

## Commands (in `src/game`, Node 22)
`npm run dev` (add `-- --host` for a phone), `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run e2e`. Screenshots for eyeballing: `npx playwright test shots`, output in `test-results/shots/`. URL params: `?auto=1` (AI plays both sides), `speed=N`, `seed=N`, `debug=1` (exposes `window.__sanNha`).

## State (2026-12-25, end of day)
- Branch `game/san-nha-vertical-slice` is pushed and open as PR #18 (2026-12-25, on the owner's word). Further pushes still go with env var `BADMINTON_HUB_GITHUB_TOKEN`.
- Đợt 1a (greybox match) and Đợt 1b are done: two drawn characters (Tí Lửa, Anh Hai) posed by code (`render/character/`), the schoolyard (`render/scene/`), full synthesized sound, camera follow, a computer-vs-computer match behind the title and setup menus, served by the web app at `/san-nha`. Plans with their Outcome sections: `docs/superpowers/plans/2026-12-25-san-nha-1a-greybox.md`, `...-1b-art.md` (the 1b review and what was done about it is recorded there).
- Đợt 3 is done: the landing page has a `GameAside` section after the closing call to action: a 12 s silent clip (`src/web/public/media/san-nha-intro.mp4` + `.jpg`, recorded by `npx playwright test record` in `src/game`, needs Edge for MP4) with an outlined "Chơi nhanh" plain anchor to `/san-nha` under it. `src/web/components/landing/game-clip.tsx` plays it only in view, never by itself under reduced motion or Save-Data. "Tìm kèo" is still the only yellow action.
- Not built (Đợt 2): stamina, specials, jump smash, gamepad, key remap, Hard AI, more courts and characters, replay, graphics levels, QA and performance reports, walking back to serve, merging the characters' draw calls (337 calls at 1080p).
- After the owner's first play (2026-12-25, later the same day): bystanders react to every point (`sim/reaction.ts` gives one `Reaction` with a heat 0..1 that drives both `render/scene/crowd.ts` and `sfx.crowd`); recorded crowd and a looping piano track replaced the synthesized crowd and ambience; early-press help and the halo cue; "Thoát" link under "Đánh nhanh" on the title screen (plain `<a href="/">`); menu camera swing cut to 0.45 rad so it stays out of the tree crowns; AI serves sooner.
- Play-test agent findings not yet done: one-button play still beats "Vừa"; clean lifts near the net sometimes hit the tape; the point banner covers the far player and the "HỤT" call-out; a high shuttle can leave a portrait frame (`FOLLOW_MARGIN`); no bystander in a portrait phone frame; result camera shows the winner side-on. Listed in `TECHNICAL_NOTES.md` under known limits.
- The landing clip (`san-nha-intro.mp4`) was recorded before the crowd and cue changes; it still shows the old 9-pupil crowd.
- Checked by the owner once: they played and listened to the first build. Not yet checked by a person: the new recordings and music, the early-press feel, a real phone, in-app browsers (Zalo, Facebook). Impeccable critique/audit was not run on the game's own screens.

## Things that bite
- The landing link to the game must stay a plain `<a>`: `next/link` would prefetch a static file behind a rewrite and break `e2e/game.spec.ts` TC4 (landing loads nothing under `/san-nha/`).
- Strokes, the press-now cue and the AI must all use `windupFor` (whole simulation steps); a raw wind-up makes the cue promise a hit one step early.
- The racket grip is solved one racket's length from the sim's racket head (`pose.ts`); `tests/pose.test.ts` checks every hit of a match to 5 cm, serves included.
- Game Playwright runs: screenshots and perf need `--workers=1` (two SwiftShader browsers starve each other); waits must poll, because slow frames slow the match.
- Picture quality steps down on slow frames in `render/quality.ts` and steps back if that bought nothing (a 30 fps-capped phone); do not put the ratchet back in the renderer.
- Next does not serve `index.html` for a directory path, and `src/web/proxy.ts` `PUBLIC_PATHS` must allow `/san-nha` before the game can be linked from the web app.
- Tune feel through the constants first: `MOVE`, `WINDUP`, `REACH`, `GRADE_WINDOW`, `SPREAD`, `SHOTS`, `AI`.
- The "press now" cue (floor ring and the halo round the shuttle) uses `pressWouldConnect` from `sim/world.ts`, which runs the stroke's own reach and timing test (`contactAfter` → `judgeContact`). Do not approximate it in the renderer. It lights 0.2 s before a bare press could reach, which is only true because the human's presses go through `app/assist.ts`; changing one without the other makes the cue lie.
- Owner's verdict on sound (2026-12-25): synthesized crowd voices sounded "rất kỳ" and the cicada ambience was an annoying buzz. Both were removed. Do not bring back synthesized voices or a constant ambience; use recordings.
- Recordings are fetched only after the first gesture and not while muted; `e2e/game.spec.ts` TC3 in `src/web` requires every request to stay under `/san-nha`, so import new audio with Vite `?url`, never from another host.
- `vite preview` refuses to start twice for one project (command lock). Game Playwright needs port 4173 free of another preview of the same folder, or a plain static server on 4173.
- Headless Chromium needs `--enable-unsafe-swiftshader` for WebGL (already in `playwright.config.ts`).
- The owner's original 20-section brief is not in the repo; the design doc is the requirement source.
