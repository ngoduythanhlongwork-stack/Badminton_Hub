---
name: Badminton Hub
description: "Muốn đánh cầu — luôn có kèo phù hợp." Recreational badminton matchmaking, drawn as a court seen from above.
colors:
  court: "oklch(0.42 0.075 168)"
  court-deep: "oklch(0.34 0.065 168)"
  court-ink: "oklch(0.99 0.005 168)"
  court-muted: "oklch(0.88 0.03 168)"
  line: "oklch(1 0 0)"
  floor: "oklch(0.95 0.01 160)"
  card: "oklch(1 0 0)"
  border: "oklch(0.86 0.015 160)"
  ink: "oklch(0.22 0.02 165)"
  ink-muted: "oklch(0.43 0.02 165)"
  shuttle: "oklch(0.84 0.15 88)"
  shuttle-hover: "oklch(0.8 0.15 88)"
  shuttle-ink: "oklch(0.22 0.03 80)"
  input: "oklch(0.6 0.015 160)"
  destructive: "oklch(0.53 0.2 27)"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(2.75rem, 4.4vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.98
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1
  numeral:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  action:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1
  body-lg:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
  caption:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  none: "0px"
  md: "6px"
spacing:
  gutter-mobile: "16px"
  gutter: "32px"
  tile: "14px"
  tile-featured: "20px"
  stack: "24px"
  section: "80px"
  section-lg: "112px"
  container: "1344px"
components:
  button-primary:
    backgroundColor: "{colors.shuttle}"
    textColor: "{colors.shuttle-ink}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.shuttle-hover}"
  button-court:
    backgroundColor: "{colors.court}"
    textColor: "{colors.court-ink}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "48px"
  button-court-hover:
    backgroundColor: "{colors.court-deep}"
  button-outline-on-court:
    textColor: "{colors.court-ink}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "48px"
  match-tile:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "{spacing.tile}"
  match-tile-featured:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "{spacing.tile-featured}"
  slot-badge:
    backgroundColor: "{colors.shuttle}"
    textColor: "{colors.shuttle-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "4px 8px"
  reason-chip:
    backgroundColor: "{colors.floor}"
    textColor: "{colors.court}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "4px 8px"
  button-outline:
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "48px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "48px"
  form-alert:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "16px"
  nav-link-on-court:
    textColor: "{colors.court-ink}"
    typography: "{typography.label}"
    padding: "8px 12px"
  time-chip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "44px"
  time-chip-current:
    backgroundColor: "{colors.court}"
    textColor: "{colors.court-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "44px"
  match-facts:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "16px 20px"
---

# Design System: Badminton Hub

## Overview

**Creative North Star: "Mặt sân" (the court surface)**

Every surface is a badminton court seen from above, or the pale hall floor around it. Court-mat green is laid as whole regions, not as cards or gradients, and it is ruled with exact white court markings at true BWF proportions (1340 × 610). Things a player acts on sit on the court like floor stickers: flat white tiles with square corners. The cork of the shuttle supplies the one warm colour, and it marks only what the player should do next or what is still open.

The system is dense with facts and sparse with ornament. Time, venue, distance, level, open slots and fee come first, set in a condensed marking face so numbers read at a glance on a mid-range phone outdoors; everything that is read rather than scanned is set in a Vietnamese-native humanist sans. Depth comes from paint and contrast, never from shadow. Motion is a single authored moment (the lines are painted, the shuttle flies to the game that fits) and otherwise stays out of the way.

The pilot ships a light theme only. Token names are semantic (`court`, `floor`, `ink`, `shuttle`) so a dark theme can be added later without renaming. The landing `/` is the first expression of the world; product surfaces after it (auth, match search, payments, Host tools, admin) are Operate-mode screens that inherit the tokens, the type pair, the square corners, the flat tiles and the single shuttle accent, and use court lines sparingly as structure.

**Key Characteristics:**
- Court-mat green as whole regions, ruled with white court lines at true proportions.
- One accent only: shuttle-cork yellow, for the primary action, open slots and the recommended match.
- Flat white tiles with square corners, like floor stickers on the mat.
- Barlow Condensed for markings and numerals; Be Vietnam Pro for every line of reading text.
- No shadows, no gradients, no radius on tiles or actions.
- Vietnamese product copy; illustrative data always labelled "Ví dụ minh họa".

## Colors

A cool court green and its pale floor, warmed by a single shuttle-cork yellow.

### Primary
- **Court Mat Green** (`court`, ≈ #175a45): the playing surface. Whole sections (hero, terms, closing) and the Host action button; also the colour of check icons and reason-chip text on white. It maps to the shadcn `primary` role and to the browser `themeColor`.
- **Under-Net Shade** (`court-deep`, ≈ #074231): the net's mesh band and the hover state of court-coloured buttons.

### Secondary
- **Shuttle Cork** (`shuttle`, ≈ #f3c443): the one accent. Primary action ("Tìm kèo"), open-slot badges ("Còn 2/8 chỗ"), the 3px outline of the recommended match, the focus ring on court sections, text selection, the shuttle's dashed flight path and cork. Maps to the shadcn `accent` role.
- **Cork Ink** (`shuttle-ink`, ≈ #22190a): text and icons set on shuttle yellow (10.6:1).
- **Pressed Cork** (`shuttle-hover`): the hover state of shuttle buttons, a step darker at the same hue.

### Neutral
- **Court Paint** (`line`, white): court markings, the net's tape and posts, 2–3px rules and outline-button borders inside court sections.
- **Court Ink** (`court-ink`, ≈ #f9fdfb): headlines and primary text on court (7.9:1).
- **Court Muted** (`court-muted`, ≈ #c5ded4): supporting text and captions on court (5.7:1).
- **Hall Floor** (`floor`, ≈ #e9f1ec): the page background off the court, and the fill of reason chips inside white tiles.
- **Tile White** (`card`, white): match tiles, the roster panel, popovers.
- **Floor Seam** (`border`): 1px dividers inside tiles and around white panels on the floor.
- **Ink** (`ink`, ≈ #121e18): body text on floor and white (14.9:1 on floor).
- **Ink Muted** (`ink-muted`, ≈ #46534d): secondary text, end times, metadata (7.0:1 on floor, 8.1:1 on white).

- **Field Edge** (`input`): the 1px border of text inputs, darkened to reach 3:1 against floor and white (WCAG 1.4.11).
- **Fault Red** (`destructive`): field errors, the 2px border of an invalid input and the border and icon of an error alert. Always paired with words and an icon, never colour alone.

The shadcn roles `secondary` and `muted` are defined in `src/web/app/globals.css` but no shipped surface uses them yet; measure their contrast when one does.

### Named Rules
**The One Cork Rule.** Shuttle yellow is the only accent and it always means "act here" or "still open": the primary action, open slots, the recommended match, focus on court. It is never decoration, never a background region, and no second accent hue is introduced.

**The No-Rank Colour Rule.** Skill levels share one palette: the court drawing and the word tell the six bands apart, colour never ranks anyone. The cork-yellow head of Tách is the shuttle's cork, so it sits inside the One Cork Rule.

**The Court-Or-Floor Rule.** A region is either court (green, with `court-ink` text and the yellow focus ring) or floor (pale, with `ink` text and the ink focus ring). White tiles sit on either. Text on court never uses `ink`; text on floor never uses `court-ink`.

## Typography

**Display Font:** Barlow Condensed 600/700 (`--font-display`, latin + vietnamese subsets via next/font)
**Body Font:** Be Vietnam Pro 400–700 (`--font-text`, latin + vietnamese subsets via next/font)

**Character:** The condensed face is the court's painted markings: tall, tight, numeric, read from across the hall. The humanist sans is the voice of the app: Vietnamese-native, with diacritics designed in rather than bolted on.

### Hierarchy
- **Display** (700, 2.625rem mobile → 3.75rem from 640px → clamp(2.75rem, 4.4vw, 5rem) from 1024px, line-height 0.98, max 16ch): the single h1 promise, painted over the court lines.
- **Headline** (700, 2.25rem → 3rem from 640px, line-height 1): section h2s; the closing question goes one step larger (3rem → 3.75rem).
- **Title** (700, 1.875rem, line-height 1): term labels in the lanes; roster header at 1.5rem.
- **Numeral** (700, 1.5rem compact tile / 2rem featured tile, 2.25rem from 640px / 2.5rem → 3rem explained tile, tabular figures): match start and end times; the end time is set in `ink-muted`.
- **Action** (700, 1.25rem): labels on 48px action buttons.
- **Body large** (400, 1.125rem, line-height 1.375–1.625, 34–60ch): section support copy and term explanations.
- **Body** (400–600, 0.9375rem–1rem): tile facts, nav links (600), list items.
- **Label** (500–600, 0.875rem): slot badges, reason chips, statuses, Host record.
- **Caption** (500, 0.8125rem): "Ví dụ minh họa" labels on court.

Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

### Named Rules
**The Markings Rule.** Barlow Condensed is for markings only: headlines, numerals, action labels and the wordmark. Every sentence a person reads is Be Vietnam Pro. Times and money in tiles use tabular figures.

## Layout

Mobile-first from 360px with no horizontal scroll. Content sits in a centred container capped at 1344px (84rem) with 16px side gutters, 32px from 640px. Breakpoints are Tailwind's defaults (640 / 768 / 1024 / 1280).

The court is a real grid, not a backdrop. Below 1024px a court stands in portrait as two half courts with the net between them, each capped at 34rem; from 1024px it lies landscape at the true 1340:610 aspect ratio, and its columns (76 / 396 / 198 / 198 / 396 / 76) and rows (46 / 259 / 259 / 46) are the court's own zones, so content is placed into service courts and alleys through subgrid. Extra tiles appear by width (640px and up on mobile, 1280px and up on desktop) instead of shrinking.

Vertical rhythm: sections 80px top and bottom, 96–112px from 1024px; 24px between a section's stacked blocks; 16px between tiles; 40–64px between a section's two columns. Floor sections use asymmetric two-column grids (4fr / 7fr, 6fr / 5fr); court sections stack full width with lanes divided by 3px white rules.

## Elevation & Depth

The system is flat. There are no box-shadows anywhere. Depth is conveyed by paint: white tiles on green, white panels with a 1px seam on the floor, and the recommended match lifted only by a 3px shuttle-yellow outline. Text set over court lines carries a court-coloured backing so it covers the paint beneath, as a painted logo does.

### Named Rules
**The Floor Sticker Rule.** Tiles lie on the surface; they never float. Emphasis is an outline or a colour, never a shadow or blur.

## Shapes

Square corners everywhere a person reads or acts: tiles, panels, action buttons, slot badges, reason chips (0px). The only round forms are native to the court: the net posts, the shuttle's cork (including Tách's head) and racket heads in drawings. Court lines are 2–3px white strokes with square caps that do not scale with the drawing; the net is a 10–12px mesh band with a 2px white tape. The shuttle's flight is a 2.5px dashed path (2 on, 9 off) with round caps.

The shadcn base radius (`--radius`, 6px) is used only by text inputs, so a field reads as a place to type rather than a marking to press. Buttons, alerts and tiles stay square.

### Named Rules
**The True Proportions Rule.** Court markings are drawn at BWF proportions from `src/web/components/landing/court-lines.tsx`, never as arbitrary stripes. On Operate screens the court is structure (a header band, a section frame, a 3px rule between lanes), used sparingly; it is never a background texture behind forms or data.

**The Drawn Fact Rule.** On an Operate screen every decorative drawing redraws a fact the API returned or a state the server confirmed: the level as court lines, the level range as a ruler, places as seats, the match count on a flip board, reliability by outline. The words always stay beside it and the drawing is `aria-hidden` and adds no text, so screen readers read exactly what they read before.

## Components

### Buttons
Big, square, condensed: a painted marking you can press.
- **Shape:** square corners (0px), 48px tall, 20px side padding, Action type, optional trailing lucide arrow at 20px.
- **Primary:** shuttle yellow with cork ink ("Tìm kèo"). One per view region.
- **Court:** court green with court ink, for a strong action on the floor ("Đăng ký để tổ chức kèo"); hover deepens to `court-deep`.
- **Outline on court:** transparent with a 2px white border and court-ink label ("Đăng ký" next to the primary); hover tints with court ink at 12%.
- **Outline on floor:** transparent with a 2px ink border and ink label, for a secondary action beside or after a form ("Gửi lại email xác minh", "Gửi lại liên kết", "Quay lại", "Đăng xuất" in Cài đặt).
- **Small:** 40px tall, for a secondary action inside an alert or a header.
- **Pending:** a submit button is disabled while its action runs and its label says what is happening ("Đang đăng nhập…").
- **Hover / Active:** background shifts over 150ms; pressing moves the button down 1px.
- **Focus:** global 3px outline at 3px offset in `ink` on floor, `shuttle` on court.

### Chips
- **Slot badge:** shuttle fill, cork-ink label type, 4px × 8px padding (6px × 2px in compact tiles), square. States open capacity: "Còn 2/8 chỗ".
- **Reason chip:** floor fill, court-green label with a 14–16px lucide check, square. Plain-word reasons only ("Cùng trình độ", "Cùng khu vực", "Đúng giờ bạn hay chơi"). The backend compares areas by name and computes no distance, so the app never says "gần bạn" or "Cách … km" (the landing page's illustrative tile still shows a distance; flagged for review). Compact tiles show the first two reasons in API order plus "+n lý do khác" in `ink-muted`; the featured tile shows all of them.
- **Time chips** (`components/matches/match-filters.tsx`): square 44px links Hôm nay / Ngày mai / Cuối tuần / Tất cả; the current one is court-filled with `aria-current`, the others white with a 1px `input` border. Below 640px they are four equal cells in one row (0.875rem), so the current chip is never scrolled off screen.
- **Active filter chip:** white with a 1px border, the value in 600 weight and a lucide X; the link removes that one filter and says so to screen readers ("…: bỏ lọc").

### Cards / Containers
- **Match tile (compact):** white, square, 14px padding; time numeral, district and distance, format and level, slot badge and fee on one row.
- **Match tile (featured):** white, square, 16px → 20px padding, 3px shuttle outline; adds icons (map pin, users), reason chips and the Host's record under a 1px seam.
- **Explained tile:** the featured tile at reading size (20px → 28px padding), each reason beside its explanation in a ruled list.
- **Panel on floor:** white with a 1px `border` seam, 20–24px padding; header and footer ruled with 2px court green (the roster).
- **Court frame:** a court-green panel with a 2px white inner border inset 10–16px, framing one tile.

### Forms
- **Field:** label (Label type) above, 48px input below with a 6px radius, 1px `input` border on white; hint in `ink-muted` under it. Label, hint and error are tied to the input with `aria-describedby`.
- **Error:** the input takes a 2px `destructive` border and `aria-invalid`; the message replaces the hint in `destructive` text. Client checks run on blur and on submit; the server's answer is final.
- **Password:** a 48px show/hide toggle inside the field's right edge (lucide eye, `aria-pressed`).
- **Alert:** a white block with a full 1px `destructive` border and a lucide alert icon, `role="alert"`, focused after a failed submit. A follow-up action (resend) sits inside it. No coloured side bar.
- **Status:** the same block with a `court` border and a check icon, `role="status"`, for confirmations ("Bạn đã đăng xuất.", "Đã gửi lại email xác minh.").
- **Text link:** court green, 600 weight, underlined at 4px offset, at least 24px tall; hover deepens to `court-deep`.
- **Choice tiles:** a question with fixed answers is a `fieldset` whose legend is the question; hint or error sits under the legend, before the answers, so a long list cannot push it out of sight. Each answer is a square white tile (1px `input` border, ≥48px, the whole tile is the tap target) holding a native radio or checkbox in `accent-court`, the label in 600 weight and an optional one-line description in `ink-muted`. The chosen tile takes a court border plus a 1px court outline drawn inside it, so nothing shifts. A missed question is said once under the legend with a lucide alert icon; the tiles stay neutral.
- **Date of birth:** three numeric boxes Ngày / Tháng / Năm (72px, 72px, 96px, centred tabular figures, `bday-*` autocomplete) in a fieldset; no calendar picker. Locked after onboarding: shown as text with the reason.
- **Switch:** a setting that applies at once is a submit button with `role="switch"` and `aria-checked` (56×32 with a 2px border: court fill and a court-ink square thumb when on, white with an `ink-muted` border and thumb when off), the word Bật/Tắt under it inside the card; the result is announced with a status line. Works without JavaScript as a form post.
- **Step progress:** "Bước n trên 4: <tên bước>" in 600 weight above four 3px segments (court when reached, `border` otherwise) with the step names under them from 640px. The step heading takes focus on each step.

### Page frame
- **Page title** (`components/app/page-title.tsx`, `PageTitle`): the single h1 of an app or auth page, Barlow Condensed 700 at 2.5rem, line-height 1, `ink`. Extra classes only for spacing or wrapping; `ref` and `tabIndex` pass through for pages that focus their title. A match's or venue's own name is larger (2.25rem → 2.75rem, line-height 1.05, balanced, breaks anywhere).
- **Not found** (`components/app/not-found-panel.tsx`, `NotFoundPanel`): inside the app frame, a 40rem column with the page title ("Không tìm thấy kèo"), one sentence on the likely reason in `ink-muted`, and one court button back to a list.

### Discovery (match list, detail, venues)
- **Match tile** (`components/matches/match-card.tsx`): the whole white tile is one link (the title's link stretched over it); the focus ring outlines the whole tile (3px `ink` at 2px offset). Order is the order a player decides: time numeral (and the day when the list is not grouped), title (clamped to 2 lines), area then venue (lucide map pin; area first in 600 weight so a cut-off venue name never hides the district), format and level (lucide users; the words wrap rather than truncate, with the six-cell level ruler flowing after them), reasons, then slot badge and fee on the bottom row. The slot badge draws one 6×10px seat per place after its words, taken ones filled `shuttle-ink`, open ones outlined; past 12 places the words stand alone. The same badge leads the phone's join strip on the match page. Tiles fill their grid cell (`w-full`) so a row never goes ragged.
- **Recommendations** ("Gợi ý cho bạn"): a 1-line explanation of where the ranking comes from with "Sửa hồ sơ", then three equal tiles (one column below 1024px). The first is the featured tile (3px shuttle outline) with "Hợp nhất với bạn" in court green beside its day, so the top pick is not told by colour alone. Hidden while any filter is set. Guests see a white panel instead: what a profile unlocks, a court "Đăng ký" button and a "Đăng nhập" text link.
- **List:** grouped by day under h3 headings, 1/2/3 columns at 0/640/1280px, 10px gaps; more pages load on scroll with a "Xem thêm kèo" button as the fallback and a polite live count. The end says "Đã hết kèo …".
- **Filters:** time chips always visible; the rest behind a full-width `<details>` row "Bộ lọc (n)" (lucide sliders, hint text only while nothing is set) holding a GET form of native selects (Khu vực, Thể thức, Trình độ từ / Đến, Phí mỗi người), "Áp dụng" and "Xoá bộ lọc". Everything lives in the URL with the API's parameter names.
- **Match facts** (`components/matches/match-facts.tsx`): a ruled list on white (term 9rem column from 640px): Thời gian (the venue's zone is named when it is not Vietnam's), Sân (venue link, court, text address; no map), Trình độ (the ruler, then the range's words), Thể thức, Chỗ ("1/8 người (tính cả Host) · còn 7 chỗ"), Phí (with the deposit), Cách tham gia (the mode's name only; what it means for this player is said once, in the join panel). The deposit instruction shows only while the match is OPEN or FULL. Directly under it, always: lucide shield + "Host tự xác nhận đã có sân; Badminton Hub không bảo đảm việc đặt sân."
- **Match status:** in the time line under the title, never above it as a kicker. A cancelled match mutes its time numeral and carries a note with a 2px `destructive` border and a lucide circle-X.
- **Empty list:** a white panel with a Title-size line saying what is empty and one sentence fitted to what is set (time, panel filters, or both), with the matching way out ("Xem mọi thời gian", "Xem tất cả kèo", or "Xem các sân" when nothing exists yet).
- **Venue tile:** white, 1px border, name as the stretched link, address with the area in 600 weight, court count and the venue's price as "Giá tham khảo …" so it is not read as a match fee. The venues page names the chosen area in its title ("Sân ở Quận 11").

### Joining, activity and notifications (F6)
- **Join panel** (`components/matches/join-panel.tsx`), the one action panel on the floor: white, 2px `ink` border, "Tham gia kèo" heading. It sits after the Host summary (left column holds facts, description and rules; right column Host then the panel), so the Host is weighed before committing. Every state comes from the server: open ("Miễn phí · Còn n/m chỗ", the join mode's sentence, a full-width shuttle button "Tham gia" / "Xin tham gia" that reads "Đang giữ chỗ…" / "Đang gửi yêu cầu…" with a spinner while the request is out), joined (lucide check in court + "Bạn đã tham gia", the time, day and venue, a reminder note when one is still ahead, a link to Hoạt động), requested (clock + "Đang chờ Host duyệt"), declined (circle-slash in destructive + the Host's reason), full, guest (court button "Đăng nhập để tham gia"), no profile ("Hoàn tất hồ sơ"), level outside an instant match's range, Host. A paid match adds its fee terms and its own states (F8, below). When the state changes, focus moves to the outcome's title.
- **Phone join strip:** below 1024px an open match gets a white strip under the title: fee and slots, and a small shuttle button "Tham gia ↓" that jumps to the panel.
- **Cancel flow:** "Hủy tham gia" is a text button under the joined state; it opens an inline section (never a modal) under a 2px rule: the question as a heading (focused), the deadline printed in the venue's time ("Hủy trước 13:40, Thứ Tư, 09/12 (ít nhất 6 tiếng …)") or, under 6 hours, a 2px `destructive` note with lucide triangle-alert naming it a late cancellation; then reason tiles (three presets and "Lý do khác" with a text box), an outline "Xác nhận hủy" and a "Không hủy nữa" text button that returns focus to the toggle.
- **Activity** (`/activity`): three chips as links ("Sắp tới", "Lịch sử", "Tôi tổ chức"; current one court-filled, three equal cells on a phone), one list at a time. A row is a white bordered tile whose title link covers the whole tile: the time numeral and the day (the venue's), the title, venue · area · format, and the status line (participation for a player, match status for the Host; a cancelled match says "Kèo đã hủy" first). Empty tabs are white panels: what will be here, then one next step.
- **Notifications** (`/notifications`): rows on white, newest first. Unread: 1px court border, a court square marker, bold title and the word "Chưa đọc"; the row is a button that marks it read and opens its page. Read: plain border, hollow marker, a link. When a notification points at a match, the row names it and its time, since the API's text is the same for every match.
- **Bell** (header): lucide bell; the unread count is a shuttle-yellow square badge (Barlow numerals, "9+" past nine) over the icon's corner, decorative; the link's name carries the count ("Thông báo, 2 chưa đọc").

### Hosting: organizer application, match authoring, management (F7)
- **Organizer page** (`/profile/organizer`, linked "Tổ chức kèo" from the profile): one white section "Đơn tổ chức kèo" holding a status line (icon + Title-size line + one sentence: can host with a primary "Tạo kèo"; profile unfinished with the onboarding prompt; pending with the date and what was sent; rejected with "Admin ghi: …"; revoked; none) and, when the player may apply, the two-field form ("Vì sao bạn muốn tổ chức kèo", "Cách Admin liên hệ với bạn"). After a rejection the form starts from the last application.
- **Drawing up a match** (`/matches/new`): the venue first, as its own step: an area field (native datalist of the areas in use, since the API matches the name exactly) with a court "Tìm sân" button, then white venue rows with an outline "Chọn sân". The form (`components/host/match-form.tsx`) then runs in four ruled groups: Sân và giờ (the chosen venue as a bordered card with "Đổi sân" first, so changing it loses nothing typed; court select; date, start, end in the venue's clock; the Host's court attestation checkbox), Kèo (title, format and style as tiles, description), Người chơi (level range selects, capacity 2–40, join mode tiles worded for the Host, "Tôi cũng chơi"), Luật kèo. Submit is a primary "Lưu nháp" after a 2px `ink` rule. A fee adds the deposit and the payment details (recipient, instructions), required once the fee is above 0. A published match edits only its description and capacity (`PublishedForm`).
- **Management page** (`/matches/[id]/manage`, Host only, anyone else "Không tìm thấy kèo"): the title and time line as on the match page, with "Nháp" (lucide file-pen) for a draft. A draft shows "Người chơi sẽ thấy" (the facts, the shield note, description and rules) beside the action panel "Đăng kèo" (2px `ink`; primary "Đăng kèo", then outline "Sửa nháp" and "Hủy nháp"); on a phone a strip under the title jumps to it. A published match lists its people in groups: "Chờ duyệt (n)" first (court "Duyệt" and outline "Từ chối"; the row adds "Ngoài trình độ kèo" when the level does not fit and when the request came), "Đã tham gia (n)" ("Mời ra"), and "Đã rời hoặc không nhận (n)" folded in a `<details>`. "Sửa hoặc hủy kèo" comes after the people. A cancelled match carries the 2px `destructive` note.
- **Reason panel** (`components/host/reason-panel.tsx`): reject, remove and cancel open an inline section (2px `ink`, never a modal) that takes the row's full width: the question as a focused heading, what will happen, reason tiles (presets plus "Lý do khác" with a text box), an outline confirm and a text dismiss that returns focus. While a reject panel is open the row's "Duyệt" is hidden.
- **Results:** each command redirects back to the management page with a court-bordered status naming what was done and to whom ("Đã nhận Vũ Minh Châu vào kèo."); it takes focus, since the button pressed may have moved with its row.
- **Way in:** the Host's own match page opens with a 2px `ink` strip "Bạn tổ chức kèo này." and a court "Quản lý kèo"; rows under "Tôi tổ chức" open the management page. The header marks "Hoạt động" as current on the Host's pages.

### Paid matches: transfer, the Host's confirmation, refunds (F8)
- **Three steps, never one label:** the player reports a transfer → the Host confirms what arrived or marks it not found → the place is held or released. A reported amount is never styled or worded as received; "Host đã nhận" only after the Host's answer.
- **Fee terms** (join panel, before joining, lucide wallet): with a deposit "Đặt cọc X khi tham gia. Chỗ được giữ 30 phút…"; without one "Không cần cọc. Bạn có chỗ ngay, rồi chuyển phí cho Host trước giờ chơi."; on an approval match nothing is owed until the Host accepts. The instant mode's "có tên ngay" sentence is dropped while a deposit holds the place.
- **Hold:** the deadline is the server's ("Đang giữ chỗ đến 14:46, hôm nay"), with a client-only "(còn n phút)" beside it; at zero the page re-reads a few times, then asks for a reload. A phone strip under the title ("Đang giữ chỗ, chờ bạn chuyển cọc" / "Còn X cần chuyển") carries a shuttle "Chuyển khoản".
- **Payment page** (`/participations/[id]/payment`): the hold block (lucide hourglass), "Chuyển cho" as a 2px `ink` panel (the Host's recipient, one line per " · " part, an outline "Sao chép số tài khoản", the instructions, and that Badminton Hub holds no money), then one white block per amount ("Tiền cọc", "Tiền phí": a Barlow amount, what it is and when it is due, a status line, the reports so far with "Host ghi: …", and the report form). The fee's form waits until the deposit is confirmed. Right after joining, before the API writes the amounts, the page says "Đang chuẩn bị…" and re-reads.
- **Report form:** "Mã giao dịch" (text only, never an image), "Số tiền đã chuyển" and "Giờ chuyển" (venue clock, now by default), a shuttle "Báo đã chuyển" ("Báo đã chuyển lại" after a not-found). Every amount field echoes what was typed as money below it ("= 30.000 ₫").
- **The Host's answer** (`components/payments/transfer-confirmation.tsx`, the same block in "Quản lý kèo" rows and on `/payments`): court "Đã nhận tiền" opens a 2px `ink` panel asking how much arrived (the reported amount filled in, less leaves the rest owed, more becomes a refund, cannot be undone) with "Xác nhận đã nhận"; "Không thấy tiền" opens the reason panel. While one is open the other steps aside. When the player's place is gone a 2px `destructive` note (triangle-alert) says what confirming now means.
- **`/payments`:** "Cần bạn xác nhận (n)" first (oldest report first: name, Barlow amount, purpose · match link, reference and time), then "Bạn cần chuyển (n)" (the deposit's balance while it is short, else what is left), then a 2px `ink` "Hoàn tiền" summary with an outline link. Empty: a white panel saying what will appear here.
- **`/refunds`:** "Bạn cần hoàn" (the Host: player, amount, source, the references the player paid with; "Báo đã hoàn" opens reference and time) and "Bạn được hoàn" (the player: "Đã nhận được tiền" opens a check-your-account confirmation; "Chưa nhận được" opens reasons sent to the Host). After that the line reads "… báo chưa nhận được: <lý do>" on both sides and says plainly Badminton Hub only records it.

### Playing and trust: room, attendance, reviews, report, block (F9)
- **Room** (`/matches/[id]/room`, `components/trust/room.tsx`): `PageTitle` "Phòng chat", the match and its time under it. `role="log"` "Tin nhắn", one section per day under a centered hairline label ("Hôm nay", "Thứ Bảy, 05/12"). A message is a white tile: name (others' link to their profile), an outlined "Host" chip, the time, the body in reading type. Own messages read "Bạn", take a 1px `court` border and are pushed right by a left margin (`ml-6`, `sm:ml-12`), others left by a right one; only others' carry a quiet "Báo cáo" text button. Oldest at the top, newest just above the composer; "Xem tin cũ hơn" above loads the older page and keeps the scroll place, "Đầu cuộc trò chuyện." once none are left. A sending message waits in a dashed box ("Đang gửi…"; failed: the reason, outline "Gửi lại", the composer's "Sửa tin chưa gửi"), and joins the list only with the server's copy.
- **Composer:** sticky at the foot on the floor behind a 2px `ink` rule: label "Tin nhắn", textarea, a note (who reads it; the shortcut only for fine pointers; the count near 2.000), shuttle "Gửi". It stops sticking while a report panel is open in the room (`data-report-panel`), so it never covers the panel. Read-only rooms show a white note saying why in the API's terms, and no composer. Outsiders get a 2px `ink` panel (lucide lock): "Phòng chat chỉ dành cho Host và người đã tham gia kèo."
- **Attendance** (a row block in "Quản lý kèo", under a hairline): a bold status line (`data-testid="attendance-state"`, polite live region: "Điểm danh mở lúc …", "Chưa điểm danh", "Có mặt", "Vắng", "Host không ghi điểm danh") and, inside the window, two `sm` buttons with lucide user-check / user-x: pressed "Có mặt" fills `court`, pressed "Vắng" fills `ink`, both stay so a slip is undone with one tap. The answer is recorded in place (no redirect, focus stays); "Mời ra" steps aside while attendance is open. The group says once what each answer changes.
- **Review** (`/matches/[id]/review`): the players first, one white fieldset each (avatar, name, "Hồ sơ: <level> · tự đánh giá"; "Trình độ so với hồ sơ (<level>)" tiles; optional "Điều bạn thấy" checkboxes), a reviewed player reduced to a row with court-deep "Đã đánh giá". Then "Về kèo" after a hairline (the two 5-word scales, said to be not public). The rule ("Mỗi người chỉ được đánh giá một lần…") sits above the shuttle "Gửi đánh giá". Every closed case is one sentence in a white note, never a disabled form.
- **Report panel** (`components/trust/report-toggle.tsx`, on messages, profiles, matches): an inline 2px `ink` section like the reason panel: focused question heading, where the report goes, reason tiles in two columns, "Chuyện gì đã xảy ra", optional "Mã tham chiếu", outline "Gửi báo cáo", text "Thôi". It gives way to a focused court status that promises nothing about the outcome.
- **Block** (profile "Có chuyện không ổn?" after a hairline, beside "Báo cáo"): outline "Chặn" opens the reason-panel shell with a bulleted list of what a block does and does not do, confirm "Xác nhận chặn"; while blocked, a white block says so with an outline "Bỏ chặn" (one press). Results arrive as the focused status at the top of the profile.
- **Ways in:** the match page carries a 2px `ink` strip for anyone whose place is or was real: a line by state and outline "Phòng chat", plus court "Đánh giá kèo" (lucide clipboard-check) only while the API still takes reviews from them. The Host's strip and "Quản lý kèo" add the same "Phòng chat". A quiet "Báo cáo" for the match sits at the page foot for signed-in non-Hosts.

### Admin console and "Báo cáo của tôi" (F10)
- **Frame** (`app/(app)/admin/layout.tsx`, `components/admin/admin-nav.tsx`): Operate mode, desktop-first, usable at 768px. From 1024px a 14rem left column of ruled white links (Tổng quan, Đơn tổ chức kèo, Báo cáo vi phạm, Sân, Số liệu; lucide icon + 600 label; the current one filled `court`); below that the same links as a horizontally scrolling chip row. Only the sections the account's GLOBAL grants open are listed. A regular account gets the app's "Không tìm thấy trang" (status 404), so the console never announces itself. The header's "Quản trị" (lucide shield-check) shows only to admins.
- **Queues** (`components/admin/queue.tsx`): a `PageTitle`, status filter chips that are links (the URL holds the filter; the work's own status first, "Tất cả" always last), then a white table with an sr-only caption, a 2px `court` rule under 0.875rem `ink-muted` headers and ruled rows. A table wider than its column scrolls inside its own frame, which is a focusable region named by the caption. Paging is cursor-only: an outline "Xem tiếp" (2px `ink`) and "Về trang đầu" once past the first page. Rows lead with the oldest; each row's link names what it is ("Tin nhắn · Spam hoặc quảng cáo") with "Về: <người bị báo cáo>" and the description under it; contact details sit under the applicant's name (an email breaks after "@"), so the status column stays in view at 768px. Empty: a white block with one Barlow sentence and "Xem tất cả".
- **Overview** (`/admin`): one table of waiting work: the queue, its count in Barlow 700 ("Hơn 20" past one page), and an underlined court link with an arrow. Nothing else.
- **Detail pages** (account, case, venue): `PageTitle` with a status line (lucide icon + word), then ruled white `Facts` (10rem term column from 640px) and Title-size (1.875rem) Barlow h2 sections. Accounts are named by public name, else email.
- **Commands** (`components/admin/command-panel.tsx`, `commands.tsx`): every change to permissions, account state or a case decision is the inline reason-panel shell swapped in for its button: a 2px `ink` section with a focused h3 question, what will really happen in the API's terms (who is told, what stays), any choices as tiles, a required reason whose label says who reads it, outline confirm naming the act ("Xác nhận duyệt"), text "Thôi"; Escape closes it and focus returns to the button. Choosing "Khóa" adds the 2px `destructive` note (triangle-alert) before the confirmation. Approve is the court toggle and "Ghi quyết định" too; where two commands compete, the other steps aside while one is open. Results arrive as the focused `DoneNotice` at the top; the panel re-renders closed.
- **Case** (`/admin/moderation/[caseId]`): facts (status, reporter and target linking to their accounts, what happened, who holds it), then "Nội dung bị báo cáo" (`components/admin/case-subject.tsx`: the message as a floor-tinted blockquote with sender and time; a match, review, attendance or payment as facts in the screens' own words; "Mở trang kèo"), then "Xử lý" with the one next step for this status and this admin, then "Lịch sử xử lý" as an ordered timeline (who, when, before → after, the note). A case with nothing to correct closes when decided; only attendance and review cases offer "Đóng báo cáo sau quyết định này", and their correction closes them.
- **Venue editor** (`components/admin/venue-form.tsx`): fieldsets under Barlow legends on a 2px `court` rule ("Sân ở đâu", "Giờ mở cửa và tiện ích", "Giá tham khảo"), one value per line in the list fields, decimals accepted with a comma. "Hiển thị với người chơi" holds the one status command: "Đăng sân" only when nothing is missing, else a sentence naming what to add; "Ẩn sân" is a confirmation without a reason (the API takes none).
- **Metrics** (`/admin/metrics`): tables and numbers only, never charts: "Chỉ số", a Barlow count, "Tỉ lệ" (a dash over nothing), and "Cách đếm" in plain words, with the metric version under each table.
- **"Báo cáo của tôi"** (`/reports`, linked from Cài đặt): one white card per case, newest first: Barlow h2 "<loại> · <lý do>", the status line, "Bạn gửi lúc …" or "Báo cáo về bạn, gửi lúc …", the reporter's own words, "Admin ghi" after a hairline, then the appeal: the deadline and the one-appeal rule printed on the card, then the same reason-panel shell ("Kháng nghị quyết định"). The reported player never sees who reported them or what was written.

### Auth layout
Below 1024px a court band carries the wordmark with the net along its lower edge, and the form hangs from it on the floor. From 1024px the page splits 5fr / 7fr: one half court at true proportions on the left with the tagline in its front court and the net at its foot, the form in a 26rem column on the floor at right. The court never sits behind the form.

### Navigation
Slim header on the court: wordmark (shuttle mark + "Badminton Hub" in Barlow Condensed 700) at left, 600-weight text links in court ink at right with 8px × 12px hit padding; underline on hover. On mobile only "Đăng nhập" remains beside the wordmark.
- **App frame (signed in):** the wordmark leads to `/matches`, not the marketing page. At right: "Tìm kèo" (lucide search), "Hoạt động" (lucide calendar-days), "Thông báo" (the bell), the player's avatar (court-ink square, court initials) and display name (truncated at 14rem) as one link to `/profile` named "<tên>, hồ sơ của bạn", then "Cài đặt" (lucide settings). Below 1024px the links show only their icons (≥44px) and keep their names for screen readers, and below 640px the wordmark is the shuttle mark alone, so the band fits 360px. The current page's link carries `aria-current="page"` and a 2px underline, and while links are icons only it is also filled with court ink at 15%. Before a profile exists the avatar is a person icon and the email stands in for the name. Logout lives in Cài đặt, not the header.

### Players
- **Avatar** (D-27): no photos. A player picks one of eight drawn things on a court (`components/players/avatar-art.tsx`: Vợt, Quả cầu, Lưới, Ô giao cầu, Đường cầu, Cú đập, Giày, Bảng điểm), never a person, so nobody picks a gender, skin colour or age; the API stores the code (`preset:shoe`). Initials stay the default: first and last word, Vietnamese uppercase, Barlow Condensed 700 on a court-green square. 36px (lists), 56px (summary), 56px → 80px (profile heading). Backgrounds come only from court, court-deep, floor, ink and card; yellow only on a cork. Decorative: the name always sits beside it.
- **Player summary** (`components/players/player-summary.tsx`, reused in match detail and on both profiles): a white panel; avatar and display name (Barlow Condensed 700, balanced, breaks anywhere for long names) on top, then a ruled three-cell list. On a profile page (h1) the top is a court band instead: three white 2px court lines, at fixed distances from the top and right edges, frame it and the avatar sits on it like a sticker, in a 3px white border. Only public facts (D-09).
  - **Trình độ:** the level insignia beside the label and "Tự đánh giá".
  - **Độ tin cậy:** the label in its outline (below) with a lucide icon, the strip, and a one-line detail. "Người mới" is neutral, never a bad mark.
  - **Đã chơi:** the flip board and "kèo". On the player's own profile a 0 adds "Kèo đầu tiên của bạn sẽ được đếm ở đây."
- **Level insignia** (`components/players/level-insignia.tsx`): a half court at true BWF proportions in white on court; each band adds one real line (Mới chơi: sidelines, back line and net; then the short service line, the centre line, the long service line, the singles sidelines; Thi đấu is the whole court across the net). From 40px up only. On the owner's profile, while post-match feedback is still missing (`skillConfidence` NEW), the added lines are dashed 3/3.
- **Level ruler:** below 40px (match cards, the facts row, the Host's roster) six 10×8px cells, the ones inside the range filled court, the rest outlined in `input` on white. It adds no text: "Mới chơi+ – Khá" stays beside it.
- **Reliability outlines:** Rất đúng hẹn solid court with court-ink text; Khá đúng hẹn white with a 2px court border; Cần cải thiện white with a 1px ink border; Người mới white with a 2px dashed ink-muted border, like a court still being marked out. Under it a strip of up to 20 cells (12×10px) redraws "n% of N matches", filled court and outlined `input`; a new player gets three dashed cells.
- **Flip board:** the match count on a referee's board: a court-deep frame (4px), one court tile per digit (Barlow Condensed 700, 1.75rem, 1.375rem in a match's Host card) with a 1px court-deep fold line. The digits are CSS (`content: attr(data-digit)`), so the number is read once, from the screen-reader text beside it.
- **Play badges** (D-26, `components/players/badges.tsx`): four signs on a court wall, 72px. Earned: court plate, white 2px inner frame, white motif (shuttle, calendar with 10, crossed rackets, four match tiles), a 2px court tile border and "Đạt ngày dd/mm/yyyy" with a check. Not earned: the same motif in ink-muted on white inside a dashed `input` outline, a dashed "Chưa có" tag and "n/target" in tabular figures; never greyed out. The owner sees all four with their condition; a public profile shows only earned ones, and only when the player turned "Hiện huy hiệu trên hồ sơ công khai" on.
- **Profile editor, "Trên hồ sơ công khai":** the avatar picker is a grid of white tiles (3 columns on a phone, 5 from 640px), each the drawing at 56px over a native radio and its name, with the ChoiceGroup's chosen edge; then the badge checkbox tile.
- **Onboarding prompt:** a white panel with a 2px court border, one sentence on why the profile matters and a court button "Tạo hồ sơ" / "Tiếp tục tạo hồ sơ"; shown on `/matches` and `/profile` until the profile is complete.

### Illustration: Tách
Tách is a shuttlecock drawn from the wordmark's shuttle: a cork head in `shuttle`, a court-green thread band, a white feather skirt, all in 3px `ink` strokes over flat fills, on a 4:3 court tile with two or three white court lines (`components/app/mascot.tsx`). It is an original drawing, based on no existing character. At most 96px tall on an Operate screen (72px inside the join panel and notices). Always `aria-hidden`, never focusable, never in the focus order. Three moments only:
- **Chào** (wave, racket raised): an empty page, beside exactly one next step (Hoạt động, Thanh toán, Hoàn tiền, Thông báo when there is nothing yet), via `MascotPanel`. Also once on the landing page, at the foot of the HUYỀN THOẠI SÂN CẦU aside (owner's request, 2026-12-28): 96px, with one line beside it, under the list of what the game holds. That list is ruled like a court (2px court rules top and bottom, 1px `border` between rows, labels in Barlow Condensed 700); the keys a desktop player uses are drawn as 24px white key caps with a 1px ink border.
- **Ăn điểm** (cheer, arms up, the dotted flight drawn in): a result the server has confirmed, on the render that follows it: a join, a match published, a player accepted. Revisiting the page shows the plain outcome.
- **Chờ** (sitting on the net with an hourglass): the next move is someone else's: a request waiting on the Host, a reported transfer waiting on the Host's confirmation. Still; the time left stays in words.
Tách never appears in a list, a form, beside an amount of money, an error, a cancellation, a refusal or a removal, and never when the next move is the player's own.

### Status lines
Statuses pair a lucide icon with a word, never colour alone: received is a check in court green, reported-awaiting is a clock in ink, not found is search-x in ink, unpaid is a dashed circle in ink-muted. A reported transfer is never styled as received.

### Court and net (signature)
The court-lines SVG and the net band (`court-lines.tsx`) are the world's signature. On load the lines paint across (700ms) and, from 1280px, the shuttle's dashed path travels to the recommended tile (700ms after 300ms) and the shuttle lands (260ms after 900ms), all on `cubic-bezier(0.16, 1, 0.3, 1)`. Under reduced motion everything is static. Operate screens get one more moment, a confirmed success: the dotted flight paints in (700ms) and Tách hops once (640ms after 400ms, up 10px) on the same curve, at most once per screen and static under reduced motion. Other transitions are 150ms state changes.

## Do's and Don'ts

### Do:
- **Do** lay court green as whole regions with white markings at true 1340:610 proportions, and switch the focus ring to shuttle yellow inside them.
- **Do** keep shuttle yellow for the primary action, open slots, the recommended match and focus on court, and nothing else.
- **Do** answer time, venue, distance, level, open slots and fee first on every match tile, times in tabular Barlow Condensed numerals.
- **Do** state every recommendation reason in plain Vietnamese words in a reason chip, never as a percentage.
- **Do** label every illustrative match, roster or figure "Ví dụ minh họa".
- **Do** show joined, paid or cancelled only after the server confirms; a reported transfer is its own pending state with its own icon.
- **Do** use lucide-react for every icon, 16–20px, `aria-hidden`, paired with text.
- **Do** write product copy in Vietnamese and identifiers in English.
- **Do** meet WCAG 2.2 AA: use the measured pairs above (court ink, court muted and shuttle on court; ink and ink muted on floor and white) and keep layouts free of horizontal scroll from 360px.
- **Do** carry the tokens, type pair, square corners, flat tiles and single accent into Operate screens, using court lines as structure only.

### Don't:
- **Don't** add shadows, gradients, blur or glass; emphasis is an outline or a colour.
- **Don't** round tiles, actions, badges or chips.
- **Don't** introduce a second accent hue or use shuttle yellow as a background region or decoration.
- **Don't** set reading text in Barlow Condensed or headlines in Be Vietnam Pro.
- **Don't** use emoji or a second icon family.
- **Don't** invent user counts, testimonials, ratings, venue or partner names, or partner logos.
- **Don't** put a kicker or eyebrow line above a heading.
- **Don't** look like a court-booking app, a purple-gradient SaaS dashboard or a gamified app: the four play badges of D-26 are the only reward, with no points, leaderboards, streaks, levels-as-rewards or comparisons between players.
- **Don't** colour skill levels, or draw a fact the API did not return.
