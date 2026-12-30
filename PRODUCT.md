# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Player (primary).** Recreational (phong trào) badminton players in Vietnam, adults 18+, on a phone. They often act on the move or at the court: checking what game is on tonight, joining, calling the Host, checking in. Many have no established group and today rely on Facebook/Zalo groups.
- **Host.** The same account as a Player, after email verification, eligible onboarding and Admin approval to organize. Creates a match, leaves a contact for it, approves or rejects requests, confirms check-in, cancels. Hosts arrange the court outside the app.
- **Admin (internal).** Works on desktop: approves organizers, handles reports and moderation cases, manages account state and venues.
- **Court Manager (supporting).** Publishes venue information for assigned venues.

## Product Purpose

Let a badminton player answer "Tối nay có kèo nào phù hợp với tôi?" within about 30 seconds, then join, play, and rate, while giving Hosts enough control to fill and run a match reliably. The core loop is discover → evaluate → join → play → rate → better recommendations.

The pilot tests three hypotheses: players will join games with people outside their group; Hosts will run games here instead of only on Facebook/Zalo; explainable recommendations raise the chance of joining. Working pilot targets (not benchmarks): match view → join > 20%, fill rate > 60%, no-show < 10%, repeat within 30 days > 30%.

## Positioning

Promise: **"Muốn đánh cầu — luôn có kèo phù hợp."**

Instead of hunting for a game in Facebook/Zalo groups: matches are filtered by skill level, area and time; every recommendation states its reasons ("cùng trình độ", "cách 1,5 km", "đúng giờ bạn hay chơi"), never an unexplained percentage; Host and player reliability is visible before joining; the player reaches the Host directly to agree the place and the fee, and the app takes no part in the money (D-33). It is not a court-booking app.

## Operating Context

- Pilot area: Ho Chi Minh City (TP. Hồ Chí Minh). Distances, venue examples and map defaults assume HCMC.
- Players use mid-range Android phones outdoors and at courts; sessions are short and interrupted.
- The fee is information the Host publishes (D-33). Players and Hosts settle it between themselves, usually over Zalo or the phone; the app shows no payment account and no paid/unpaid state.
- Match times display in the venue's time zone; money is shown from integer minor units plus currency.
- Admin and moderation work happens at a desk.

## Capabilities and Constraints

- Backend: Go API with 74 `/api/v1` operations described in `docs/api/openapi.json`. Web: Next.js 16 PWA acting as a BFF; the browser never holds API tokens.
- Accounts: email + password with email verification; adults only; onboarding is explicit and resumable (level, experience, formats, style, usual times, area).
- Match lifecycle: DRAFT → OPEN → FULL → IN_PROGRESS → COMPLETED, or CANCELLED. Join is Instant or Approval Required; skill mismatch prefers a join request over a hard block.
- Joining and cancelling are never shown as done before the server confirms; a request is not a place; offline mode must never fake a join.
- Cancelling less than 6 hours before the start lowers a Player's reliability (D-22). The app decides nothing about refunds (D-33).
- The Host's contact is private: only players who have sent a request to that match see it, never guests, lists or notifications.
- Communication is match-scoped only; no general messenger. Notifications: in-app and email; push is deferred.
- Out of scope for the MVP: in-app court booking, any payment, deposit or refund tracking (D-33), wallet, social feed, clubs, coaches, tournaments, gamification beyond the four play badges of D-26 (no points, leaderboards, streaks or comparisons), complex rankings, QR check-in, waitlist, AI search.
- Terminology: "kèo" (a match), "Host" (match owner), "trình độ" (level bands Beginner → Competitive), "độ tin cậy" (reliability).

## Brand Commitments

- Name: **Badminton Hub**. Promise line as above.
- Voice: direct, clear, friendly Vietnamese; decision-relevant facts (time, venue, level, open slots, fee) before decoration.
- Must not look like: a generic court-booking app, a purple-gradient SaaS dashboard, or a gamified app.
- No logo, palette or typeface is committed. The green `#0b6e4f` on the placeholder page is not binding; the visual identity is delegated to the design work in the frontend plan (F1).

## Evidence on Hand

- Product documents: `docs/PRODUCT_BLUEPRINT.md`, `docs/PRD.md`, `docs/specs/` (spec 1.0, decisions D-01–D-25), `docs/api/openapi.json`.
- None yet: logo, photography, real venues or matches, testimonials, user counts, partner logos, press. Do not fabricate any of these; use clearly marked placeholders.

## Product Principles

1. Decide fast: a match card answers time, venue, distance, level, open slots and cost at a glance.
2. Trust is shown, not claimed: reliability, rules and the fee are visible before a commitment.
3. Server truth only: never show joined or cancelled before the server confirms.
4. Explain every recommendation in plain words.
5. One account, two hats: Player and Host flows live in the same app without a mode switch.

## Accessibility & Inclusion

WCAG 2.2 AA for key journeys. Mobile-first from 360 px wide with no horizontal scroll. Vietnamese copy throughout, with fonts that render Vietnamese diacritics. Light theme only for the pilot.
