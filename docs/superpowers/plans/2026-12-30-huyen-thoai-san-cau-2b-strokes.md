# HUYỀN THOẠI SÂN CẦU, Đợt 2b (cú đánh đúng nút, nhảy đập, hai nhân vật nữ) Implementation Plan

**Goal:** Each of the four buttons always gives its own kind of shot, the player jumps for a smash by themselves, two women join the four characters, and Đợt 2 is closed with its two reports.

**Architecture:** The shot a button gives is decided in `sim/contact.ts` (`resolveShot`) and its flight in `sim/ballistics.ts` (`solveLaunch`); both change. A jump is one number on the stroke (`Stroke.lift`): it raises the point the racket is judged against and the height it may reach, and nothing else. The drawn body already rises by whatever the arm is short, so the renderer needs no new animation. A character is a row in `ui/strings.ts` and a `Look` in `render/character/looks.ts`; the rig learns two hair styles and a skirt.

**Tech Stack:** as before (TypeScript strict, Vite, Three.js, Vitest, Playwright). No new dependency, no new asset.

**Spec:** `docs/superpowers/specs/2026-12-25-san-nha-game-design.md` §6, as cut down by the owner on 2026-12-30 (recorded there in this change).

**Execution:** native, in the session that wrote the plan. Branch `game/auto-strokes`.

## Global Constraints

- The owner's decisions of 2026-12-30, in their words summarised: no new buttons (no backhand key, no jump key, no sprint key): the character picks backhand and jump by the situation; "press Ngang and it is a drive, press Đập and it is a smash, press Bỏ nhỏ and it is a drop"; no Hard opponent, no gamepad, no key rebinding, no H or F3 keys in this round; no graphics menu: one tuned setting that does not cost smoothness; two more characters, both women.
- My call, not the owner's words: stamina and sprint are left out. Sprint needs a button, and stamina without it only slows the player down in long rallies, which works against "simple and easy to play". Flagged in the hand-over.
- D-30 as amended by D-32 still holds: no account, no API call, no stored score, no leaderboard.
- The four characters differ in looks only; so do the two new ones. The two women carry made-up names and are nobody's likeness.
- The owner's earlier priority stands: play must stay at least as smooth as before. Frame time is measured again.
- Vietnamese copy, English identifiers. Reduced motion is unchanged.

## Review Focus

1. A drive or a smash pressed at a shuttle near the floor, close to the net: it must clear the tape and must not come out as a lob.
2. A smash pressed at a shuttle that is high when the racket arrives: the jump must not turn a clean hit into a miss, and the press-now ring and the held press must agree with the stroke to the step.
3. A drive from the back line: flat over the net, in court, and not so fast the opponent cannot answer it.
4. Two computer players must still finish a match, with most points decided in play, and "Vừa" still clearly stronger than "Dễ".
5. Six characters on the setup panel of a 360 px wide phone: every one reachable.

---

### Task 1: The button decides the shot

**Files:** `src/game/src/sim/contact.ts`, `src/game/src/sim/ballistics.ts`, `src/game/src/sim/shots.ts`; tests `tests/contact.test.ts`, `tests/ballistics.test.ts`.

- [ ] Tests first: `resolveShot("smash", h, d)` is `"smash"` from 2.0 m up and `"drive"` below, never `"lift"`; `resolveShot("drive", h, d)` is always `"drive"`. Over a grid of contact heights 0.3–2.8 m and depths 1.2–6.5 m, every drive clears the tape, lands in court and peaks no higher than 3.2 m; a lift from the same point peaks at least 2 m higher. A drive from 5 m back at 1.4 m crosses the net less than 0.8 m above the tape.
- [ ] `solveLaunch`, speed mode: when the full-pace arc does not clear the tape, raise the arc in 2° steps (pace falls to whatever still reaches the spot) until it does, with no upper limit of 28°. New optional `flatten: { over, speed }`: when the full-pace arc crosses more than `over` above the tape, add pace up to `speed` until it does not.
- [ ] `SHOTS.drive.launch` gets `flatten`; `resolveShot` loses the two lift fall-backs.
- [ ] After review (2026-12-30): the drive grid in the tests runs from 0.35 m to 7.9 m from the net with every held direction; `shotTarget` sends a drive dug out from right under the net only just over it (`DIG`) and never further than a flat shot carries (`DRIVE_RUN`, 10.8 m, applied after the scatter); the drive's top pace is 44 m/s, under a smash's; the arc is raised 8° at a time and then halved, up to 86°; the soft shots try every fifth arc first and the trial flights keep no path, with the same answers as before.
- [ ] After the second blind play test (2026-12-30): a mistimed soft shot keeps 92 to 106 % of its pace (`mishitPace`) where it lost up to a fifth and went into the net nearly every second time; no shot is aimed nearer the net than 0.3 m; the setup panel's two buttons stay at the foot of the screen.

### Task 2: The jump smash

**Files:** `sim/contact.ts` (`JUMP`, `liftFor`, `idealPoint(…, lift)`, `judgeContact(…, top)`), `sim/player.ts` (`Stroke.lift`), `sim/world.ts` (`startStroke`, `resolveStroke`, `contactAfter`, `swingWouldReach`, `launch`), `sim/swing.ts`, `sim/ai.ts` (`makePlan` looks higher once it has chosen a smash), `render/character/pose.ts` (`leap`); tests `tests/world.test.ts`, `tests/assist.test.ts`, `tests/match.test.ts`, `tests/pose.test.ts`.

**Interfaces:** `JUMP = { from, lift, lock, pace }`; `liftFor(action: Action, meetY: number): number` is `JUMP.lift` for a smash at a shuttle at or above `JUMP.from`, else 0. `Stroke.lift: number` is set when the stroke starts and read when it resolves.

- [ ] Tests first: a smash pressed for a shuttle 3.3 m up is a hit and its stroke has `lift > 0`; the same press with any other button is a miss (above standing reach); a jumped smash leaves the racket faster and lands shorter than a standing one from the same spot; the player's feet are held for `JUMP.lock` after it; `pressPlan` and the stroke agree for a smash at a high shuttle (the held press is a clean hit); the drawn pelvis is clearly higher at contact in a jumped smash than in a standing one.
- [ ] Implement as in Interfaces. A dive and a jump never meet: a dive is for the low family only.

### Task 3: Two women

**Files:** `ui/strings.ts` (`CHARACTERS`, `FOE`), `render/character/looks.ts` (`LOOKS`, `Look.hairStyle` gains `"ponytail" | "bob"`, `Look.skirt?`, `Look.lashes?`), `render/character/rig.ts`, `ui/ui.css` if the panel needs it; tests `tests/flow.test.ts`, `e2e/smoke.spec.ts` or `e2e/closeups.spec.ts`.

- [ ] `ut-mai` (Út Mai) and `chi-sen` (Chị Sen), each other's opponent. Tests: the setup screen offers six characters; picking Út Mai puts Chị Sen across the net; every `CharacterId` has a look, a name and an opponent who names it back.
- [ ] Look at both in close-up in the yard and the hall, front and back, at desktop and phone sizes; fix what the picture shows.

### Task 4: Close Đợt 2

- [ ] `src/game/controls.md`, `README.md`, `TECHNICAL_NOTES.md`; spec §6 marked with what was built, what the owner dropped and what I left out.
- [ ] `src/game/PERFORMANCE_REPORT.md` from the perf spec and the uncapped measure; `src/game/QA_REPORT.md` from the second blind play test by a fresh agent and from the checks.
- [ ] Baseline: game lint, typecheck, unit tests, e2e; web lint, typecheck, build.
