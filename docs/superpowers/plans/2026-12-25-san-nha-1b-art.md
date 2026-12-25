# SÂN NHÀ, Đợt 1b (lên hình) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The greybox match from Đợt 1a looks and sounds like a game played in a Vietnamese schoolyard: a built scene, two drawn characters that move without sliding, full synthesized sound, finished screens, and the game reachable at `/san-nha` in the web app.

**Architecture:** The simulation stays as it is; this slice replaces `src/render/greybox.ts` with a scene, a character rig and an animation layer that read the same `World`. Animation is split in two: `render/character/pose.ts` is pure math (joint angles from player state and time, unit-tested), `render/character/rig.ts` applies a pose to Three.js bones. The racket-head path moves from the renderer into `src/sim/swing.ts`, so the drawn racket and the judged contact come from one function. The web app serves the built game as static files.

**Tech Stack:** as Đợt 1a (TypeScript strict, Vite, Three.js `WebGLRenderer`, Vitest, Playwright). No new runtime dependency. No model, texture or audio file: everything is generated in code.

**Spec:** `docs/superpowers/specs/2026-12-25-san-nha-game-design.md` (sections 5.1, 5.4–5.6 where they describe what is seen, 5.8, 5.9 "Địa chỉ", 5.10 "Bằng mắt").

**Execution:** native, in the session that wrote the plan. Branch `game/san-nha-vertical-slice` (same branch as 1a; one PR for Đợt 1).

## Global Constraints

- Everything in the Đợt 1a plan's Global Constraints still holds (no DOM or three in `src/sim`, no network at run time, Vietnamese text, one `PlayerInput` interface).
- No asset files: geometry, textures (canvas-drawn), animation and sound are generated in code. Fonts stay the two bundled families.
- One shadow-casting light. Draw calls in a match ≤ 150; triangles ≤ 120 k. First load ≤ 1.5 MB gzipped.
- A character's planted foot does not move on the ground between plant and lift (tolerance 2 cm). No character is translated without its feet stepping.
- The racket head drawn at `stroke.hitAt` is where the simulation judged the contact (tolerance 5 cm).
- Sound starts only after the first key press or touch; mute persists (`sannha.muted`).
- `prefers-reduced-motion`: no camera orbit on the title screen, no hit-stop, no screen shake.
- The game link from the web app is `/san-nha`. The landing page does not link to it in this slice (Đợt 3).

## Review Focus

1. A stroke that starts while the previous pose is still blending (press during recovery, press at the end of a lunge): the arm must reach the judged contact point, not a blend of two poses.
2. A player who reverses direction every few frames (stick wiggle): feet must not slide or cross through each other, and the stride clock must not jump.
3. Ends change after a game: camera, light, spectators' gaze and both characters' facing follow; nothing is mirrored wrongly (racket hand, shirt logo).
4. A phone that drops to 20 fps: animation runs from simulation time, so strokes still meet the shuttle on screen; the adaptive pixel ratio does not flicker between two levels.
5. `/san-nha` opened signed-out, signed-in and with a stale session cookie: the game loads in all three, and no page of the web app loads game code.

---

### Task 1: Swing path in the simulation

**Files:** Create `src/game/src/sim/swing.ts`, `tests/swing.test.ts`. Modify `src/sim/world.ts` (store what the path needs on `Stroke`), `src/render/greybox.ts` (use it; delete its private `racketHead`).

**Interfaces:**
- Produces: `racketHeadAt(p: Player, end: End, now: number): Vec3` and `strokePhase(stroke: Stroke, now: number): { phase: "windup" | "contact" | "recover"; t: number }` (`t` runs 0..1 inside the phase). Rest pose when `p.stroke` is null.

- [ ] Step 1: tests. At `stroke.hitAt` of a stroke that hit, `racketHeadAt` is within 0.05 m of the `at` in the `hit` event, for all four actions and for the serve. Before `hitAt` the head is behind or below that point for its family (overhead: lower and behind the shoulder; under: below the knee line), after it the head has passed it. The path is continuous: no step over 0.25 m between consecutive 120 Hz samples at any time in a stroke. A missed stroke still sweeps through the family's ideal point.
- [ ] Step 2: implement; the renderer calls it.
- [ ] Step 3: `npm run lint && npm run typecheck && npm run test`; commit `refactor(game): racket path lives in the simulation`.

### Task 2: Look, camera follow and shuttle

**Files:** Create `src/render/look.ts` (palette, toon material factory with a 3-step gradient map, inverted-hull outline helper, canvas-texture helpers), `src/render/shuttleView.ts`. Modify `src/render/camera.ts`, `tests/camera.test.ts`.

