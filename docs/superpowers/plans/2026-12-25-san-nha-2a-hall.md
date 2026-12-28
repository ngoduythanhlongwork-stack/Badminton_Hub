# SÂN NHÀ, Đợt 2a (nhà thi đấu) Implementation Plan

**Goal:** A second court to choose on the setup screen, a tournament hall with an umpire, a full house and tenser music, and two tournament players to choose beside the yard's two.

**Architecture:** The simulation is not touched: a venue changes only what is drawn and heard. `src/venue.ts` holds the one type. `render/scene/index.ts` builds the yard or the hall behind the same `Stage` interface, and the renderer swaps stages when the `View` names another venue. The hall's crowd is instanced (`render/scene/stands.ts`): three meshes a bank however many people. `audio/sfx.ts` keeps one set of recordings per venue and fetches a set when its court is first shown.

**Tech Stack:** as Đợt 1 (TypeScript strict, Vite, Three.js, Vitest, Playwright). No new dependency. Six new CC0 recordings.

**Spec:** the owner's request of 2026-12-25 (in Vietnamese, summarised): a new court option that is a professional competition court; two more characters; music that fits; on the professional court an umpire sitting at the middle, a bigger and louder audience, and more gripping music. Decisions D-30 and ADR-024 still bound the game.

**Execution:** native, in the session that wrote the plan. Branch `game/pro-arena`.

## Global Constraints

- D-30: no account, no API call, no stored score, no leaderboard; every request stays under `/san-nha`.
- The owner asked for the two characters to be two named, real, living players. I first built them with made-up names and said why (a real person's name or likeness on a marketing piece for a commercial product needs that person's licence). The owner then decided, the same day, that they carry the two real names. So: the names are the real players'; faces, builds and kit are invented, are nobody's likeness, and keep away from any national team's colours. Clearing the names with the players is the owner's to do and is not done.
- `src/sim` unchanged: the four characters differ in looks only, as the first two always have.
- Recordings only for crowd and music (owner's verdict on synthesized voices); CC0 only; no recognisable PA music, chants or commentary in a crowd recording.
- A visitor who never looks at the hall does not download the hall's sound.
- The camera is never among the seats, on any screen shape, with the camera fully tipped back.
- Vietnamese copy, English identifiers. Reduced motion: nobody bounces.

## Review Focus

1. Switching venue on the setup screen several times, then entering a match: one stage alive, nothing leaked, the right music.
2. A slow phone: about 2,000 spectators. The crowd must cost nothing between points and must not be drawn when behind the camera.
3. Ends change after a game: the umpire's arm goes to the end the winner is standing at, not to a fixed side.
4. Sound off, then on, in the hall: only the hall's set is fetched.
5. The setup panel with four characters and four groups on a 360 px wide phone: everything reachable.

## Tasks

- [x] `src/venue.ts`; `Settings.venue`; "Sân" group on the setup screen; preview of the picked court behind the menu (`ui/screens.ts`, `ui/strings.ts`, `app/game.ts`). Tests in `tests/flow.test.ts`.
- [x] Two characters: `ly-tong-vy`, `lam-dan` (`ui/strings.ts`, `render/character/looks.ts`, headband and swept hair in `rig.ts`); `FOE` pairs them. `tests/pose.test.ts` runs every build.
- [x] `render/scene/stands.ts`: instanced crowd, reactions by `Reaction`. `tests/stands.test.ts`.
- [x] `render/scene/arena.ts`: mat, net, boards, officials, umpire who watches the shuttle and signals the point, score in lights, lamps, screens. `tests/arena.test.ts`.
- [x] `render/index.ts`: stage swap on `View.venue`; `Stage.react(r, end)`.
- [x] `audio/sfx.ts`: sets per venue, `setVenue`, music hand-over, the hall's murmur, the hall's crowd. `tests/sfx.test.ts`.
- [x] `e2e/smoke.spec.ts`: a match in the hall. `e2e/shots.spec.ts`: hall pictures.
- [x] Docs: `TECHNICAL_NOTES.md`, `README.md`, `licences.txt`, Serena `services/game`.

## Outcome

Done on 2026-12-25, branch `game/pro-arena`. Not pushed: that waits for the owner's word.

**What the owner asked for and what exists.** A second court, "Nhà thi đấu", in a new "Sân" group on the setup screen; an umpire on a high chair at the net who follows the shuttle and signals each point, with a service judge and four line judges; 1,990 spectators on four banks (the yard has 15 pupils); the hall's own music, a murmur under the match, and recorded cheers, applause and roars that grow with the rally; two more characters, Lý Tông Vỹ and Lâm Đan, who play each other.

**Checks at the end** (figures in `src/game/TECHNICAL_NOTES.md`): `tsc` and `eslint` clean; unit tests pass; build ok; the game's Playwright suite passes on desktop and phone projects, with the six scenarios skipped by design; the web app's lint, typecheck, unit tests, build and its `game` + `landing` browser checks pass. 60 frames a second in both courts on the development machine. Hall sound measured by capture: no clipped samples.

**Review** (fresh reviewer agent on the first commit): no blocker. Fixed with tests: the bank behind the camera was always drawn, because the camera stands inside that bank's bounding sphere (now each bank's box is tested against the picture; 176k triangles instead of 229k on a wide screen, 101k instead of 227k on a tall one); every change of court left a shadow map undisposed; a hall download that failed was never asked for again and left the yard's tune playing in the hall; the hall's roar followed the visitor into the yard; the umpire's arm outlasted the pause after a point; `ease` exported for nobody. Tests strengthened: disposal is audited object by object for both courts, the umpire's head is checked against where the shuttle is, the browser check changes court twice and compares what the graphics card holds, and picks the court with the arrow keys.

