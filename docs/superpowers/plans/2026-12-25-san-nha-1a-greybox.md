# SÂN NHÀ, Đợt 1a (bản thô chơi được) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A full singles badminton match against the AI, playable start to finish with keyboard and with touch, drawn with plain shapes.

**Architecture:** A new package `src/game`. `src/sim` is plain TypeScript with no Three.js or DOM import, stepped at a fixed 120 Hz and driven only by `PlayerInput` values, so the human and the AI use one interface and the whole match runs in unit tests. `src/render` draws a `World` snapshot with Three.js, `src/input` turns keys and touches into `PlayerInput`, `src/ui` is a DOM overlay.

**Tech Stack:** TypeScript strict, Vite, Three.js (`WebGLRenderer`), Vitest, Playwright, ESLint with typescript-eslint. Node 22.

**Spec:** `docs/superpowers/specs/2026-12-25-san-nha-game-design.md` (sections 5.1–5.7, 5.9, 5.10). Art, characters, full sound and web serving are Đợt 1b and get their own plan.

**Execution:** native, in the session that wrote the plan (owner delegated the choice). Branch `game/san-nha-vertical-slice`.

## Global Constraints

- No import of `three`, `window` or `document` anywhere under `src/game/src/sim`.
- No network request at run time; no API call, no login, nothing stored on a server.
- All visible text is Vietnamese; identifiers are English.
- Court: 13.4 × 6.1 m, singles width 5.18 m, net 1.55 m at the posts and 1.524 m at the centre, short service line 1.98 m from the net.
- Shuttle: gravity 9.81 m/s², drag proportional to speed squared, terminal fall speed 6.8 m/s. After launch only the physics step moves it.
- Scoring: rally point. "Đánh nhanh": one game to 11, win by 2, cap 15. "Đủ luật": best of three games to 21, win by 2, cap 30, change ends after each game.
- The AI issues `PlayerInput` only; it has no other way to move or hit.
- Axes: x across the court, y up, z along the court, net at z = 0. Player `A` starts on z > 0, `B` on z < 0. `PlayerInput.forward` points at the net for whoever sends it.
- Checks before each commit, run in `src/game`: `npm run lint`, `npm run typecheck`, `npm run test`.
- Conventional commits ending with the Claude co-author trailer; no push.

## Review Focus

1. The tab goes to the background or a frame takes seconds: the match must not fast-forward or tunnel the shuttle through the floor (Task 6, loop clamp test).
2. A swing key pressed between two simulation steps, or two keys in one frame: no press is lost and only one stroke starts (Task 6, input queue test).
3. The phone is rotated or the window resized mid-rally: the court stays fully in view and the touch controls stay under the thumbs (Task 7 camera fit test, Task 9 browser check).
4. The player presses a shot key when it is not theirs to hit (receiver during the serve, shuttle on the other side, already hit): nothing happens to the shuttle and no fault is given (Task 4 tests).
5. Stick and a shot button touched at the same time, or a finger sliding off the stick: movement and the shot both register, and the stick releases (Task 6 touch test, Task 9 browser check).

---

### Task 1: Package and court geometry

**Files:**
- Create: `src/game/package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.mjs`, `index.html`, `.gitignore`, `src/main.ts` (placeholder mount), `src/sim/vec.ts`, `src/sim/court.ts`
- Test: `src/game/tests/court.test.ts`
- Modify: `.github/workflows/ci.yml` (job `game`: `npm ci`, lint, typecheck, test, build in `src/game`)

**Interfaces (produces):**
```ts
// vec.ts
export interface Vec3 { x: number; y: number; z: number }
export const v3: (x: number, y: number, z: number) => Vec3
// plus add, sub, scale, len, dist, clamp, lerp
// court.ts
export type Side = "A" | "B"
export const COURT: { halfLength: 6.7; halfWidth: 3.05; singlesHalfWidth: 2.59; netPost: 1.55; netCentre: 1.524; shortService: 1.98 }
export const sideSign: (s: Side) => 1 | -1            // A → +1, B → -1
export const other: (s: Side) => Side
export const netHeightAt: (x: number) => number        // linear sag centre → post
export const inSinglesCourt: (x: number, z: number, side: Side) => boolean   // lines are in
export type ServiceCourt = "right" | "left"
export const inServiceCourt: (x: number, z: number, receiver: Side, court: ServiceCourt) => boolean
```
"right" is the receiver's own right when facing the net.