**Interfaces:**
- Produces: `toon(color: number, opts?): THREE.MeshToonMaterial`, `outlined(mesh, width?): THREE.Group`, `paint(size, draw): THREE.CanvasTexture`; `followCamera(base: CameraPose, shuttle: Vec3, aspect: number, dt: number, state): CameraPose`; `createShuttleView(scene)` with `update(w, alpha)`.

- [ ] Step 1: camera tests. With the shuttle at 6 m height mid-court the followed pose keeps it inside the frame's top 8 % margin in landscape and portrait; both baselines' centre points stay in frame; the pose moves by at most 0.6 m/s (no snap) and returns to base within 1.5 s of the shuttle landing.
- [ ] Step 2: implement the follow as a pitch/height nudge on top of `fitCamera`, critically damped.
- [ ] Step 3: shuttle view: cork + skirt with feathers, nose into the velocity, a 0.12 s flip after each hit, on landing it tips onto its side and stays. Trail kept, thinner.
- [ ] Step 4: screenshots through `e2e/shots.spec.ts`, look, fix; commit `feat(game): toon look, following camera and a proper shuttle`.

### Task 3: Schoolyard

**Files:** Create `src/render/scene/{yard,building,tree,props,crowd,light}.ts`, `src/render/scene/index.ts`.

**Interfaces:**
- Produces: `createSchoolyard(scene): { update(w: World | null, time: number): void; onPoint(to: Side, human: Side): void; dispose(): void }`.

- [ ] Step 1: yard: poured-concrete ground with cracks and stains (canvas texture), the court as worn green paint with chipped white lines, net with posts on tyre-and-concrete bases, a chalk scoreboard stand.
- [ ] Step 2: building behind the far baseline: two storeys, yellow lime-washed wall with rain streaks, green louvred shutters, tiled roof edge, corridor railing, a red banner with a slogan in Vietnamese, a drum by the door.
- [ ] Step 3: flame tree (trunk from a lathe/tube, layered leaf clusters swaying on a sine with per-cluster phase, red blossom), flagpole with a waving flag, two stone benches, a water dispenser with cups, school bags and a racket bag by the bench, a bicycle on its stand.
- [ ] Step 4: light: low warm sun from one side, one 1024 shadow map fitted to the court, hemisphere fill; leaf-shadow dapple as a scrolling texture on the ground, not real shadows.
- [ ] Step 5: crowd: 6–8 pupils in uniform (white shirt, red scarf, blue trousers) on the benches and standing, built from the Task 4 rig at low detail; idle sway, heads follow the shuttle, arms go up for 1.2 s on a point for the side they back.
- [ ] Step 6: count draw calls and triangles with `renderer.info` in a debug read-out (`?debug=1`); merge static geometry until inside the constraint.
- [ ] Step 7: screenshots in both projects, look at each, fix the worst, repeat; commit `feat(game): the schoolyard`.

### Task 4: Characters and animation

**Files:** Create `src/render/character/{pose,rig,looks,ik}.ts`, `tests/pose.test.ts`, `tests/ik.test.ts`. Delete `src/render/greybox.ts` once nothing uses it; `src/render/index.ts` becomes the `createRenderer` the app imports.

**Interfaces:**
- Consumes: `racketHeadAt`, `strokePhase` (Task 1); `Player`, `World`.
- Produces: `type Pose` (root offset, spine, head, two arms, two legs as joint rotations plus foot targets); `createGait(): Gait`, `stepGait(g, p: Player, end: End, dt): void` (stride clock driven by distance travelled, planted-foot world positions); `poseFor(p: Player, end: End, w: World, gait: Gait, mood: Mood): Pose`; `solveLimb(root: Vec3, target: Vec3, upper: number, lower: number, bend: Vec3): { upper: Quat; lower: Quat }`; `createCharacter(look: Look): { group; apply(pose: Pose): void; dispose() }`; `LOOKS: Record<"ti-lua" | "anh-hai", Look>`.

- [ ] Step 1: `ik.test.ts`: the solved end point is within 1 mm of a reachable target; an unreachable target gives a straight limb pointing at it; no NaN at zero distance.
- [ ] Step 2: `pose.test.ts`: (a) a foot marked planted keeps its world position within 0.02 m while the player moves 0.5 m; (b) stride length grows with speed and both feet are never in the air at walking pace; (c) at `hitAt` the racket hand target equals `racketHeadAt` minus the racket's length along the forearm line, within 0.05 m; (d) the wiggle case from Review Focus 2: reversing input every 3 steps for 2 s never moves a planted foot; (e) with no input for 1 s the pose is the idle stance and the feet are under the hips.
- [ ] Step 3: implement gait and poses: ready stance (knees bent, racket up), run cycle from the gait, split step dip from `p.splitUntil`, lunge on a far reach, four stroke families plus serve with wind-up / contact / follow-through from `strokePhase`, win and lose reactions (Tí Lửa jumps with a fist; Anh Hai nods and twirls the racket; lose: shoulders drop, look at the strings).
- [ ] Step 4: rig and looks. Tí Lửa: small, thin, spiky hair, orange-red T-shirt, black shorts, white shoes, orange racket. Anh Hai: about forty, broad, slightly heavy, crew cut, indigo polo, grey shorts, wristband, blue racket. Faces: drawn eyes and brows on a canvas texture, three expressions (neutral, effort, joy). Toon materials, outline on the body only.
- [ ] Step 5: hit-stop: on a perfect smash by either side the render clock holds for 50 ms (not the simulation); off under reduced motion.
- [ ] Step 6: screenshots of serve, smash, lunge, net shot, celebration for both characters at both ends; look, fix, repeat; commit `feat(game): Tí Lửa and Anh Hai, drawn and animated`.

