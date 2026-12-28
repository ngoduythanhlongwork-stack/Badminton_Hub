# Checkpoint: main-session — 2026-12-25

## What was done
- Owner asked for a badminton game to fill the landing page: a short video of the game plus a "Chơi nhanh" button linking to it (not the game embedded in the page), fully playable on a desktop keyboard as well as touch. Owner then said to skip questions and decide myself.
- Recorded D-30 and ADR-024, updated PRD and the AGENTS.md guardrail; wrote the design and the 1a and 1b plans.
- Đợt 1a: playable greybox match in `src/game` (sim core, loop, keyboard + touch, HUD, AI Dễ / Vừa), CI job `game`.
- Served the game from the web app at `/san-nha` (copy script, rewrite, public path in `proxy.ts`).
- Đợt 1b: two drawn characters posed by code, the schoolyard, full synthesized sound, camera follow, a match behind the menus.
- Fresh review of the 1b commits: one must-fix (drawn racket up to 0.28 m off the contact on serves) and the should-fix items were fixed with tests; what was left is listed in the 1b plan's Outcome.
- Đợt 3: landing section `GameAside` (clip + outlined "Chơi nhanh" link) after the closing call to action; clip recorded from the game by `src/game/e2e/record.spec.ts`.
- Module state is in `mem:services/game`.

## Files changed
- `docs/PRD.md`, `docs/specs/DECISIONS.md`, `docs/ARCHITECTURE_DECISIONS.md`, `AGENTS.md`, `.github/workflows/ci.yml`, root `.gitignore`
- `docs/superpowers/specs/2026-12-25-san-nha-game-design.md`, `docs/superpowers/plans/2026-12-25-san-nha-1a-greybox.md`, `...-1b-art.md`
- `src/game/**` (new package)
- `src/web`: `scripts/copy-game.mjs`, `next.config.ts`, `proxy.ts` (+ test), `package.json`, `eslint.config.mjs`, `README.md`, `app/(marketing)/page.tsx`, `components/landing/game-clip.tsx`, `public/media/san-nha-intro.{mp4,jpg}`, `e2e/game.spec.ts`, `e2e/landing.spec.ts`, `e2e/pages/{GamePage,LandingPage}.ts`

## Current state
- Branch `game/san-nha-vertical-slice`, head `66c96b2`, 9 commits ahead of `main`. Not pushed, no PR.
- Checks at head. Game: eslint and tsc clean, 202 unit tests (18 files), build ok (634 kB JS, 169 kB gzip), Playwright 10 passed with 6 skipped by design. Web: lint and typecheck clean, 250 unit tests, `e2e/landing.spec.ts` + `e2e/game.spec.ts` 23 passed on the production build. `npx impeccable detect` on the running landing page: 0 anti-patterns (one advisory about the existing net stripes).
- The first web e2e run of the session had 5 timeouts in `page.goto` while other heavy jobs were running; two later runs on a quiet machine were 23/23.
- The rest of the web e2e suite (needs the API) and the backend checks were not run today; nothing in them was touched.
- Left uncommitted on purpose: `.serena/**` (memories), `.serena/project.yml`, root `README.md`, `src/web/next-env.d.ts`, `src/web/AGENTS.md` (the last four are not from this work).

## Next steps
- Owner play-tests: control feel, sound levels, a real phone. Those are the things no check here can judge.
- Push and open a PR only when the owner says so; use env var `BADMINTON_HUB_GITHUB_TOKEN`.
- Đợt 2 list is in `mem:services/game`.

## Blockers / Risks
- Never checked by a person: control feel, how the sound sounds, real phones, in-app browsers.
- Impeccable critique/audit was not run on the game's own screens; on the landing section only `detect`, the axe check and a look at 360/768/1280 were done, not the full critique.
- The clip is a 2 MB binary in git; re-recording it replaces the file each time.
- CI changes (job `game`, game build in the web job) have never run on a runner.
- D-28/D-29 and ADR-022/023 are taken on the unmerged branch `frontend/video-analysis`; numbering here continues from them.

---

# Second session, same day (after the owner played the first build)