- [x] Step 1: write `court.test.ts`: `netHeightAt(0) === 1.524`, `netHeightAt(3.05) === 1.55`; `inSinglesCourt(2.59, 6.7, "A")` true, `(2.6, 1, "A")` false, `(0, -1, "A")` false; for receiver `A`, court `right`: `(1, 3)` in, `(-1, 3)` out, `(1, 1.9)` out (short of the service line), `(1, 6.7)` in; for receiver `B`, court `right`: `(-1, -3)` in.
- [x] Step 2: run `npm run test`, expect failures for missing modules.
- [x] Step 3: implement; scripts `dev`, `build`, `preview`, `lint`, `typecheck`, `test`, `e2e`.
- [x] Step 4: `npm run lint && npm run typecheck && npm run test && npm run build` pass.
- [x] Step 5: commit `feat(game): scaffold the SÂN NHÀ package and court geometry`.

### Task 2: Shuttle flight and launch solver

**Files:** Create `src/sim/shuttle.ts`, `src/sim/ballistics.ts`, `src/sim/shots.ts`. Test `tests/shuttle.test.ts`, `tests/ballistics.test.ts`.

**Interfaces (produces):**
```ts
// shuttle.ts
export const DT = 1 / 120
export const GRAVITY = 9.81
export const TERMINAL_SPEED = 6.8
export interface Shuttle { pos: Vec3; vel: Vec3; state: "held" | "flying" | "down"; touchedNet: boolean }
export const stepShuttle: (s: Shuttle, dt: number) => "none" | "net" | "landed"   // mutates s
// ballistics.ts
export interface Flight { landing: Vec3; time: number; peak: number; netClearance: number | null; path: Vec3[] } // path sampled every 1/30 s
export const predictFlight: (pos: Vec3, vel: Vec3) => Flight
export const solveLaunch: (from: Vec3, target: Vec3, spec: { mode: "angle"; elevationDeg: number } | { mode: "speed"; speed: number }) => Vec3
// shots.ts
export type ShotType = "clear" | "drop" | "smash" | "drive" | "net" | "lift" | "serveHigh" | "serveShort"
export interface ShotProfile { launch: {mode:"angle";elevationDeg:number} | {mode:"speed";speed:number}; depth: number; windup: number; recovery: number; netMargin: number }
export const SHOTS: Record<ShotType, ShotProfile>     // depth = metres past the net
```
`netClearance` is the height above the tape where the path crosses z = 0, or null if it never crosses. `solveLaunch` bisects on speed (angle mode) or elevation (speed mode) using `predictFlight`. Net contact below the tape: horizontal speed drops to 15 % and reverses along z; within 3 cm of the tape: keeps direction at 30 %.

- [x] Step 1: tests.
  - A shuttle dropped from 12 m reaches a fall speed within 2 % of 6.8 m/s before landing.
  - Launched level at 50 m/s it is below 12 m/s after 0.5 s.
  - For each shot, from a typical contact point on side A to its default target on side B, `solveLaunch` then stepping lands within 0.08 m of the target.
  - clear: peak ≥ 4.5 m, lands ≥ 5.5 m past the net, final descent steeper than 60° from the horizontal.
  - drop: lands ≤ 2.6 m past the net, clears the tape by ≤ 0.6 m.
  - smash from 2.6 m high, 4 m behind the net: launch speed ≥ 40 m/s, flight time < 0.6 s, descending at the net.
  - drive: never rises more than 0.5 m above the contact height, flight time < 0.8 s.
  - net: lands ≤ 1.2 m past the net. lift from 0.5 m high: lands ≥ 5.5 m past the net.
  - A drive aimed 0.3 m below the tape returns `"net"` and lands on the hitter's side.