### Task 5: Sound

**Files:** Modify `src/audio/sfx.ts` (split into `src/audio/{engine,hits,steps,crowd,ambience}.ts` if it passes ~250 lines), `tests/audio.test.ts` (new).

- [ ] Step 1: tests with a fake `AudioContext`: nothing is created before `unlock()`; muting sets the master gain to 0 and persists; a smash and a net shot schedule different node graphs (louder, brighter for the smash); no more than 24 live voices however many events arrive in one frame.
- [ ] Step 2: sounds: hit by shot type and by grade (a perfect hit rings, a late one thuds), shuttle on floor, net cord, footsteps from the gait's plant events, shoe squeak on a hard brake, referee whistle, crowd "ồ" and clapping scaled by rally length, yard ambience (cicadas, distant voices, a breeze), UI clicks.
- [ ] Step 3: play it in a browser with sound on; adjust levels so the hit is always the loudest thing; commit `feat(game): full synthesized sound`.

### Task 6: Screens

**Files:** Modify `src/ui/{screens.ts,hud.ts,ui.css,strings.ts}`, `src/app/game.ts`, `tests/flow.test.ts`, `e2e/smoke.spec.ts`.

- [ ] Step 1: title: the yard behind the menu, slow camera orbit (still under reduced motion), one character doing a warm-up swing loop, title and tagline, primary button Đánh nhanh.
- [ ] Step 2: setup: the chosen character stands in view and changes when the choice changes; difficulty and length as before.
- [ ] Step 3: result: winner's celebration behind the score; buttons Đánh lại, Đổi nhân vật, and the line "Muốn đánh thật? Tìm kèo trên Badminton Hub" linking to `/matches`.
- [ ] Step 4: pause: Tiếp tục, Xem điều khiển, Bật/Tắt tiếng, Thoát; focus is trapped in the open panel and returns to the game on close.
- [ ] Step 5: run impeccable `critique` and `audit` on the game screens with the direction in `src/game/TECHNICAL_NOTES.md`; fix what they find; commit `feat(game): finished screens`.

### Task 7: Serve under `/san-nha`

**Files:** Create `src/web/scripts/copy-game.mjs`. Modify `src/web/package.json` (scripts), `src/web/next.config.ts` (rewrite), `src/web/proxy.ts` and `src/web/proxy.test.ts` (public path), `src/web/.gitignore` or root `.gitignore` (`src/web/public/san-nha/`), `src/game/package.json` (`build:web` = `tsc --noEmit && vite build --base=/san-nha/ --outDir dist-web`), `.github/workflows/ci.yml`, `src/web/e2e/` (one spec), `src/web/README.md`.

- [ ] Step 1: check the Next 16 docs through context7 for `rewrites` to a file in `public` and for `proxy.ts` matcher behaviour before writing the config.
- [ ] Step 2: `proxy.test.ts`: `/san-nha` is public; `/san-nha-admin` and `/san-nha/anything-without-extension` are not.
- [ ] Step 3: `copy-game.mjs`: builds the game if `src/game/dist-web` is missing or older than `src/game/src`, copies it to `public/san-nha/`; fails loudly with the command to run if `src/game/node_modules` is missing. `predev` and `prebuild` call it.
- [ ] Step 4: web e2e spec (JSDoc BDD header): signed-out visitor opens `/san-nha`, sees the title SÂN NHÀ and a canvas, no console error; `/` loads no request under `/san-nha/`.
- [ ] Step 5: web checks (`npm run lint`, `typecheck`, `test`, `build`, the new e2e spec); commit `feat(web): serve the SÂN NHÀ game at /san-nha`.

### Task 8: Whole-game check and documents