## What was done
- Owner's feedback: sound was not right; wanted bystanders to react and cheer on every point; then: cicada ambience was a buzz, the synthesized cheering sounded "rất kỳ", wanted better sound and a little background music; and an exit button under "Đánh nhanh" back to the home page.
- A play-test agent measured the build (12 findings; the done and not-done lists are in `mem:services/game` and `src/game/TECHNICAL_NOTES.md`).
- `sim/reaction.ts`: one `Reaction` per point (heat 0..1) drives both the pupils (15 now, four cheer styles, dismay, sporting clap) and the sound.
- Sound: synthesized crowd and ambience removed; six CC0 Freesound recordings (`src/game/src/audio/samples/`, sources in `licences.txt`) for crowd and a 72 s piano loop; `sfx.setScene` lowers the music in a match; mix fixes from the play-test.
- Early-press help: `pressPlan` / `pressWouldConnect` / `EARLY_PRESS` in `sim/world.ts`, `app/assist.ts`; cue lights 0.2 s earlier and a halo ring is drawn round the shuttle.
- "Thoát" link on the title screen; menu camera swing reduced; AI serves sooner.
- Reviewer agent: 2 majors (double tap after own hit became a whiff; statistics thresholds passed on one seed by luck) and 2 minors (iOS "interrupted" context, chained `connect()` on old Safari). All four fixed with tests.

## Files changed
- `src/game/src/{app/game.ts,app/assist.ts,audio/sfx.ts,audio/samples/*,sim/world.ts,sim/reaction.ts,sim/ai.ts,render/index.ts,render/scene/crowd.ts,render/scene/index.ts,ui/screens.ts,ui/strings.ts,ui/ui.css}`
- `src/game/tests/{sfx,assist,crowd,reaction,flow,world}.test.ts`, `src/game/{TECHNICAL_NOTES.md,README.md,licences.txt}`, root `.gitattributes` (`*.mp3`, `*.mp4` binary)

## Current state
- Branch `game/san-nha-vertical-slice`, head `c90e739` (music turned down about 4 dB after the owner listened: `MUSIC_LEVEL` menu 0.16, match 0.065), 11 commits ahead of `main`. Pushed on the owner's word and opened as PR #18 (https://github.com/ngoduythanhlongwork-stack/Badminton_Hub/pull/18); First CI run: `backend` passed; `game` and `web` failed in `npm run e2e`, all on checks that ran by the clock on a runner that draws WebGL in software (whole match at 8× over 90 s at 1080p; touch move judged after a fixed 500 ms; web `game.spec.ts` TC2/TC3 over the 30 s default), plus `onboarding.spec.ts` TC12 once (axe `document-title` on the review step; not touched by this branch, looks like a race under load, not confirmed).
- PR #17 (video analysis) was merged to `main` minutes after PR #18 opened. `main` is merged into the branch (`b6c1747`): six both-added conflicts kept both sides; web `predev`/`prebuild` now run `analysis-assets.mjs` then `copy-game.mjs`. After the merge: web lint, typecheck, 355 unit tests, build, and 23 e2e (game + landing) passed locally; game e2e 10 passed.
- e2e fixes: game whole-match check runs at 32× with a 180 s poll; touch check polls position; web game spec uses a 640×360 window and a 120 s timeout.
- Game checks at head: tsc and eslint clean, 249 unit tests (21 files), build ok (639 kB JS + 2.4 MB audio), Playwright 10 passed / 6 skipped by design. One earlier e2e run had a single timeout ("serve with I") while other heavy jobs ran; it passed alone and in two full reruns.
- Web: no source change. `e2e/game.spec.ts` could not be run (its global setup needs the API, which was down); the TC3 question (only requests under `/san-nha`, none failing) was checked by hand against the dev server: 15 requests, 6 of them mp3, none foreign, none failed.
- Sound levels were measured by capturing output in headless Chromium (no clipping; figures in `TECHNICAL_NOTES.md`), not heard by me.

- Second CI run on PR #18 (head `8881d8f`): `backend`, `game` (7m14s) and `web` (5m48s) all passed, so the clock-dependent e2e checks and `onboarding.spec.ts` TC12 held on the runner this time. TC12's one failure in the first run was never explained.
- The owner merged PR #18 into `main` on 2026-12-25 08:46 UTC (merge commit `88b1f79`). The game, the landing section and these memories are on `main`. New work starts from a fresh branch off `main`.
- Background servers from this session (web dev on :3210, game preview on :4188) may still be running on the owner's machine.

