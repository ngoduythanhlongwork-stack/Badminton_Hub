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
- PR #18 (branch `game/san-nha-vertical-slice`) was merged into `main` by the owner on 2026-12-25 (merge commit `88b1f79`), with CI green on `backend`, `game` and `web`. New game work starts from a fresh branch off `main`; pushes go with env var `BADMINTON_HUB_GITHUB_TOKEN`.
- Đợt 1a (greybox match) and Đợt 1b are done: two drawn characters (Tí Lửa, Anh Hai) posed by code (`render/character/`), the schoolyard (`render/scene/`), full synthesized sound, camera follow, a computer-vs-computer match behind the title and setup menus, served by the web app at `/san-nha`. Plans with their Outcome sections: `docs/superpowers/plans/2026-12-25-san-nha-1a-greybox.md`, `...-1b-art.md` (the 1b review and what was done about it is recorded there).
- Đợt 3 is done: the landing page has a `GameAside` section after the closing call to action: a 12 s silent clip (`src/web/public/media/san-nha-intro.mp4` + `.jpg`, recorded by `npx playwright test record` in `src/game`, needs Edge for MP4) with an outlined "Chơi nhanh" plain anchor to `/san-nha` under it. `src/web/components/landing/game-clip.tsx` plays it only in view, never by itself under reduced motion or Save-Data. "Tìm kèo" is still the only yellow action.
- Not built (Đợt 2): stamina, specials, jump smash, gamepad, key remap, Hard AI, replay, graphics levels, QA and performance reports, walking back to serve, merging the characters' draw calls (337 calls at 1080p).
- After the owner's first play (2026-12-25, later the same day): bystanders react to every point (`sim/reaction.ts` gives one `Reaction` with a heat 0..1 that drives both `render/scene/crowd.ts` and `sfx.crowd`); recorded crowd and a looping piano track replaced the synthesized crowd and ambience; early-press help and the halo cue; "Thoát" link under "Đánh nhanh" on the title screen (plain `<a href="/">`); menu camera swing cut to 0.45 rad so it stays out of the tree crowns; AI serves sooner.
- Play-test agent findings not yet done: one-button play still beats "Vừa"; clean lifts near the net sometimes hit the tape; the point banner covers the far player and the "HỤT" call-out; a high shuttle can leave a portrait frame (`FOLLOW_MARGIN`); no bystander in a portrait phone frame; result camera shows the winner side-on. Listed in `TECHNICAL_NOTES.md` under known limits.
- The landing clip (`san-nha-intro.mp4`) was recorded before the crowd and cue changes; it still shows the old 9-pupil crowd.
- Checked by the owner once: they played and listened to the first build. Not yet checked by a person: the new recordings and music, the early-press feel, a real phone, in-app browsers (Zalo, Facebook). Impeccable critique/audit was not run on the game's own screens.