- [x] Step 2: run, expect fail. Step 3: implement. Step 4: run, expect pass.
- [x] Step 5: commit `feat(game): shuttle drag flight and launch solver`.

### Task 3: Rules

**Files:** Create `src/sim/rules.ts`. Test `tests/rules.test.ts`.

**Interfaces (produces):**
```ts
export interface MatchFormat { id: "quick" | "full"; points: number; cap: number; gamesToWin: number }
export const FORMATS: { quick: {id:"quick",points:11,cap:15,gamesToWin:1}; full: {id:"full",points:21,cap:30,gamesToWin:2} }
export interface Score { format: MatchFormat; points: Record<Side, number>; games: Record<Side, number>; server: Side; gameNumber: number; endsSwapped: boolean; winner: Side | null; history: Array<Record<Side, number>> }
export const newScore: (format: MatchFormat, firstServer: Side) => Score
export const awardPoint: (s: Score, to: Side) => { score: Score; gameOver: boolean; matchOver: boolean }   // returns a new Score
export const serviceCourt: (s: Score) => ServiceCourt       // server's points even → "right"
export const gameWon: (a: number, b: number, f: MatchFormat) => boolean
```
The winner of a rally serves next. The winner of a game serves first in the next game; `endsSwapped` flips after every game.

- [x] Step 1: tests: quick ends at 11–9, continues at 11–10, ends at 12–10 and at 15–14; full ends at 21–19, 22–20, 30–29, not at 21–20; server follows the rally winner; `serviceCourt` is right at 0 and 2, left at 1; full format needs two games, `endsSwapped` toggles each game, `matchOver` only after the second game won; `awardPoint` after `winner` is set changes nothing.
- [x] Step 2–4: fail, implement, pass. Step 5: commit `feat(game): rally-point scoring for quick and full matches`.

### Task 4: Players, strokes, contact and the world step

**Files:** Create `src/sim/rng.ts`, `src/sim/player.ts`, `src/sim/contact.ts`, `src/sim/world.ts`. Test `tests/player.test.ts`, `tests/contact.test.ts`, `tests/world.test.ts`.

