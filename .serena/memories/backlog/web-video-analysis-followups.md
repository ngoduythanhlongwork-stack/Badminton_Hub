# Backlog: video analysis follow-ups (web)

Feature: experimental "Phân tích video" under the profile (PRD D-28, ADR-022). Spec: `docs/superpowers/specs/2026-12-24-video-analysis-design.md`. Code: `src/web/lib/analysis`, `src/web/components/analysis`, `src/web/app/(app)/profile/analysis`.

## Waiting on the owner
- Confirm or reverse D-28 and the AGENTS.md guardrail wording. The feature was built at the owner's request with the question round skipped, so the choices marked "(tự quyết)" in the spec are not reviewed yet.
- Whether results should be wiped at logout (today they stay in IndexedDB; the app only shows an account its own).

## Not built
- Shuttle flight path and landing points (the owner's original idea included it). Needs a shuttle detector (TrackNet-style) and a height estimate; one camera cannot place an object that is off the floor.
- Saving results to the account (API, table, retention policy), attaching an analysis to a completed match.
- Automatic court detection; a magnifier for marking corners on a phone.
- Stroke-level and rally-level remarks.

## Known weak spots
- A bystander who stays within about 1 m of the lines can be followed while a real player is hidden (`tracking.ts`; tracking only starts from people inside the lines). No self-correction.
- Far-half depth error up to about 1 m; far pair seen 88–93% of a 40 s test clip.
- Reading is about real time on a desktop CPU for 1080p; not measured on phones, Safari, or long-GOP 4K phone clips. A background tab may slow or stall reading.
- `cropFor` keeps only 6% of the frame below the near baseline: a near player far behind the baseline may have their feet cut off.
- `DESIGN.md` does not describe the three new screens.
- E2E never runs the detector on real players (needs the 20 MB model and a real clip); checked by hand in Chrome.

## Local testing notes
- Test footage used locally only (licence unspecified, never commit): the Drone_BD_ControlArea dataset's back-view doubles clips.
- Playwright's bundled Chromium has no H.264; use `channel: "chrome"` or a WebM for a real run.
