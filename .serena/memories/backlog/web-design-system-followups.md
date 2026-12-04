# Web design-system follow-ups (from F1, 2026-12-04; updated after F3)

Delete an item when done; delete this file when empty.

- Barlow Condensed 600 is loaded in `src/web/app/layout.tsx` but unused; drop it to save a font file on mid-range phones.
- shadcn roles `secondary` / `muted` have no measured contrast; measure when first used (`input` and `destructive` were themed and measured in F3).
- Support channel is unknown (ORG.md has no value). F3 removed a "Liên hệ hỗ trợ" promise from the locked-account message; add a real contact (email/Zalo/form) to auth errors once the user names one.
- `/matches` is a temporary page from F3 (honest "đang hoàn thiện" copy); F5 replaces it with the real list.