## Next steps
- Owner listens to the new recordings and music and tries the early-press feel; adjust `MUSIC_LEVEL`, `CROWD_LEVEL`, the gains in `crowd()`, `EARLY_PRESS`.
- Remaining play-test findings (balance of one-button play, lift into the net, point banner over the far player, portrait framing, result camera).
- Re-record the landing clip if the owner wants it to show the new crowd.
- Push / PR only on the owner's word (`BADMINTON_HUB_GITHUB_TOKEN`).
- This last checkpoint edit and any later edit to `mem:services/game` are uncommitted in the working tree (the branch is already merged); they go in with the next branch.

## Blockers / Risks
- The recordings are Freesound's MP3 previews (originals need a login); CC0 was read on each sound's page on 2026-12-25.
- Decoded music takes about 25 MB of memory; not measured on a weak phone.
- Old-Safari and iOS-interruption fixes are reasoned from documentation, not tried on a device.


---

# Third session, same day: tournament hall, two more players, dive save

## What was done
- Owner asked for a second court (a professional hall with an umpire at the net, a bigger and louder crowd, tenser music) and two more characters. Built on branch `game/pro-arena` from `main` (`88b1f79`). Plan and Outcome: `docs/superpowers/plans/2026-12-25-san-nha-2a-hall.md`.
- I first gave the two characters made-up names and explained the risk of real ones; the owner then decided they carry the real names Lý Tông Vỹ and Lâm Đan. Only the names are real. Permission is not obtained; recorded in `licences.txt`, the notes and `mem:services/game`.
- Reviewer agent on the hall commit: no blocker; fixed with tests: stands behind the camera always drawn, shadow map leaked on each change of court, failed hall download never retried, hall roar following into the yard, umpire's arm outlasting the point pause.
- Owner played the hall on desktop and on a phone (served on the LAN) and said it was fine, then asked for a dive: shuttles dropping near the net were too easy to miss. Built the dive save (first sim rule change since Đợt 1); a second reviewer agent was dispatched on that commit.

## Files changed
- New: `src/game/src/venue.ts`, `render/scene/{arena,stands}.ts`, `audio/samples/arena-*.mp3`, `tests/{arena,stands,dive}.test.ts`, the plan.
- Changed: `src/game/src/{app/game.ts,audio/sfx.ts,render/index.ts,render/scene/{index,crowd,yard}.ts,render/character/{looks,rig,pose}.ts,sim/{world,contact,player,ai}.ts,ui/{screens,strings,hud}.ts}`, tests, e2e specs, `TECHNICAL_NOTES.md`, `README.md`, `licences.txt`.

## Current state
- Branch `game/pro-arena`: `c07c322` (hall + players), `de8e33b` (review fixes), `619cb66` (dive), `18b63e3` (plan + memories). Pushed on the owner's word and opened as PR #19 (https://github.com/ngoduythanhlongwork-stack/Badminton_Hub/pull/19) on 2026-12-25. Not merged; merging is the owner's.
- Checks at `619cb66`: game `tsc`, `eslint` clean; 320 unit tests; build ok; Playwright 12 passed / 6 skipped by design. Web app's copy refreshed; `e2e/game.spec.ts` 4 passed against the dev server. Web lint, typecheck, 355 unit tests, build and `game` + `landing` e2e (23) passed at `c07c322`; nothing in `src/web` changed since.
- One full unit run failed one test while the machine was busy; not captured, not reproduced in six later full runs.
- Uncommitted on purpose (not from this work): `.serena/project.yml`, root `README.md`, `src/web/AGENTS.md`, checkpoints of 12-04 and 12-24.

## Next steps
- Read the dive reviewer's report and fix what it finds (if this section is all there is, that was not done).
- Owner plays the dive: tune `DIVE.far`, `DIVE.lock`, `AI[...].dive`.
- Push and PR only when the owner says so. Never merge.
- Servers I left running on the owner's machine: static on :4173 and LAN static on :4190 (both serve `src/game/dist`), game preview on :4188, web dev on :3210.

## Blockers / Risks
- Real names used without permission (owner's decision; owner's to clear).
- Nobody has commented on the hall's sound; no frame rate measured on a phone.
- The dive changes balance for both sides; measured only AI against AI.