## Đợt 2a: tournament hall and two more players (2026-12-25, branch `game/pro-arena`)
Plan with its Outcome: `docs/superpowers/plans/2026-12-25-san-nha-2a-hall.md`. Design notes: `src/game/TECHNICAL_NOTES.md`, "## Nhà thi đấu".
- `Venue = "yard" | "arena"` (`src/venue.ts`), picked in the "Sân" group on the setup screen, default `yard`. A venue changes only what is drawn and heard; `src/sim` is untouched.
- `render/scene/index.ts` `buildStage(scene, anisotropy, venue)` returns the yard (`yard.ts`) or the hall (`arena.ts`) behind one `Stage` interface; the renderer disposes and rebuilds the stage when `View.venue` changes. `Stage.react(r, end)` gets the winner's court end.
- Hall: mat, boards, lamp rig, umpire on a high chair at the net (`group.name = "umpire"`; head follows the shuttle, arm goes out toward the winner's end for 2.2 s), service judge, four line judges at the side corners, two LED scoreboards. No whistle in the hall.
- Hall crowd: `render/scene/stands.ts`, 1,990 fans on four banks (`BANKS` in `arena.ts`), three `InstancedMesh`es a bank; matrices are written only while a reaction is live. A bank that is not in the picture is not drawn: `Stands.update(time, still, camera)` tests each bank's box against the camera (three's own sphere test cannot work here: the camera stands inside the sphere of the bank behind it). `Stage.update` takes the camera as an optional fifth argument for this.
- A stage must dispose its light (`light.dispose()` frees the shadow map); `e2e/smoke.spec.ts` changes court twice and compares `stats().geometries` / `.textures`.
- Sound: `audio/sfx.ts` has one set of recordings per venue (`SETS`, `MUSIC`), fetched only for the venue in view; `setVenue` hands the music over; the hall has a looping murmur. Levels: `MUSIC_LEVEL`, `MURMUR_LEVEL`. Six new CC0 recordings `samples/arena-*.mp3` (sources in `licences.txt`).
- Four characters, looks only: `ti-lua`, `anh-hai`, `ly-tong-vy`, `lam-dan`; `FOE` in `ui/strings.ts` pairs the first two and the last two.
- The owner decided on 2026-12-25 that the two new characters carry the real names Lý Tông Vỹ and Lâm Đan (I had built them with made-up names and explained the risk). Only the names are real; faces, builds and kit are invented. Permission from the two players has NOT been obtained; that is the owner's to clear before a public launch. Recorded in `licences.txt` and the notes. Do not add likenesses, photos, national-team colours or sponsor marks.
- Measured on the dev machine (Intel UHD 770): 60 fps in both venues at 1920×1080 and 390×844@2x; hall 176k triangles on a wide screen, 101k on a tall one, about 330 calls. Hall sound measured by capture, no clipping.
- The owner played the hall on the desktop and on a phone on 2026-12-25 and said it was fine ("ok rồi"); they said nothing specific about the sound, and no frame rate was measured on the phone.
- Hall sound: a set that fails to load is asked for again at the next change of court or scene; the other court's tune is faded out, not left playing; `setVenue` hushes the crowd recordings of the court just left.
- **Dive save** (2026-12-25, owner's request after the phone test: shuttles dropping near the net were too easy to miss). First change to the sim's rules since Đợt 1. `DIVE` and `diveTo` in `sim/contact.ts`: a press at a low shuttle (under 0.95 m) out of ordinary reach throws the body up to `DIVE.far` (1.5 m) during the wind-up; never graded "Chuẩn" (HUD says "Cứu cầu!" for a good one); hit or miss the player is down for `DIVE.lock` (0.6 s). The press-now ring and `pressPlan` count the dive. The AI dives by the same rule; `AI[...].dive` (easy 0.35, normal 0.9) is its chance of going for it. Pose in `render/character/pose.ts`. Tests: `tests/dive.test.ts`. Numbers measured AI-vs-AI only; the owner has not played it yet. Notes: `TECHNICAL_NOTES.md`, "### Lao người cứu cầu".
- Known limits of the hall: a portrait phone sees little of the stands; left-handedness and different play styles are not modelled; the landing clip still shows the yard only.

## Things that bite
- Scratch pictures of a moment in a match: stub `requestAnimationFrame` with `addInitScript`, then step the game by hand with `__sanNha.advance(1/120)` and `__sanNha.camera(pose)`; search for the moment with a tiny viewport and the camera on the ceiling, or software WebGL takes minutes.
- In the menus the camera orbits, so `renderer.info.memory` counts drift as things come into view; leak checks must be made in a match before the serve with the camera pinned.
- The guide box over the court at the first serve shows only two tips (`guideTable(doc, mode, 2)`): a third line hides the opponent on a portrait phone. Longer help goes in the menu's "Điều khiển" list.
- Menu radio inputs cover their labels (opacity 0): in Playwright use `page.locator('input[name="venue"][value="arena"]').check()`, not a click on the label text.
- New looks: `tests/pose.test.ts` runs every build in `LOOKS`; a new character needs an entry in `CHARACTERS`, `LOOKS` and `FOE`.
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