**Interfaces (produces):**
```ts
// rng.ts
export const makeRng: (seed: number) => () => number          // mulberry32, [0,1)
// player.ts
export type Action = "clear" | "drop" | "smash" | "drive"
export interface PlayerInput { right: number; forward: number; action: Action | null }   // right/forward in [-1,1]
export const NO_INPUT: PlayerInput
export type Family = "overhead" | "side" | "under"
export interface Stroke { action: Action; family: Family; hand: "fore" | "back"; startedAt: number; hitAt: number; endsAt: number; resolved: boolean; aim: { right: number; forward: number } }
export interface Player { side: Side; pos: Vec3; vel: Vec3; stroke: Stroke | null; lockedUntil: number; splitUntil: number; lastContact: Vec3 | null }
export const MOVE: { maxSpeed: 4.6; accel: 26; strokeSlow: 0.4 }
export const stepPlayer: (p: Player, input: PlayerInput, now: number, dt: number, frozen: boolean) => void
// contact.ts
export type Grade = "perfect" | "good" | "early" | "late" | "miss"
export const idealPoint: (p: Player, family: Family, hand: "fore" | "back") => Vec3
export const REACH: Record<Family, number>       // overhead 0.9, side 1.0, under 1.15
export const GRADE_WINDOW: { perfect: 0.05; good: 0.12 }      // seconds
export const judgeContact: (p: Player, stroke: Stroke, shuttleNow: Vec3, pathAround: (t: number) => Vec3) => { grade: Grade; timingError: number }
export const resolveShot: (action: Action, contact: Vec3, distToNet: number) => ShotType
export const shotTarget: (shot: ShotType, hitter: Side, contact: Vec3, aim: {right:number;forward:number}, grade: Grade, rng: () => number) => Vec3
// world.ts
export type Phase = "serve" | "rally" | "point" | "over"
export type WorldEvent =
  | { type: "swing"; side: Side; action: Action }
  | { type: "hit"; side: Side; shot: ShotType; grade: Grade; speed: number; at: Vec3 }
  | { type: "miss"; side: Side }
  | { type: "net" } | { type: "landed"; at: Vec3; inCourt: boolean }
  | { type: "point"; to: Side; reason: "in" | "out" | "net" | "serviceFault" }
  | { type: "gameOver"; winner: Side } | { type: "matchOver"; winner: Side }
export interface World { time: number; phase: Phase; phaseUntil: number; players: Record<Side, Player>; shuttle: Shuttle; score: Score; lastHitter: Side | null; serving: boolean; rallyHits: number; rng: () => number; history: Vec3[] }
export const createWorld: (opts: { format: MatchFormat; seed: number; firstServer?: Side }) => World
export const stepWorld: (w: World, inputs: Record<Side, PlayerInput>, dt?: number) => WorldEvent[]
export const courtEnd: (w: World, side: Side) => 1 | -1     // which z half the side occupies now
```
Rules of the step:
- `serve`: both players stand frozen at their service positions; any action by the server starts the serve stroke (`clear`, `smash`, `drive` → `serveHigh`; `drop` → `serveShort`); the receiver's actions are ignored.
- A stroke resolves once, at `hitAt`. It connects only if the shuttle is flying, on the hitter's half, last hit by the other side, and within `REACH[family]` of `idealPoint`. Otherwise it is a miss and the shuttle is untouched.
- Grade: timing error is `hitAt` minus the time the shuttle path passes closest to the ideal point (searched ±0.25 s; past positions from `history`, future from `predictFlight`). Perfect needs |error| ≤ 0.05 s and closest distance ≤ 0.35 m; good ≤ 0.12 s and ≤ 0.7 m; otherwise early or late by the sign.
- `resolveShot`: clear → `clear` when contact height ≥ 1.7 m, else `lift`; drop → `net` when within 2.2 m of the net and below 1.7 m, else `drop`; smash → `smash` at ≥ 2.0 m, `drive` at ≥ 1.2 m, else `lift`; drive → `drive` at ≥ 0.9 m, else `lift`.
- Target spread (standard deviation): perfect 0.15 m, good 0.35 m, early/late 0.9 m with 25 % less depth. Perfect and good keep the aim point at least 0.35 m inside the lines.
- After `landed`: winner is the hitter if the shuttle is in the opponent's singles court (service court during a serve), else the opponent. `point` lasts 1.6 s, then `serve` or `over`.
- Players stay on their own half: |z| between 0.35 and 7.9, |x| ≤ 4.05.

- [x] Step 1: tests.
  - `stepPlayer` under full input never exceeds 4.6 m/s; from full speed one way, reaching 4 m/s the other way takes more than 0.25 s; a player pushed at the net stops at |z| = 0.35.
  - A stroke whose `hitAt` falls when the shuttle is 0.1 m from the ideal point and passing closest then: `perfect`. The same shuttle 0.09 s later: `good`. 0.2 s later while still in reach: `late`. Shuttle 2 m away: `miss`, shuttle velocity unchanged.
  - `resolveShot` table above, one assertion per row.
  - World: the receiver pressing during `serve` produces no event; the server pressing `clear` produces `swing` then `hit` with `serveHigh`, and with no one returning the shuttle lands in the diagonal service court and the server gets the point (seed fixed).
  - World: pressing an action when the shuttle is on the other half gives `miss` and no change to the shuttle.
  - World: a player cannot hit twice in a row (second stroke after own hit is a miss).
  - World: a rally point leads to `phase === "serve"` with the winner serving from the correct service court after 1.6 s.
- [x] Step 2–4: fail, implement, pass. Step 5: commit `feat(game): movement, stroke contact and the match world step`.

### Task 5: AI and a headless full match

