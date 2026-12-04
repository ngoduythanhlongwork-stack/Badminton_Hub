# Web design-system follow-ups (from F1, 2026-12-04; updated after F3)

Delete an item when done; delete this file when empty.

- Barlow Condensed 600 is loaded in `src/web/app/layout.tsx` but unused; drop it to save a font file on mid-range phones.
- shadcn roles `secondary` / `muted` have no measured contrast; measure when first used (`input` and `destructive` were themed and measured in F3).
- Support channel is unknown (ORG.md has no value). F3 removed a "Liên hệ hỗ trợ" promise from the locked-account message; add a real contact (email/Zalo/form) to auth errors once the user names one.
- `/matches` is a temporary page from F3 (honest "đang hoàn thiện" copy); F5 replaces it with the real list and must keep the `OnboardingPrompt` + `?onboarded=1` status added in F4.
- F4 critique, deferred: `/profile/edit` is one long page with Save only at the bottom and "Hủy" discards edits without asking (add per-section anchors from /profile or a sticky save bar on mobile, confirm on Hủy when dirty); at 1280 the profile/player/settings column leaves ~40% empty floor (try the 6fr/5fr floor grid on /profile from `lg`); "Người mới" (reliability) next to "Mới chơi" (level) may read as a skill judgement — watch in the pilot.
- Joining/creating a match while the profile is incomplete must send the player to `/onboarding?next=…` (plan F4 rule; the buttons arrive in F5/F6). `onboardingUrl(step, next)` in `lib/players/profile.ts` builds it.
