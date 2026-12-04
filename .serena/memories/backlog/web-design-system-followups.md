# Web design-system follow-ups (from F1, 2026-12-04)

Found by the impeccable documenter/finish review on the landing build; none block F2.

- Primary action hover is a hard-coded `oklch(0.8 0.15 88)` in `src/web/app/(marketing)/page.tsx`; make it a token (`--shuttle-hover`) in `globals.css` and DESIGN.md.
- Stock shadcn `components/ui/button.tsx` conflicts with DESIGN.md (rounded-lg, 32px height, ring/50 focus). Theme it to the system (square corners, 48px touch height, global 3px focus outline) before the first form screen in F3.
- Barlow Condensed 600 is loaded in `app/layout.tsx` but unused; drop it to save a font file on mid-range phones.
- shadcn roles secondary/muted/input/destructive have no measured contrast; measure when first used.
- `npm run test` uses `--passWithNoTests` until F2 adds the first unit tests; remove the flag then.
- Landing links `/matches`, `/login`, `/register` 404 until F3/F5.
