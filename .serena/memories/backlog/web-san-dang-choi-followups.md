# Backlog: web — "Sân đang chơi" (F10b) follow-ups

Deferred P2/P3 from the F10b critiques (scratchpad critique-f10b-a.md / -b.md). Spec: docs/superpowers/specs/2026-12-08-san-dang-choi.md; rules in DESIGN.md "Illustration: Tách" and "The Drawn Fact Rule".

- P2 `components/matches/join-panel.tsx`: Tách keeps cheering/waiting while the cancel or withdraw panel, the late-cancel warning or an error is open. Hide the mascot when CancelFlow is open or an error shows.
- P2 `components/players/player-summary.tsx` ReliabilityStrip: "Người mới" always draws 3 dashed cells; it could fill `reliabilitySampleSize` of the 3 on public profiles.
- P2 `app/(app)/profile/page.tsx`: a brand-new player sees four "Chưa có 0/n" cards; consider a compact list until the first badge is earned.
- P2 `components/app/mascot-panel.tsx`: on phones the 128×96 drawing comes before the message; consider message first or a smaller tile.
- P3 `components/players/showcase-fields.tsx`: the avatar tile has no tile-level focus ring (only the radio's own ring).
- P3 ScoreBoard digits are CSS `content: attr()`: not selectable; check forced-colors mode.
- P3 badge plate "10" text (~14px at 72px) depends on the web font.
- Backend: no index for participations by player_id+status or matches by host_id (play history read is unbounded per account). Fine for the pilot; add if badges reads get slow.