**Files:** Create `src/sim/ai.ts`. Test `tests/ai.test.ts`, `tests/match.test.ts`.

**Interfaces (produces):**
```ts
export type Difficulty = "easy" | "normal"
export interface AiParams { reaction: number; aimError: number; timingError: number; blunder: number; readError: number }
export const AI: Record<Difficulty, AiParams>   // easy {0.42, 0.9, 0.075, 0.22, 0.6}, normal {0.27, 0.45, 0.04, 0.08, 0.25}
export interface AiController { side: Side; update: (w: World) => PlayerInput }
export const createAi: (side: Side, difficulty: Difficulty, seed: number) => AiController
```
The AI reads the opponent's shot only `reaction` seconds after the `hit`; until then it walks to its base (centre line, 3.6 m from the net). Then it predicts the flight with a landing error of `readError` metres scaled by remaining flight time, picks the highest contact family it can reach in time, stands at that contact minus the ideal offset, and presses the action `windup + timing noise` before the contact. Shot choice: overhead and behind the opponent's reach → smash; opponent deeper than 4.5 m → drop; opponent within 3 m of the net → clear; otherwise aim away from the opponent's x. Low contact → clear (lift) unless at the net (drop). With probability `blunder` the choice is replaced by a random action.

- [x] Step 1: tests.
  - Before `reaction` has passed after a hit, the AI's input does not depend on where the shuttle is going (two worlds, opposite shot directions, same input).
  - Two `normal` AIs, quick format, seed 1: the match reaches `over` within 900 simulated seconds; the winner has ≥ 11 points and leads by 2 or reached 15; at least one rally has ≥ 4 hits; no player speed sample exceeds 4.6 m/s; no player crosses the net.
  - Full format, seed 2: reaches `over`, the winner has two games, `endsSwapped` toggled.
  - Over seeds 1–6, quick format, `normal` beats `easy` in at least 5 matches.
- [x] Step 2–4: fail, implement, pass. Step 5: commit `feat(game): AI opponent driven through player input`.

### Task 6: Loop and input

**Files:** Create `src/app/loop.ts`, `src/input/queue.ts`, `src/input/keyboard.ts`, `src/input/touch.ts`, `src/input/index.ts`. Test `tests/loop.test.ts`, `tests/input.test.ts` (jsdom).

**Interfaces (produces):**
```ts
// loop.ts
export const createStepper: (step: () => void, opts?: { dt?: number; maxSteps?: number }) => { advance: (elapsedSeconds: number) => number; alpha: () => number }  // returns steps run; maxSteps default 8
// queue.ts
export interface InputSource { read: () => { right: number; forward: number }; takeAction: () => Action | null; pausePressed: () => boolean; dispose: () => void }
export const createActionQueue: () => { push: (a: Action) => void; take: () => Action | null }   // keeps the first press until taken, drops later presses in the same step
// keyboard.ts
export const KEYMAP: { KeyW: "forward"; ArrowUp: "forward"; KeyS: "back"; ArrowDown: "back"; KeyA: "left"; ArrowLeft: "left"; KeyD: "right"; ArrowRight: "right"; KeyI: "clear"; KeyU: "drop"; KeyL: "smash"; KeyJ: "drive"; Escape: "pause" }
export const createKeyboard: (target: Window) => InputSource
// touch.ts
export const createTouch: (root: HTMLElement) => InputSource   // builds the stick and four buttons inside root
// index.ts
export const createInput: (root: HTMLElement) => { sample: () => PlayerInput; pausePressed: () => boolean; mode: () => "keyboard" | "touch"; dispose: () => void }
```
Diagonal keyboard input is normalised to length 1. Key repeat does not queue a second action. On `blur` and `visibilitychange` all held keys and the stick are released. The stick tracks its own pointer id; releasing or cancelling that pointer zeroes it. `mode` follows the last device used.

