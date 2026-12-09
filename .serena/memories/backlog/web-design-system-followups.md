# Web design-system follow-ups (from F1, 2026-12-04; updated after F3)

Delete an item when done; delete this file when empty.

- Barlow Condensed 600 is loaded in `src/web/app/layout.tsx` but unused; drop it to save a font file on mid-range phones.
- shadcn roles `secondary` / `muted` have no measured contrast; measure when first used (`input` and `destructive` were themed and measured in F3).
- Support channel is unknown (ORG.md has no value). F3 removed a "Liên hệ hỗ trợ" promise from the locked-account message; add a real contact (email/Zalo/form) to auth errors once the user names one.
- F5 critique, deferred (see the F5 deviations in the frontend plan):
  - F3: at 360px the recommendations still sit above the time chips.
  - F7: area is a chip rail on /venues but a select in the /matches filter panel; it won't scale to 20+ districts. Use one pattern.
  - F12: decide where F6's join action sits on mobile. It should come after the Host summary and the court disclaimer ("trust before commitment").
  - F14: the match detail repeats the time in the header and the facts list.
  - F19: offer "Hợp trình độ của tôi" as a chip next to the time chips, not only inside the filter panel.
  - F27/F28: the featured tile has no Host record under a seam, and the "Court frame" is unused on /matches.
- Conflict, not decided: the landing page's illustrative match (`components/landing/demo-matches.ts`, `app/(marketing)/page.tsx`) shows the reason "Cách 1,5 km" and distances. The backend compares areas by name and computes no distance, and the app says "Cùng khu vực". Ask the user whether to change the landing copy.
- `getVenueAreas` (`lib/players/current.ts`) makes up to 10 API calls per render of /matches, /venues and onboarding. Fine for the pilot; replace it with a distinct-areas endpoint or a cache when venues grow.
- Local dev databases fill up with E2E residue: "Khu E2E …" areas and "Kèo số NN" matches. It shows in the area select and the unfiltered list. A dev reset needs `docker compose down -v`, which requires the user's authorisation.
- F4 critique, deferred: `/profile/edit` is one long page with Save only at the bottom and "Hủy" discards edits without asking (add per-section anchors from /profile or a sticky save bar on mobile, confirm on Hủy when dirty); at 1280 the profile/player/settings column leaves ~40% empty floor (try the 6fr/5fr floor grid on /profile from `lg`); "Người mới" (reliability) next to "Mới chơi" (level) may read as a skill judgement — watch in the pilot.
- F10 critique, deferred (see the F10 deviations in the frontend plan):
  - F6: no "Quay lại báo cáo" from an account opened from a case, and no related-cases list on an account.
  - F10: there is no "Bạn đang xử lý (n)" on /admin and no "next case" after a decision.
  - F11: no lookup of an account by email or name, and no venue name/area filter.
  - F12: the account page has no player summary (level, reliability, matches).
  - F24: a player case's preview shows only the name.
  - F27: the venue price field has no "= 120.000 ₫" echo.
  - F34: no preset reasons for decisions or rejections.
  - B8: the venue form focuses the first invalid field only, with no count.
- F11 audits, deferred (2026-12-09; fixed in F11: admin focus ring on the current chip, chip-row focus clipping, the full-match note inside the `<ul>`, the room composer covering focus at short heights, the venue CTA overflowing at 360px, a bad `/venues` cursor giving 500):
  - Host/Admin: required fields are not marked; the manage page loads in a waterfall; the panel question is a `<p>`, not a heading; the "Đã rời" group has no heading; the time-zone note is not tied to its field; the metrics scroller is not focusable.
  - Player: `/profile/edit` and `/settings` FormStatus does not take focus; the review form shows its error at the top while focus stays at the bottom; copying the account id fails silently; the settings switch loses focus on toggle.
  - Public: `getVenueAreas` cost (above) and the "Cách 1,5 km" landing conflict (above) were raised again.
- Joining/creating a match while the profile is incomplete must send the player to `/onboarding?next=…` (plan F4 rule; the buttons arrive in F5/F6). `onboardingUrl(step, next)` in `lib/players/profile.ts` builds it.