- [ ] Step 1: full check in `src/game` (lint, typecheck, test, build, e2e) and in `src/web`.
- [ ] Step 2: measure on the development machine with the real GPU (headed Chromium): average and 1 % low frame time over a 60 s auto match at 1920×1080 and at a 390×844 emulated phone; record numbers and the machine in `TECHNICAL_NOTES.md`. State that no real phone was measured.
- [ ] Step 3: update `README.md`, `controls.md`, `licences.txt`, `TECHNICAL_NOTES.md`; add an Outcome section to this plan.
- [ ] Step 4: one fresh reviewer over the 1b commits; address findings; commit.

## Outcome (2026-12-25)

Built natively in one session, in this order: Task 1, the pose and gait half of Task 4, Task 7, then the rig, Tasks 3, 2, 6 and 5 together. Checks at the end: `eslint` clean, `tsc` clean, 188 unit tests in 17 files, 10 browser checks (6 skipped by design: keyboard checks on the phone project and touch checks on the desktop one).

Where the code differs from the tasks above:

- **Pose.** A `Pose` is a set of joint positions in world space, not joint angles, and the rig hangs separate shapes between joints instead of skinning a mesh. `strokeProgress` replaced the planned `strokePhase`. The swing-continuity bound is 0.4 m per step, not 0.25 m: a real racket head moves faster than that.
- **Faces.** Four expressions (neutral, effort, joy, down), not three.
- **Draw calls.** 337 in a match at 1080p against the 150 set above; triangles 91 k against 120 k. The static yard is one call; nearly all the rest is the two characters, drawn one shape per mesh plus outline, twice because of the shadow pass. Measured at a steady 60 fps on integrated graphics (figures in `src/game/TECHNICAL_NOTES.md`), so they were left unmerged. The constraint as written was not met.
- **Camera follow.** Tips back by up to 10° and draws back by up to 6 m on a critically damped spring; the planned 0.6 m/s limit was dropped because it could not keep up with a clear.
- **Leaf shadow.** Painted into the ground texture, not scrolling.
- **Crowd.** Nine pupils built from their own three-mesh figure, not from the player rig.
- **Screens.** Title and setup show a computer-against-computer match behind the menu instead of a warm-up loop. The pause menu had its buttons already; it gained the focus trap. Impeccable `critique` and `audit` (Task 6 step 5) were **not run**.
- **Sound.** No distant voices in the ambience. Levels were set by reasoning; nobody has listened to it.
- **Stroke timing.** Wind-ups now run to a whole simulation step (`windupFor`). The cue test caught the press-now ring promising a hit one step too early for drop and smash once the serve position moved.
- **Serve.** The held shuttle moved to in front of the body so the free hand can hold it.

Review Focus: 1 and 2 are covered by `tests/pose.test.ts` (1 only since the review below: before it, no test pressed during a recovery or struck a serve); 3 was checked by eye in `8-other-end.png` from the screenshot run; 4 is covered only in that poses come from match time, no low-frame-rate run was made; 5 was covered for signed-out by `src/web/e2e/game.spec.ts` and `proxy.test.ts`, the signed-in and stale-cookie cases by the proxy unit tests only.

### Review (2026-12-25)

One fresh reviewer read `e658fe5` and `eb11af2`. What it found and what was done:

- **Must-fix, fixed.** The drawn racket head missed the judged contact on every serve (about 0.28 m) and on about 4% of rally hits: the grip had no answer when the contact was nearer the shoulder than the racket is long. The grip now sits one racket's length from the head wherever the head is; close in, the hand drops off the shoulder-to-head line. `tests/pose.test.ts` checks every hit of an AI match, serves included, to 5 cm, and failed at 0.27 m before the fix. The ready position changed with it, because the racket at rest was also inside that range.
- **Fixed.** Squeaks went silent after the first match (`brake` not reset). The backdrop match ignored reduced motion (it now stands still; test added). The slow-frame fallback only went down, and reset the camera follow: it moved to `render/quality.ts`, takes a step back when the step bought nothing and then stops, and no longer refits the camera (tests added). The ambience played on in a background tab (the context is suspended while the page is hidden; test added). Sounds scheduled on a suspended context; an audio context that fails to open; the Tab trap counting unchecked radio buttons (test added); a darker scrim behind the title on tall screens; wide and tall disagreeing on a square screen; resources the renderer made and did not dispose.
- **Tests that could not fail, rewritten.** The long-frame camera test now fails without sub-stepping; the end-of-swing check compares the last step of the swing with rest; the serve and rally hit tolerance is 5 cm.
- **Left.** The AI presses one step late (older than this slice, and smaller than its timing noise). The winner holds one pose on the result screen. Hit-stop and shoe squeaks still have no test of their own. The title scrim's contrast was computed, not measured in a browser.

## Not in this plan

Stamina, sprint, jump smash, backhand key, gamepad, key remapping, Hard AI, graphics levels, music, QA and performance reports, blind play-tests: Đợt 2. The landing-page section and its video: Đợt 3.