- [x] Step 1: tests: `advance(5)` runs 8 steps, not 600; `advance(1/60)` runs 2; two `push` calls before one `take` return the first then null; `keydown` W + D gives `right` and `forward` of 0.707; a repeated `keydown` for KeyL queues one smash; `blur` zeroes movement; a stick pointer moved 40 px right gives `right` > 0.9 while a second pointer on the Đập button queues `smash`; `pointercancel` on the stick zeroes it.
- [x] Step 2–4: fail, implement, pass. Step 5: commit `feat(game): fixed-step loop, keyboard and touch input`.

### Task 7: Plain-shape renderer and camera

**Files:** Create `src/render/camera.ts`, `src/render/greybox.ts`. Test `tests/camera.test.ts`.

**Interfaces (produces):**
```ts
// camera.ts (pure maths, no three import)
export interface CameraPose { position: Vec3; target: Vec3; fovDeg: number }
export const fitCamera: (aspect: number, end: 1 | -1) => CameraPose
export const projectsInside: (pose: CameraPose, aspect: number, p: Vec3) => boolean
// greybox.ts
export interface Renderer { render: (w: World, alpha: number, view: { end: 1 | -1 }) => void; resize: () => void; dispose: () => void; canvas: HTMLCanvasElement }
export const createRenderer: (mount: HTMLElement) => Renderer
```
The camera sits behind and above the human's end and looks at a point on the far half. Draws: court with all lines, net, two capsule players in different colours with a racket whose head is at the stroke's contact point during a swing, shuttle (cone that points along its velocity), ground shadows for shuttle and players, a landing marker for the predicted landing point on the human's half.

- [x] Step 1: test: for aspect 16:9, 4:3, 9:16 and 9:19.5 the four court corners, the near baseline centre and a point 7 m above the net all satisfy `projectsInside`; the pose for `end = -1` is the mirror of `end = 1`.
- [x] Step 2–4: fail, implement, pass. Step 5: commit `feat(game): plain-shape renderer and court-fitting camera`.

### Task 8: Screens, HUD, sounds and game flow

**Files:** Create `src/ui/strings.ts`, `src/ui/ui.css`, `src/ui/screens.ts`, `src/ui/hud.ts`, `src/audio/sfx.ts`, `src/app/game.ts`; modify `src/main.ts`, `index.html`. Test `tests/flow.test.ts` (jsdom).

**Interfaces (produces):**
```ts
// game.ts
export type Screen = "title" | "setup" | "guide" | "match" | "paused" | "result"
export interface Settings { character: "ti-lua" | "anh-hai"; difficulty: Difficulty; format: "quick" | "full" }
export const createGame: (root: HTMLElement, opts?: { seed?: number; auto?: boolean; speed?: number; renderer?: Renderer | null }) => { screen: () => Screen; world: () => World | null; start: (s?: Partial<Settings>) => void; dispose: () => void }
```
Flow: title → (Đánh nhanh) setup with defaults Tí Lửa / Vừa / Đánh nhanh → guide on the first visit of this browser (remembered in `localStorage` key `sannha.guideSeen`) → match → result (Đánh lại, Đổi nhân vật, link "Muốn đánh thật? Tìm kèo trên Badminton Hub" to `/matches`). Pause: Esc or the pause button; also on `visibilitychange` to hidden. HUD: both names, points, games, game number, serving dot, grade callout (Chuẩn / Tốt / Sớm / Trễ / Hụt) for 0.7 s. HUD and controls never cover the centre of the court. Sounds (Web Audio, created on the first user gesture, muted switch in pause): hit scaled by speed, landing, whistle on point. `auto` lets an AI play the human's side; `speed` multiplies simulated time; both are for tests and capture and are read from `?auto=1&speed=8`.

- [x] Step 1: test with `renderer: null`: `start()` moves to `match`; with `auto` and `speed: 20`, advancing fake time ends on `result` with a winner shown; Đánh lại returns to `match` with 0–0; hiding the document during `match` gives `paused`; second `start` in the same browser skips `guide`.
- [x] Step 2–4: fail, implement, pass.
- [x] Step 5: `npm run build`; initial download (JS + CSS + fonts, gzip) reported and under 1.5 MB.
- [x] Step 6: commit `feat(game): screens, HUD, sounds and the match flow`.

