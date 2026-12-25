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
2. A slow phone: about 1,700 spectators. The crowd must cost nothing between points and must not be drawn when behind the camera.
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
- [ ] Docs: `TECHNICAL_NOTES.md`, `README.md`, `licences.txt`, Serena `services/game`.

## Outcome

Filled in when the work is verified.
