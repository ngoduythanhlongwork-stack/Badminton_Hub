# Backlog: video analysis follow-ups (web)

Feature: experimental "Phân tích video" under the profile (PRD D-28 and D-29, ADR-022 and ADR-023). Spec: `docs/superpowers/specs/2026-12-24-video-analysis-design.md`. Code: `src/web/lib/analysis`, `src/web/components/analysis`, `src/web/app/(app)/profile/analysis`.

## Waiting on the owner
- Confirm or reverse D-28, D-29 and the AGENTS.md guardrail wording. The owner asked for the feature and for the shuttle path in so many words, but skipped the question round, so the choices marked "(tự quyết)" in the spec are not reviewed yet.
- Whether results should be wiped at logout (today they stay in IndexedDB; the app only shows an account its own).

## Built on 2026-12-24 (second slice): shots
- `lib/analysis/shuttle.ts`: frame differencing on a 640 px luma picture, spots on people dropped, flights linked with a constant-velocity gate, a shot = a flight from one player to a player across the net. `pipeline.ts` `readShots` plays the clip once, muted, and reads every frame (`requestVideoFrameCallback`).
- The court draws a shot as a straight dashed yellow line between the two players (one camera gives no height), with a shuttle marker; each player has a count and a list of their shots.

## Not built
- Higher recall for shots: on the test rallies a little over a third to a half of the real shots are read (checked against a synchronised top view). Joining broken flight pieces was tried and removed: it joined a shot to the next one as often as not. A learned shuttle detector (TrackNet-style) is the likely next step.
- Landing points, shuttle height, stroke types (smash, drop, clear), rallies and scores.
- Saving results to the account (API, table, retention policy), attaching an analysis to a completed match.
- Automatic court detection; a magnifier for marking corners on a phone.
- Remarks that use shots (today remarks use positions only).

## Known weak spots
- A bystander who stays within about 1 m of the lines can be followed while a real player is hidden (`tracking.ts`; tracking only starts from people inside the lines). No self-correction.
- Far-half depth error up to about 1 m; far pair seen 88–93% of a 40 s test clip.
- Pass 1 is about real time on a desktop CPU for 1080p; pass 2 takes the clip's own length (it halves the playback speed when frames are missed). Not measured on phones, Safari (needs `requestVideoFrameCallback`; without it shots are skipped and the result says so), or long-GOP 4K phone clips. A hidden tab pauses pass 2.
- The last shot of a rally is often doubtful: the shuttle's fall near a player can read as a shot to that player.
- When the shuttle arrives between two partners the receiver is decided by under a pixel: marking the corners a little differently can name the other partner for the same clip (seen on a test rally, 2026-12-24).
- `pipeline.ts` (`readClip`, and the playback loop of `readShots`: pace halving, hidden-page pause, watchdog, the "too few frames read" refusal) has no unit tests; it is covered by hand runs in Chrome only. `shuttle.ts` (spots, linking, the three-frame reader, shots) is unit-tested.
- Not measured: how many free spots a frame has in a hall with several courts in view (test clips: 1 on average, 6 at most; a frame with more than 40 is skipped).
- `cropFor` keeps only 6% of the frame below the near baseline: a near player far behind the baseline may have their feet cut off.
- `DESIGN.md` does not describe the analysis screens. `Analysis.corners` is stored but unused.
- E2E never runs the detector or the shot reader on a real clip (needs the 20 MB model and real footage); the seeded record carries four shots.

## Local testing notes
- Test footage used locally only (licence unspecified, never commit): the Drone_BD_ControlArea dataset's back-view doubles clips; its top-view clips of the same rallies give the true shots (a net crossing = a shot).
- Playwright's bundled Chromium has no H.264; use `channel: "chrome"` or a WebM for a real run.
- E2E needs an API started with `TRUSTED_PROXY_CIDRS=127.0.0.0/8` (else every test account counts against one source: 10 registrations an hour) and `DATABASE_URL` in the test runner's environment (spirit TC9/TC10 end a match through the fixture).