**Left as it is, knowingly.**
- The one line that hands the winner's end to the stage (`render/index.ts`, `courtEnd(w, e.to)`) has no test of its own: unit tests cannot build the WebGL renderer.
- "Đánh lại" straight after a match point starts the new match while the stands are still up. The yard does the same.
- A phone that is slow because of the crowd is not helped by `render/quality.ts`, which only sheds pixels and shadows.
- One unit-test run of the whole suite failed one test while the machine was busy with a build and browser checks; the failing test was not captured, and four full runs after it passed. Unexplained.

**Not verified by anyone.** The owner played the hall on a desktop and on a phone and said it was fine; nobody has commented on the hall's sound specifically, and no frame rate was measured on a phone. The two real names are used without the players' permission; clearing that is the owner's to do before a public launch.

## Addendum: the dive save (same day)

After playing the hall on a phone the owner found shuttles dropping near the net too easy to miss and suggested giving the character more glide, like a diving save. This goes against the constraint above that `src/sim` stays unchanged; it is a deliberate change to the rules, asked for by the owner, and is its own commit.

- Rule: `DIVE` and `diveTo` in `sim/contact.ts`, used by `sim/world.ts` (`startStroke`, `resolveStroke`, `swingWouldReach`, `contactAfter`, `pressWouldDive`) and `sim/player.ts` (`Stroke.dive`, `stepPlayer`). A press at a low shuttle out of ordinary reach throws the body up to 1.5 m in the wind-up; never "Chuẩn"; 0.6 s on the floor afterwards, hit or miss.
- The computer player dives by the same rule; `AI[...].dive` keeps "Dễ" easy.
- Drawn in `render/character/pose.ts`; "Cứu cầu!" in the HUD.
- Tests: `tests/dive.test.ts` (where a dive goes, what it saves, what it costs, what it is not, the ring's promise, the net, the computer player, the pose).
- Follow-up, 2026-12-28. CI on PR #19 failed on two timeouts in `tests/assist.test.ts`: with dives saving late presses, the matches those tests play are about twice as long (the describe now has a 30 s limit and plays each set of matches once). Measuring that showed that a player who presses as the ring lights dives on a fifth of their hits, because the ring lights as soon as a dive could reach. A first fix (`0a574f6`) held the press whenever the player was running at the shuttle; the review found it turned clean saves into mistimed strokes when the feet did not get there. The rule now in `pressPlan` holds a press back from a dive only when the feet are sure to reach a clean stroke (`feetArrive`), and is never worse than giving the press at once in the review's sweep of directions and distances. It only brings the dives of a prompt presser from 21 to 17 in a hundred; more than that needs a change of rule, which is the owner's call. The review also got tests for the grade cap, for landing after a missed dive and when the point ends, and found the simulation rule itself clean. Figures and known limits in `TECHNICAL_NOTES.md`.
- Measured over 20 computer-versus-computer matches (table in `TECHNICAL_NOTES.md`). Not played by a person when this was written; the numbers are for the owner to tune by feel.