### Task 9: Browser check and documents

**Files:** Create `src/game/playwright.config.ts`, `e2e/smoke.spec.ts`, `README.md`, `controls.md`, `licences.txt`, `TECHNICAL_NOTES.md`.

- [x] Step 1: `smoke.spec.ts`, projects desktop 1920×1080 and phone 390×844 with touch. Each: open, no console error, press Đánh nhanh and start, the canvas is not a single colour, a serve changes the shuttle position. Desktop: hold D for 0.5 s and the player's x grows. Phone: drag the stick and the player moves; tap Phông during the serve and a `hit` is recorded. With `?auto=1&speed=8` the result screen appears within 90 s. Rotate the phone viewport to 844×390 mid-match: the canvas fills the viewport and the buttons are inside it.
- [x] Step 2: run `npm run e2e`, fix until green.
- [x] Step 3: capture screenshots (title, setup, serve, rally, point, result) in both projects, look at each, fix overlaps and anything unreadable, capture again.
- [x] Step 4: write the four documents; `licences.txt` lists three, the two fonts and every dev-only tool that ships nothing.
- [x] Step 5: commit `test(game): browser smoke checks and game documents`.

## Outcome (2026-12-25)

All nine tasks are done on `game/san-nha-vertical-slice`. Tasks 6 to 9 went in as one commit rather than four, and tests were written alongside the code rather than strictly before it. Where the code differs from the interface blocks above, the code is right:

- Court helpers take an `End` (`1 | -1`, the half a player stands on), not a `Side`. `World.ends` maps one to the other and changes only at the next serve.
- `LaunchSpec` has three modes: `angle`, `flat` (lowest arc that clears the tape) and `speed`. The speed mode takes pace off until the arc clears the net instead of raising the elevation.
- Shot numbers after tuning: clear 41°, serve high 50°, drive 34 m/s to depth 5.7. `SPREAD` is 0.08 / 0.22 / 0.7 m.
- `AiParams` gained `hustle`. The AI keys its reaction on `World.flightStart`, not on `rallyHits`.
- The first-match guide is a panel over the match that closes on the player's first hit, not a separate screen. Default difficulty is "Dễ".
- Added beyond the plan: `swingWouldReach` and the on-court "press now" cue; the timing call-out is pinned above the player's head through `Renderer.screenPoint`.
- The camera fits key points up to 3.2 m high, so a high clear leaves the top of the frame for a moment; its shadow, landing ring and trail stay in view.

Contact is judged by reach around the stroke's ideal point at the moment the racket comes through, not by sweeping a sphere along an arc as spec 5.5 words it; `src/game/TECHNICAL_NOTES.md` ("Khác với bản thiết kế") says why the two agree for the player.

Review (one fresh reviewer over the three 1a commits, 2026-12-25) found no scoring or service bug and 34 points, fixed in the follow-up commit: arrow keys were swallowed on the setup screen; the AI's serve aim was dropped; a call-out survived into the next match; the scoreboard covered the opponent in phone landscape; touch controls could not come back after a key press; audio was never resumed; the board jumped to 0–0 when a game ended; the cue used one wind-up for all four buttons and the predicted path ran one step behind the shuttle. Nine tests that could not fail for the reason in their name were rewritten. Left as they are: the stick in the browser check is driven with synthetic pointer events, and focus on the setup screen starts on "Vào trận" so that Enter still starts a match in two presses.

Not verified by anyone: control feel with a person at the keyboard or on a phone, frame rate on a real device, in-app browsers.

## Not in this plan

Schoolyard scenery, the two characters and their animation, full sound, serving under `/san-nha/` with the web app, the impeccable pass on the game's screens: Đợt 1b. Stamina, jump smash, gamepad, key remapping, Hard AI: Đợt 2. Landing section: Đợt 3.
